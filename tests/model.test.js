import { describe, it, expect } from 'vitest';
import { sampleData, gstin } from './fixtures.js';
import { invoiceStatus, invoiceBalance, projectSummary, clientSummary, dashboard, convertProforma, suggestNumber, defaultBillTypeFor, defaultPlaceOfSupply, isDuplicateNumber, byId } from '../src/lib/model.js';
import { mergeData } from '../src/lib/merge.js';
import { gstr1, incomeSummary, clientStatement } from '../src/lib/reports.js';
import { buildIndex, search } from '../src/lib/search.js';

describe('invoices and payments', () => {
  const d = sampleData();
  it('calculates GST per client state', () => {
    const i1 = byId(d.invoices, 'i1');
    expect(i1.taxType).toBe('intra');
    expect(i1.totals).toMatchObject({ taxable: 10000000, cgst: 900000, sgst: 900000, igst: 0, total: 11800000 });
    const i2 = byId(d.invoices, 'i2');
    expect(i2.taxType).toBe('inter');
    expect(i2.totals).toMatchObject({ igst: 4500000, total: 29500000 });
    expect(byId(d.invoices, 'i0').totals).toMatchObject({ tax: 0, total: 10000000 });
  });
  it('counts TDS as paid', () => {
    expect(invoiceStatus(d, byId(d.invoices, 'i1'))).toBe('paid');
    expect(invoiceStatus(d, byId(d.invoices, 'i2'))).toBe('part-paid');
    expect(invoiceBalance(d, byId(d.invoices, 'i2'))).toBe(14750000);
    expect(invoiceStatus(d, byId(d.invoices, 'i3'))).toBe('unpaid');
    expect(invoiceStatus(d, byId(d.invoices, 'pi1'))).toBe('awaiting');
  });
  it('summarises projects and clients', () => {
    const s = projectSummary(d, byId(d.projects, 'p1'));
    expect(s.billed).toBe(10000000 + 11800000);
    expect(s.received).toBe(10000000 + 10800000 + 1000000);
    expect(s.due).toBe(0);
    expect(s.notYetBilled).toBe(50000000 - 20000000);
    expect(s.progressPct).toBe(40);
    expect(projectSummary(d, byId(d.projects, 'p2')).notYetBilled).toBe(null);
    expect(clientSummary(d, 'c3').due).toBe(5900000);
  });
  it('builds the dashboard for the current FY', () => {
    const db = dashboard(d, '2025-12-16');
    expect(db.fy).toBe(2025);
    expect(db.receivedThisFy).toBe(10800000 + 14750000); // March 2025 payment is last FY
    expect(db.tdsThisFy).toBe(1000000);
    expect(db.gstThisFy).toBe(1800000 + 4500000 + 900000);
    expect(db.totalOutstanding).toBe(14750000 + 5900000);
    expect(db.outstanding.map((r) => r.client.id)).toEqual(['c2', 'c3']);
    expect(db.unpaid.map((r) => r.invoice.id)).toEqual(['i2', 'i3']);
    expect(db.openProformas.map((i) => i.id)).toEqual(['pi1']);
  });
  it('suggests the next numbers and bill type', () => {
    expect(suggestNumber(d, 'tax', '2025-12-16')).toBe('11S/25-26/004');
    expect(suggestNumber(d, 'proforma', '2025-12-16')).toBe('PI/25-26/002');
    expect(suggestNumber(d, 'tax', '2026-04-02')).toBe('11S/26-27/001');
    expect(defaultBillTypeFor('2025-09-30', d.business)).toBe('nongst');
    expect(defaultBillTypeFor('2025-10-01', d.business)).toBe('tax');
    expect(isDuplicateNumber(d, '11s/25-26/001')).toBe(true);
    expect(isDuplicateNumber(d, '11S/25-26/001', 'i1')).toBe(false);
  });
  it('uses the site state as place of supply when set', () => {
    expect(defaultPlaceOfSupply(d, 'c2', 'p2')).toBe('29');
    expect(defaultPlaceOfSupply(d, 'c1', 'p1')).toBe('27');
  });
  it('converts a proforma into a tax invoice when paid', () => {
    const { data: d2, invoice, payment } = convertProforma(d, 'pi1', { date: '2025-12-16', amount: 16200000, tds: 1500000, mode: 'Bank transfer', reference: 'NEFT9' });
    expect(invoice.billType).toBe('tax');
    expect(invoice.number).toBe('11S/25-26/004');
    expect(invoice.fromProforma).toBe('pi1');
    expect(invoice.totals.total).toBe(17700000);
    expect(byId(d2.invoices, 'pi1').convertedTo).toBe(invoice.id);
    expect(invoiceStatus(d2, byId(d2.invoices, 'pi1'))).toBe('converted');
    expect(payment.invoiceId).toBe(invoice.id);
    expect(invoiceStatus(d2, invoice)).toBe('paid'); // 1,62,000 paid + 15,000 TDS (10% of fees) = 1,77,000
  });
});

describe('sync merge', () => {
  it('keeps the newer version of each record and syncs deletions', () => {
    const a = sampleData();
    const b = sampleData();
    a.clients[0] = { ...a.clients[0], phone: '98200 00000', updatedAt: '2025-12-01T10:00:00Z' };
    b.clients[1] = { ...b.clients[1], deleted: true, updatedAt: '2025-12-02T10:00:00Z' };
    b.clients.push({ id: 'c9', name: 'New on phone', updatedAt: '2025-12-03T00:00:00Z' });
    const m = mergeData(a, b);
    expect(m.clients.find((c) => c.id === 'c1').phone).toBe('98200 00000');
    expect(m.clients.find((c) => c.id === 'c2').deleted).toBe(true);
    expect(m.clients.find((c) => c.id === 'c9')).toBeTruthy();
    expect(m.clients.length).toBe(4);
  });
});

describe('reports', () => {
  const d = sampleData();
  it('makes GSTR-1 tables', () => {
    const r = gstr1(d, '2025-10-01', '2025-12-31');
    expect(r.b2b.length).toBe(3); // header + 2 registered clients
    expect(r.b2b[1]).toEqual([gstin('27AAACM1234K1Z'), 'Mehta Builders', '11S/25-26/001', '15-Oct-2025', '118000.00', '27-Maharashtra', 'N', '', 'Regular B2B', '', 18, '100000.00', '0.00']);
    expect(r.b2b[2][5]).toBe('29-Karnataka');
    expect(r.b2cs).toEqual([
      ['Type', 'Place Of Supply', 'Applicable % of Tax Rate', 'Rate', 'Taxable Value', 'Cess Amount', 'E-Commerce GSTIN'],
      ['OE', '27-Maharashtra', '', 18, '50000.00', '0.00', ''],
    ]);
    const hsnB2B = r.hsn.find((x) => x[0] === 'B2B');
    expect(hsnB2B).toEqual(['B2B', '998391', 'Architectural services', 'NA', 2, '413000.00', 18, '350000.00', '45000.00', '9000.00', '9000.00', '0.00']);
    expect(r.docs[1]).toEqual(['Invoices for outward supply', '11S/25-26/001', '11S/25-26/003', 3, 0]);
    expect(r.register.length).toBe(4);
  });
  it('makes the income summary', () => {
    const s = incomeSummary(d, 2025);
    expect(s.months[0].label).toBe('Apr 2025');
    expect(s.months[11].label).toBe('Mar 2026');
    expect(s.totals.fees).toBe(10000000 + 25000000 + 5000000);
    expect(s.totals.received).toBe(10800000 + 14750000);
    expect(s.byClient[0].name).toBe('Rao Interiors Pvt Ltd');
  });
  it('makes a client statement with a running balance', () => {
    const st = clientStatement(d, 'c1', '2025-04-01', '2026-03-31');
    expect(st.opening).toBe(0); // old bill paid in full last year
    expect(st.rows.map((r) => r.kind)).toEqual(['bill', 'payment', 'tds']);
    expect(st.closing).toBe(0);
    const all = clientStatement(d, 'c2');
    expect(all.closing).toBe(14750000);
  });
});

describe('search', () => {
  it('finds clients, invoices and old records', () => {
    const d = sampleData();
    d.records = [{ id: 'r1', title: 'Mehta Residence handover', kind: 'Project completion / handover', year: '2021', text: 'Keys handed over. Snag list closed.', updatedAt: 'x' }];
    const idx = buildIndex(d);
    expect(search(idx, 'mehta')[0].type).toBe('Client');
    expect(search(idx, 'snag list').map((r) => r.id)).toEqual(['r1']);
    expect(search(idx, '25-26/002')[0].id).toBe('i2');
    expect(search(idx, 'rao karnataka')).toEqual([]);
  });
});
