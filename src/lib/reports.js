import { live, byId, realBills, invoiceTotal, paidOnInvoice } from './model.js';
import { normaliseGstin, placeOfSupplyLabel, stateName } from './gst.js';
import { plain } from './money.js';
import { fyStartYear, fyRange, FY_MONTHS, monthName, formatDateGst, formatDateDMY } from './fy.js';
import { toCsv } from './csv.js';

const inRange = (d, from, to) => d >= from && d <= to;

/** GST bills (tax invoices) in a date range, not cancelled. */
function taxBills(data, from, to) {
  return realBills(data).filter((i) => i.billType === 'tax' && inRange(i.date, from, to))
    .sort((a, b) => (a.date + a.number < b.date + b.number ? -1 : 1));
}

const B2CL_LIMIT = 10000000; // ₹1,00,000 in paise (inter-state B2C invoices above this go to B2CL)

function classify(data, inv) {
  const client = byId(data.clients, inv.clientId);
  const gstin = normaliseGstin(client?.gstin || inv.clientGstin);
  if (gstin) return { section: 'b2b', client, gstin };
  if (inv.taxType === 'inter' && invoiceTotal(inv) > B2CL_LIMIT) return { section: 'b2cl', client, gstin: '' };
  return { section: 'b2cs', client, gstin: '' };
}

/**
 * GSTR-1 style tables (column names follow the GST offline tool templates).
 * Returns { b2b, b2cl, b2cs, hsn, docs, register } – each an array of rows, first row = headers.
 */
export function gstr1(data, from, to) {
  const bills = taxBills(data, from, to);
  const b2b = [['GSTIN/UIN of Recipient', 'Receiver Name', 'Invoice Number', 'Invoice date', 'Invoice Value',
    'Place Of Supply', 'Reverse Charge', 'Applicable % of Tax Rate', 'Invoice Type', 'E-Commerce GSTIN', 'Rate',
    'Taxable Value', 'Cess Amount']];
  const b2cl = [['Invoice Number', 'Invoice date', 'Invoice Value', 'Place Of Supply', 'Applicable % of Tax Rate',
    'Rate', 'Taxable Value', 'Cess Amount', 'E-Commerce GSTIN']];
  const b2csMap = new Map();
  const hsnMap = new Map();

  for (const inv of bills) {
    const { section, client, gstin } = classify(data, inv);
    const pos = placeOfSupplyLabel(inv.placeOfSupply);
    const t = inv.totals;
    if (section === 'b2b') {
      b2b.push([gstin, client?.name || inv.clientName || '', inv.number, formatDateGst(inv.date), plain(t.total), pos, 'N', '',
        'Regular B2B', '', inv.gstRate, plain(t.taxable), '0.00']);
    } else if (section === 'b2cl') {
      b2cl.push([inv.number, formatDateGst(inv.date), plain(t.total), pos, '', inv.gstRate, plain(t.taxable), '0.00', '']);
    } else {
      const k = `${pos}|${inv.gstRate}`;
      const cur = b2csMap.get(k) || { pos, rate: inv.gstRate, taxable: 0 };
      cur.taxable += t.taxable;
      b2csMap.set(k, cur);
    }
    // HSN/SAC summary (split B2B / B2C as the portal now asks)
    const sac = (inv.items?.[0]?.sac) || data.business.defaultSac || '998391';
    const tab = section === 'b2b' ? 'B2B' : 'B2C';
    const hk = `${tab}|${sac}|${inv.gstRate}`;
    const h = hsnMap.get(hk) || { tab, sac, rate: inv.gstRate, qty: 0, value: 0, taxable: 0, igst: 0, cgst: 0, sgst: 0 };
    h.qty += 1;
    h.value += t.total;
    h.taxable += t.taxable;
    h.igst += t.igst;
    h.cgst += t.cgst;
    h.sgst += t.sgst;
    hsnMap.set(hk, h);
  }

  const b2cs = [['Type', 'Place Of Supply', 'Applicable % of Tax Rate', 'Rate', 'Taxable Value', 'Cess Amount', 'E-Commerce GSTIN']];
  for (const r of b2csMap.values()) b2cs.push(['OE', r.pos, '', r.rate, plain(r.taxable), '0.00', '']);

  const hsn = [['Type', 'HSN', 'Description', 'UQC', 'Total Quantity', 'Total Value', 'Rate', 'Taxable Value',
    'Integrated Tax Amount', 'Central Tax Amount', 'State/UT Tax Amount', 'Cess Amount']];
  for (const h of hsnMap.values()) {
    hsn.push([h.tab, h.sac, 'Architectural services', 'NA', h.qty, plain(h.value), h.rate, plain(h.taxable),
      plain(h.igst), plain(h.cgst), plain(h.sgst), '0.00']);
  }

  // Documents issued (table 13)
  const allTax = live(data.invoices).filter((i) => i.billType === 'tax' && inRange(i.date, from, to))
    .map((i) => i.number).sort();
  const cancelled = live(data.invoices).filter((i) => i.billType === 'tax' && i.cancelled && inRange(i.date, from, to)).length;
  const docs = [['Nature of Document', 'Sr. No. From', 'Sr. No. To', 'Total Number', 'Cancelled']];
  if (allTax.length) docs.push(['Invoices for outward supply', allTax[0], allTax[allTax.length - 1], allTax.length, cancelled]);

  // Full register – easiest for the CA to check against
  const register = [['Invoice date', 'Invoice number', 'Client', 'Client GSTIN', 'Place of supply', 'SAC', 'GST rate %',
    'Taxable value', 'CGST', 'SGST', 'IGST', 'Round off', 'Invoice total', 'Received so far', 'Section']];
  for (const inv of bills) {
    const { section, client, gstin } = classify(data, inv);
    const t = inv.totals;
    register.push([formatDateDMY(inv.date), inv.number, client?.name || inv.clientName || '', gstin,
      placeOfSupplyLabel(inv.placeOfSupply), inv.items?.[0]?.sac || data.business.defaultSac, inv.gstRate,
      plain(t.taxable), plain(t.cgst), plain(t.sgst), plain(t.igst), plain(t.roundOff), plain(t.total),
      plain(paidOnInvoice(data, inv.id)), section.toUpperCase()]);
  }

  return { b2b, b2cl, b2cs, hsn, docs, register };
}

export function gstr1Csv(data, from, to) {
  const t = gstr1(data, from, to);
  return Object.fromEntries(Object.entries(t).map(([k, rows]) => [k, toCsv(rows)]));
}

/** Income summary for a financial year, month by month and client by client. */
export function incomeSummary(data, startYear) {
  const { from, to } = fyRange(startYear);
  const bills = realBills(data).filter((i) => inRange(i.date, from, to));
  const pays = live(data.payments).filter((p) => inRange(p.date, from, to));
  const months = FY_MONTHS.map((mm) => {
    const yr = Number(mm) >= 4 ? startYear : startYear + 1;
    const key = `${yr}-${mm}`;
    const mb = bills.filter((i) => i.date.startsWith(key));
    const mp = pays.filter((p) => p.date.startsWith(key));
    return {
      key,
      label: `${monthName(mm)} ${yr}`,
      fees: mb.reduce((s, i) => s + (i.totals?.taxable || 0), 0),
      gst: mb.reduce((s, i) => s + (i.totals?.tax || 0), 0),
      billed: mb.reduce((s, i) => s + invoiceTotal(i), 0),
      received: mp.reduce((s, p) => s + (p.amount || 0), 0),
      tds: mp.reduce((s, p) => s + (p.tds || 0), 0),
      count: mb.length,
    };
  });
  const sum = (k) => months.reduce((s, m) => s + m[k], 0);
  const clients = new Map();
  for (const i of bills) {
    const c = clients.get(i.clientId) || { clientId: i.clientId, fees: 0, billed: 0, received: 0 };
    c.fees += i.totals?.taxable || 0;
    c.billed += invoiceTotal(i);
    clients.set(i.clientId, c);
  }
  for (const p of pays) {
    const c = clients.get(p.clientId) || { clientId: p.clientId, fees: 0, billed: 0, received: 0 };
    c.received += (p.amount || 0) + (p.tds || 0);
    clients.set(p.clientId, c);
  }
  const byClient = [...clients.values()]
    .map((c) => ({ ...c, name: byId(data.clients, c.clientId)?.name || '(unknown client)' }))
    .sort((a, b) => b.fees - a.fees);
  return {
    startYear,
    months,
    totals: { fees: sum('fees'), gst: sum('gst'), billed: sum('billed'), received: sum('received'), tds: sum('tds'), count: sum('count') },
    byClient,
  };
}

export function incomeSummaryCsv(summary) {
  const rows = [['Month', 'Bills', 'Fees (before GST)', 'GST', 'Billed (with GST)', 'Received', 'TDS deducted by clients']];
  for (const m of summary.months) rows.push([m.label, m.count, plain(m.fees), plain(m.gst), plain(m.billed), plain(m.received), plain(m.tds)]);
  const t = summary.totals;
  rows.push(['Total', t.count, plain(t.fees), plain(t.gst), plain(t.billed), plain(t.received), plain(t.tds)]);
  return toCsv(rows);
}

/**
 * Client statement: every bill (amount owed) and payment (amount paid) in date order with a running balance.
 * Proformas are not included – they are only requests.
 */
export function clientStatement(data, clientId, from, to) {
  const bills = realBills(data).filter((i) => i.clientId === clientId);
  const pays = live(data.payments).filter((p) => p.clientId === clientId);
  const entries = [];
  for (const i of bills) {
    const proj = byId(data.projects, i.projectId);
    entries.push({ date: i.date, kind: 'bill', ref: i.number, details: `Invoice${proj ? ' – ' + proj.name : ''}`, debit: invoiceTotal(i), credit: 0 });
  }
  for (const p of pays) {
    const inv = byId(data.invoices, p.invoiceId);
    const ref = [p.mode, p.reference].filter(Boolean).join(' ');
    entries.push({ date: p.date, kind: 'payment', ref: inv?.number || '', details: `Payment received${ref ? ' (' + ref + ')' : ''}`, debit: 0, credit: p.amount || 0 });
    if (p.tds) entries.push({ date: p.date, kind: 'tds', ref: inv?.number || '', details: 'TDS deducted by client', debit: 0, credit: p.tds });
  }
  entries.sort((a, b) => (a.date === b.date ? (a.kind === 'bill' ? -1 : 1) : a.date < b.date ? -1 : 1));
  let opening = 0;
  const rows = [];
  for (const e of entries) {
    if (from && e.date < from) { opening += e.debit - e.credit; continue; }
    if (to && e.date > to) continue;
    rows.push(e);
  }
  let bal = opening;
  for (const r of rows) { bal += r.debit - r.credit; r.balance = bal; }
  return {
    opening,
    rows,
    closing: bal,
    totalBilled: rows.reduce((s, r) => s + r.debit, 0),
    totalPaid: rows.reduce((s, r) => s + r.credit, 0),
  };
}

export { fyStartYear, stateName };
