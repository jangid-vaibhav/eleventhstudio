import { computeInvoice, taxTypeFor, stateFromGstin } from './gst.js';
import { fyStartYear, inFy, nextNumber } from './fy.js';

export const SCHEMA_VERSION = 1;

export function newId(prefix = '') {
  const rnd = (globalThis.crypto && crypto.randomUUID)
    ? crypto.randomUUID()
    : Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  return prefix + rnd;
}

export const nowIso = () => new Date().toISOString();

export const COLLECTIONS = ['clients', 'projects', 'invoices', 'payments', 'records'];

export const PAYMENT_MODES = ['Bank transfer', 'UPI', 'Cheque', 'Cash', 'Card', 'Other'];

export const RECORD_KINDS = [
  'Old invoice book / register',
  'Project completion / handover',
  'Agreement / work order',
  'Quotation / fee proposal',
  'Correspondence',
  'Other',
];

export function defaultBusiness() {
  return {
    name: '11 Studio',
    tagline: 'Architecture & Interior Design',
    address: '',
    stateCode: '',
    gstin: '',
    pan: '',
    email: '',
    phone: '',
    website: '',
    gstRegisteredFrom: '2025-10-01',
    defaultSac: '998391',
    defaultGstRate: 18,
    invoicePrefix: '11S',
    proformaPrefix: 'PI',
    roundToRupee: true,
    showUpiQr: true,
    bank: { accountName: '', accountNumber: '', ifsc: '', bankName: '', branch: '', upi: '' },
    terms: 'Payment due within 15 days of the invoice date.\nPlease quote the invoice number when paying.',
    logo: '',
    stamp: '',
    signature: '',
    updatedAt: '1970-01-01T00:00:00.000Z',
  };
}

export function emptyData() {
  return {
    schemaVersion: SCHEMA_VERSION,
    business: defaultBusiness(),
    clients: [],
    projects: [],
    invoices: [],
    payments: [],
    records: [],
  };
}

/** Bring any older/partial data file up to the current shape. */
export function normaliseData(raw) {
  const base = emptyData();
  const d = { ...base, ...(raw || {}) };
  d.business = { ...base.business, ...(raw?.business || {}) };
  d.business.bank = { ...base.business.bank, ...(raw?.business?.bank || {}) };
  for (const c of COLLECTIONS) d[c] = Array.isArray(d[c]) ? d[c] : [];
  d.schemaVersion = SCHEMA_VERSION;
  return d;
}

/** Records that are not deleted. */
export const live = (arr) => (arr || []).filter((r) => !r.deleted);

export const byId = (arr, id) => (arr || []).find((r) => r.id === id && !r.deleted);

// ---------- invoices ----------

export const BILL_TYPES = {
  proforma: 'Proforma invoice',
  tax: 'Tax invoice',
  nongst: 'Invoice (non-GST)',
};

/** Which kind of bill is normal on a given date (before/after GST registration). */
export function defaultBillTypeFor(dateStr, business) {
  const from = business?.gstRegisteredFrom;
  if (business?.gstin && from && dateStr >= from) return 'tax';
  return 'nongst';
}

export function suggestNumber(data, billType, dateStr) {
  const b = data.business;
  const fy = fyStartYear(dateStr);
  const prefix = billType === 'proforma' ? (b.proformaPrefix || 'PI') : (b.invoicePrefix || 'INV');
  const pool = live(data.invoices)
    .filter((i) => (billType === 'proforma' ? i.billType === 'proforma' : i.billType !== 'proforma'))
    .map((i) => i.number);
  return nextNumber(pool, prefix, fy);
}

export function isDuplicateNumber(data, number, excludeId) {
  const n = String(number || '').trim().toUpperCase();
  return live(data.invoices).some((i) => i.id !== excludeId && String(i.number).trim().toUpperCase() === n);
}

/** Place of supply: project site state, else client state, else business state. */
export function defaultPlaceOfSupply(data, clientId, projectId) {
  const p = byId(data.projects, projectId);
  if (p?.siteStateCode) return p.siteStateCode;
  const c = byId(data.clients, clientId);
  if (c) return c.stateCode || stateFromGstin(c.gstin) || data.business.stateCode;
  return data.business.stateCode;
}

/** Recalculate an invoice's totals from its lines. Imported invoices with fixed totals are left as they are. */
export function withTotals(inv, business) {
  if (inv.fixedTotals) return inv;
  const taxType = taxTypeFor({
    billType: inv.billType,
    businessStateCode: business.stateCode,
    placeOfSupply: inv.placeOfSupply,
  });
  const t = computeInvoice({
    items: inv.items,
    gstRate: inv.gstRate,
    taxType,
    roundToRupee: inv.roundToRupee ?? business.roundToRupee ?? true,
  });
  return {
    ...inv,
    taxType,
    items: t.lines,
    totals: { taxable: t.taxable, cgst: t.cgst, sgst: t.sgst, igst: t.igst, tax: t.tax, roundOff: t.roundOff, total: t.total },
  };
}

export function invoiceTotal(inv) {
  return inv?.totals?.total || 0;
}

/** Payments (amount + TDS) recorded against an invoice. */
export function paidOnInvoice(data, invoiceId) {
  return live(data.payments)
    .filter((p) => p.invoiceId === invoiceId)
    .reduce((s, p) => s + (p.amount || 0) + (p.tds || 0), 0);
}

export function invoiceBalance(data, inv) {
  if (!inv || inv.cancelled || inv.billType === 'proforma') return 0;
  return Math.max(0, invoiceTotal(inv) - paidOnInvoice(data, inv.id));
}

/** 'paid' | 'part-paid' | 'unpaid' | 'cancelled' | 'converted' | 'awaiting' (proforma) */
export function invoiceStatus(data, inv) {
  if (inv.cancelled) return 'cancelled';
  if (inv.billType === 'proforma') return inv.convertedTo ? 'converted' : 'awaiting';
  const paid = paidOnInvoice(data, inv.id);
  const total = invoiceTotal(inv);
  if (paid >= total && total > 0) return 'paid';
  if (paid > 0) return 'part-paid';
  return 'unpaid';
}

export const STATUS_LABEL = {
  paid: 'Paid',
  'part-paid': 'Part paid',
  unpaid: 'Not paid',
  cancelled: 'Cancelled',
  converted: 'Paid – tax invoice made',
  awaiting: 'Waiting for payment',
};

/** Real bills (tax + non-GST) that count towards what clients owe. */
export const realBills = (data) => live(data.invoices).filter((i) => i.billType !== 'proforma' && !i.cancelled);

// ---------- summaries ----------

export function projectSummary(data, project) {
  const bills = realBills(data).filter((i) => i.projectId === project.id);
  const pays = live(data.payments).filter((p) => p.projectId === project.id);
  const billed = bills.reduce((s, i) => s + invoiceTotal(i), 0);
  const billedTaxable = bills.reduce((s, i) => s + (i.totals?.taxable || 0), 0);
  const received = pays.reduce((s, p) => s + (p.amount || 0) + (p.tds || 0), 0);
  const fee = project.fee ?? null; // before GST, paise, optional
  return {
    fee,
    billed,
    billedTaxable,
    received,
    due: billed - received, // negative = advance
    notYetBilled: fee === null ? null : Math.max(0, fee - billedTaxable),
    progressPct: fee ? Math.min(100, Math.round((billedTaxable / fee) * 100)) : null,
  };
}

export function clientSummary(data, clientId) {
  const bills = realBills(data).filter((i) => i.clientId === clientId);
  const pays = live(data.payments).filter((p) => p.clientId === clientId);
  const billed = bills.reduce((s, i) => s + invoiceTotal(i), 0);
  const received = pays.reduce((s, p) => s + (p.amount || 0) + (p.tds || 0), 0);
  return { billed, received, due: billed - received };
}

export function dashboard(data, today) {
  const fy = fyStartYear(today);
  const pays = live(data.payments).filter((p) => inFy(p.date, fy));
  const bills = realBills(data).filter((i) => inFy(i.date, fy));
  const receivedThisFy = pays.reduce((s, p) => s + (p.amount || 0), 0);
  const tdsThisFy = pays.reduce((s, p) => s + (p.tds || 0), 0);
  const billedThisFy = bills.reduce((s, i) => s + invoiceTotal(i), 0);
  const gstThisFy = bills.filter((i) => i.billType === 'tax').reduce((s, i) => s + (i.totals?.tax || 0), 0);

  const outstanding = live(data.clients)
    .map((c) => ({ client: c, ...clientSummary(data, c.id) }))
    .filter((r) => r.due > 0)
    .sort((a, b) => b.due - a.due);

  const unpaid = realBills(data)
    .map((i) => ({ invoice: i, balance: invoiceBalance(data, i) }))
    .filter((r) => r.balance > 0)
    .sort((a, b) => (a.invoice.date < b.invoice.date ? -1 : 1));

  const openProformas = live(data.invoices).filter((i) => i.billType === 'proforma' && !i.cancelled && !i.convertedTo);

  return {
    fy,
    receivedThisFy,
    tdsThisFy,
    billedThisFy,
    gstThisFy,
    totalOutstanding: outstanding.reduce((s, r) => s + r.due, 0),
    outstanding,
    unpaid,
    openProformas,
  };
}

// ---------- proforma -> tax invoice ----------

/**
 * "Payment received" on a proforma: makes a tax invoice from it (new number, dated on the payment day),
 * marks the proforma as converted and records the payment against the new invoice.
 * Returns { data, invoice, payment } – a new data object (input is not changed).
 */
export function convertProforma(data, proformaId, pay) {
  const pi = byId(data.invoices, proformaId);
  if (!pi || pi.billType !== 'proforma') throw new Error('Not a proforma invoice');
  if (pi.convertedTo) throw new Error('This proforma has already been converted');
  const ts = nowIso();
  const billType = defaultBillTypeFor(pay.date, data.business) === 'tax' ? 'tax' : 'nongst';
  const number = pay.number || suggestNumber(data, billType, pay.date);
  const invoice = withTotals({
    ...pi,
    id: newId('inv_'),
    billType,
    number,
    date: pay.date,
    fromProforma: pi.id,
    convertedTo: undefined,
    createdAt: ts,
    updatedAt: ts,
  }, data.business);
  const payment = {
    id: newId('pay_'),
    date: pay.date,
    amount: pay.amount,
    tds: pay.tds || 0,
    mode: pay.mode || 'Bank transfer',
    reference: pay.reference || '',
    notes: pay.notes || '',
    clientId: pi.clientId,
    projectId: pi.projectId,
    invoiceId: invoice.id,
    createdAt: ts,
    updatedAt: ts,
  };
  const invoices = data.invoices.map((i) => (i.id === pi.id ? { ...i, convertedTo: invoice.id, updatedAt: ts } : i));
  return {
    data: { ...data, invoices: [...invoices, invoice], payments: [...data.payments, payment] },
    invoice,
    payment,
  };
}
