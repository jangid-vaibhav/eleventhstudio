import { emptyData, withTotals } from '../src/lib/model.js';
import { gstinCheckChar } from '../src/lib/gst.js';

export const gstin = (first14) => first14 + gstinCheckChar(first14);

/** A small realistic dataset: firm in Maharashtra, one client in Maharashtra, one in Karnataka, one unregistered. */
export function sampleData() {
  const d = emptyData();
  d.business = { ...d.business, name: '11 Studio', stateCode: '27', gstin: gstin('27ABCDE1234F1Z'), gstRegisteredFrom: '2025-10-01', invoicePrefix: '11S', updatedAt: '2025-10-01T00:00:00Z' };
  const t = '2025-10-01T00:00:00Z';
  d.clients = [
    { id: 'c1', name: 'Mehta Builders', gstin: gstin('27AAACM1234K1Z'), stateCode: '27', updatedAt: t },
    { id: 'c2', name: 'Rao Interiors Pvt Ltd', gstin: gstin('29AABCR5678L1Z'), stateCode: '29', updatedAt: t },
    { id: 'c3', name: 'Mr. Anil Sharma', gstin: '', stateCode: '27', updatedAt: t },
  ];
  d.projects = [
    { id: 'p1', clientId: 'c1', name: 'Mehta Residence, Pune', fee: 50000000, updatedAt: t },
    { id: 'p2', clientId: 'c2', name: 'Rao Office Fit-out', fee: null, siteStateCode: '29', updatedAt: t },
    { id: 'p3', clientId: 'c3', name: 'Sharma Flat Interiors', fee: 20000000, updatedAt: t },
  ];
  const mk = (o) => withTotals({ gstRate: 18, items: [{ description: 'Professional fees', sac: '998391', qty: 1, rate: o.rate }], createdAt: t, updatedAt: t, ...o }, d.business);
  d.invoices = [
    mk({ id: 'i0', billType: 'nongst', number: '11S/24-25/014', date: '2025-02-10', clientId: 'c1', projectId: 'p1', placeOfSupply: '27', rate: 10000000 }),
    mk({ id: 'i1', billType: 'tax', number: '11S/25-26/001', date: '2025-10-15', clientId: 'c1', projectId: 'p1', placeOfSupply: '27', rate: 10000000 }),
    mk({ id: 'i2', billType: 'tax', number: '11S/25-26/002', date: '2025-11-03', clientId: 'c2', projectId: 'p2', placeOfSupply: '29', rate: 25000000 }),
    mk({ id: 'i3', billType: 'tax', number: '11S/25-26/003', date: '2025-11-20', clientId: 'c3', projectId: 'p3', placeOfSupply: '27', rate: 5000000 }),
    mk({ id: 'pi1', billType: 'proforma', number: 'PI/25-26/001', date: '2025-12-01', clientId: 'c1', projectId: 'p1', placeOfSupply: '27', rate: 15000000 }),
  ];
  d.payments = [
    { id: 'y0', date: '2025-03-01', amount: 10000000, tds: 0, mode: 'Bank transfer', clientId: 'c1', projectId: 'p1', invoiceId: 'i0', updatedAt: t },
    // Mehta paid ₹1,08,000 + ₹10,000 TDS against ₹1,18,000
    { id: 'y1', date: '2025-10-25', amount: 10800000, tds: 1000000, mode: 'UPI', reference: 'UTR123', clientId: 'c1', projectId: 'p1', invoiceId: 'i1', updatedAt: t },
    // Rao paid half
    { id: 'y2', date: '2025-11-30', amount: 14750000, tds: 0, mode: 'Bank transfer', clientId: 'c2', projectId: 'p2', invoiceId: 'i2', updatedAt: t },
  ];
  return d;
}
