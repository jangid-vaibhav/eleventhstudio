import { describe, it, expect } from 'vitest';
import { parseInvoiceText, parseDateLoose, draftsFromSheet } from '../src/lib/importParse.js';
import { gstin } from './fixtures.js';
import { parseCsv, toCsv } from '../src/lib/csv.js';

describe('dates', () => {
  it('reads Indian date styles', () => {
    expect(parseDateLoose('05/11/2025')).toBe('2025-11-05');
    expect(parseDateLoose('5-11-25')).toBe('2025-11-05');
    expect(parseDateLoose('05.11.2025')).toBe('2025-11-05');
    expect(parseDateLoose('2025-11-05')).toBe('2025-11-05');
    expect(parseDateLoose('5th Nov 2025')).toBe('2025-11-05');
    expect(parseDateLoose('12-Jan-24')).toBe('2024-01-12');
    expect(parseDateLoose('September 3, 2023')).toBe('2023-09-03');
    expect(parseDateLoose(45966)).toBe('2025-11-05'); // Excel serial
    expect(parseDateLoose('31/02/2025')).toBe('');
  });
});

describe('reading text from an old invoice', () => {
  const own = gstin('27ABCDE1234F1Z');
  const client = gstin('27AAACM1234K1Z');
  it('finds the main fields in a GST invoice', () => {
    const text = `11 STUDIO
Architecture & Interiors  GSTIN: ${own}
TAX INVOICE
Invoice No: 11S/25-26/004        Invoice Date: 12/11/2025
Bill To:
M/s Mehta Builders
Shivaji Nagar, Pune
GSTIN: ${client}
Sr Description SAC Amount
1 Architectural design fees – stage 2 998391 1,50,000.00
Taxable Value 1,50,000.00
CGST @ 9% 13,500.00
SGST @ 9% 13,500.00
Grand Total ₹ 1,77,000.00
Rupees One Lakh Seventy Seven Thousand Only`;
    const r = parseInvoiceText(text, { ownGstin: own });
    expect(r.number).toBe('11S/25-26/004');
    expect(r.date).toBe('2025-11-12');
    expect(r.clientName).toBe('Mehta Builders');
    expect(r.clientGstin).toBe(client);
    expect(r.taxable).toBe(15000000);
    expect(r.cgst).toBe(1350000);
    expect(r.sgst).toBe(1350000);
    expect(r.igst).toBe(0);
    expect(r.total).toBe(17700000);
    expect(r.billType).toBe('tax');
    expect(r.warnings).toEqual([]);
  });
  it('handles an old non-GST bill', () => {
    const text = `Bill No. 2021/07
Date: 3rd March 2021
To, Mr. Anil Sharma
Interior design consultancy for flat at Baner
Total Rs. 45,000/-`;
    const r = parseInvoiceText(text);
    expect(r.number).toBe('2021/07');
    expect(r.date).toBe('2021-03-03');
    expect(r.clientName).toBe('Mr. Anil Sharma');
    expect(r.total).toBe(4500000);
    expect(r.taxable).toBe(4500000);
    expect(r.billType).toBe('nongst');
  });
  it('warns when numbers do not add up', () => {
    const r = parseInvoiceText('Invoice No: A1\nDate 01/01/2026\nBill to: X\nTaxable value 1000\nIGST 18% 180\nGrand total 1500');
    expect(r.warnings).toContain('Amount + GST does not add up to the total');
  });
});

describe('spreadsheets', () => {
  it('maps an old Excel register', () => {
    const rows = [
      ['11 Studio – Invoice register 2023-24'],
      [],
      ['Sr', 'Bill No', 'Date', 'Party Name', 'GSTIN', 'Project', 'Amount', 'CGST', 'SGST', 'IGST', 'Total', 'Received'],
      [1, '23-24/01', '15/04/2023', 'Kulkarni & Sons', '', 'Bungalow Wakad', 80000, '', '', '', '', 80000],
      [2, '23-24/02', 45100, 'Rao Interiors', gstin('29AABCR5678L1Z'), 'Office', 100000, 0, 0, 0, 100000, ''],
      ['', '', '', 'Total', '', '', 180000, '', '', '', 180000, ''],
    ];
    const { drafts, headerRow } = draftsFromSheet(rows);
    expect(headerRow).toBe(2);
    expect(drafts.length).toBe(2);
    expect(drafts[0]).toMatchObject({ number: '23-24/01', date: '2023-04-15', clientName: 'Kulkarni & Sons', projectName: 'Bungalow Wakad', taxable: 8000000, total: 8000000, received: 8000000, billType: 'nongst' });
    expect(drafts[1].date).toBe('2023-06-23');
  });
  it('reads and writes CSV', () => {
    const csv = toCsv([['a', 'b,c', 'say "hi"'], [1, '', 'x\ny']]);
    expect(parseCsv(csv)).toEqual([['a', 'b,c', 'say "hi"'], ['1', '', 'x\ny']]);
  });
});
