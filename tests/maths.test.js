import { describe, it, expect } from 'vitest';
import { toPaise, formatINR, amountInWords, percentOf, divRound, plain } from '../src/lib/money.js';
import { computeInvoice, checkGstin, stateFromGstin, taxTypeFor, gstinCheckChar, lineAmount } from '../src/lib/gst.js';
import { fyStartYear, fyLabel, nextNumber, todayIST } from '../src/lib/fy.js';

describe('money', () => {
  it('parses rupee strings to paise exactly', () => {
    expect(toPaise('1,23,456.78')).toBe(12345678);
    expect(toPaise('₹ 500')).toBe(50000);
    expect(toPaise(1.005)).toBe(101); // classic float trap
    expect(toPaise('10.005')).toBe(1001);
    expect(toPaise('10.004')).toBe(1000);
    expect(toPaise('')).toBe(0);
    expect(toPaise('abc')).toBe(0);
    expect(toPaise('-250.5')).toBe(-25050);
  });
  it('formats in Indian style', () => {
    expect(formatINR(12345600)).toBe('₹1,23,456.00');
    expect(formatINR(1234567890)).toBe('₹1,23,45,678.90');
    expect(formatINR(99)).toBe('₹0.99');
    expect(formatINR(100000)).toBe('₹1,000.00');
    expect(formatINR(-5000050)).toBe('-₹50,000.50');
    expect(formatINR(1000000000000)).toBe('₹10,00,00,00,000.00');
    expect(plain(123456)).toBe('1234.56');
  });
  it('rounds half up exactly', () => {
    expect(divRound(5, 10)).toBe(1);
    expect(divRound(4, 10)).toBe(0);
    expect(divRound(-5, 10)).toBe(-1);
    expect(percentOf(1005, 9)).toBe(90); // 90.45 paise -> 90
    expect(percentOf(1005, 18)).toBe(181); // 180.9 -> 181
    expect(percentOf(5000, 9)).toBe(450);
  });
  it('writes amounts in words (Indian system)', () => {
    expect(amountInWords(12345650)).toBe('Rupees One Lakh Twenty Three Thousand Four Hundred Fifty Six and Fifty Paise Only');
    expect(amountInWords(11800000)).toBe('Rupees One Lakh Eighteen Thousand Only');
    expect(amountInWords(1234567800)).toBe('Rupees One Crore Twenty Three Lakh Forty Five Thousand Six Hundred Seventy Eight Only');
    expect(amountInWords(100)).toBe('Rupees One Only');
    expect(amountInWords(5)).toBe('Rupees Zero and Five Paise Only');
    expect(amountInWords(10000000000)).toBe('Rupees Ten Crore Only');
  });
});

describe('GSTIN', () => {
  it('validates checksum and finds the state', () => {
    // Build a valid GSTIN for Maharashtra from a sample PAN
    const first14 = '27AAPFU0939F1Z';
    const g = first14 + gstinCheckChar(first14);
    expect(g).toBe('27AAPFU0939F1ZV');
    expect(checkGstin(g)).toMatchObject({ ok: true, stateCode: '27', pan: 'AAPFU0939F' });
    expect(checkGstin('27AAPFU0939F1ZA').ok).toBe(false); // wrong check char
    expect(checkGstin('27AAPFU0939F1').ok).toBe(false);
    expect(checkGstin('').ok).toBe(true);
    expect(checkGstin('29aapfu0939f1z' + gstinCheckChar('29AAPFU0939F1Z')).stateCode).toBe('29');
    expect(stateFromGstin('07ABCDE1234F1Z5')).toBe('07');
    expect(stateFromGstin('')).toBe('');
  });
  it('picks CGST+SGST for same state and IGST otherwise', () => {
    expect(taxTypeFor({ billType: 'tax', businessStateCode: '27', placeOfSupply: '27' })).toBe('intra');
    expect(taxTypeFor({ billType: 'tax', businessStateCode: '27', placeOfSupply: '29' })).toBe('inter');
    expect(taxTypeFor({ billType: 'proforma', businessStateCode: '27', placeOfSupply: '7' })).toBe('inter');
    expect(taxTypeFor({ billType: 'nongst', businessStateCode: '27', placeOfSupply: '27' })).toBe('none');
  });
});

describe('invoice maths', () => {
  it('same state: ₹1,00,000 at 18% -> CGST 9,000 + SGST 9,000', () => {
    const t = computeInvoice({ items: [{ qty: 1, rate: 10000000 }], gstRate: 18, taxType: 'intra' });
    expect(t.taxable).toBe(10000000);
    expect(t.cgst).toBe(900000);
    expect(t.sgst).toBe(900000);
    expect(t.igst).toBe(0);
    expect(t.roundOff).toBe(0);
    expect(t.total).toBe(11800000);
  });
  it('other state: ₹1,00,000 at 18% -> IGST 18,000', () => {
    const t = computeInvoice({ items: [{ qty: 1, rate: 10000000 }], gstRate: 18, taxType: 'inter' });
    expect(t.igst).toBe(1800000);
    expect(t.cgst + t.sgst).toBe(0);
    expect(t.total).toBe(11800000);
  });
  it('rounds CGST and SGST separately and rounds the total to the rupee', () => {
    // taxable ₹12,345.67 -> 9% = 1111.1103 -> ₹1,111.11 each; total 14567.89 -> 14568, round off +0.11
    const t = computeInvoice({ items: [{ qty: 1, rate: 1234567 }], gstRate: 18, taxType: 'intra' });
    expect(t.cgst).toBe(111111);
    expect(t.sgst).toBe(111111);
    expect(t.taxable + t.tax).toBe(1456789);
    expect(t.roundOff).toBe(11);
    expect(t.total).toBe(1456800);
    // IGST version: 18% of 12345.67 = 2222.2206 -> 2222.22; total 14567.89 -> 14568
    const i = computeInvoice({ items: [{ qty: 1, rate: 1234567 }], gstRate: 18, taxType: 'inter' });
    expect(i.igst).toBe(222222);
    expect(i.total).toBe(1456800);
  });
  it('rounds the grand total down when below 50 paise', () => {
    // ₹1,000.40 at 18% IGST: 180.072 -> 180.07; 1180.47 -> 1180, round off -0.47
    const t = computeInvoice({ items: [{ qty: 1, rate: 100040 }], gstRate: 18, taxType: 'inter' });
    expect(t.igst).toBe(18007);
    expect(t.roundOff).toBe(-47);
    expect(t.total).toBe(118000);
  });
  it('exactly 50 paise rounds up', () => {
    // taxable 0.50 non-GST -> total 1.00
    const t = computeInvoice({ items: [{ qty: 1, rate: 50 }], taxType: 'none' });
    expect(t.total).toBe(100);
    expect(t.roundOff).toBe(50);
  });
  it('odd paise: CGST+SGST can differ from IGST by a paisa', () => {
    const intra = computeInvoice({ items: [{ qty: 1, rate: 1005 }], gstRate: 18, taxType: 'intra', roundToRupee: false });
    const inter = computeInvoice({ items: [{ qty: 1, rate: 1005 }], gstRate: 18, taxType: 'inter', roundToRupee: false });
    expect(intra.cgst).toBe(90);
    expect(intra.sgst).toBe(90);
    expect(inter.igst).toBe(181);
  });
  it('multiple lines with quantities (area x rate)', () => {
    // 1,250.5 sq ft x ₹45.50 = 56897.75 ; 2 site visits x ₹2,500 = 5000
    expect(lineAmount(1250.5, 4550)).toBe(5689775);
    const t = computeInvoice({
      items: [{ qty: 1250.5, rate: 4550 }, { qty: 2, rate: 250000 }],
      gstRate: 18,
      taxType: 'intra',
    });
    expect(t.taxable).toBe(6189775);
    expect(t.cgst).toBe(557080); // 5570.7975 -> 5570.80
    expect(t.sgst).toBe(557080);
    expect(t.total).toBe(7303935 + 0 - 35 + 0); // 73039.35 -> 73039.00
    expect(t.roundOff).toBe(-35);
  });
  it('non-GST bill has no tax', () => {
    const t = computeInvoice({ items: [{ qty: 1, rate: 5000000 }], gstRate: 18, taxType: 'none' });
    expect(t.tax).toBe(0);
    expect(t.total).toBe(5000000);
    expect(t.gstRate).toBe(0);
  });
  it('5% and 12% rates work too', () => {
    const t = computeInvoice({ items: [{ qty: 1, rate: 333333 }], gstRate: 5, taxType: 'intra', roundToRupee: false });
    expect(t.cgst).toBe(8333); // 2.5% of 3333.33 = 83.333 -> 83.33
    expect(t.sgst).toBe(8333);
  });
});

describe('financial year and numbering', () => {
  it('works out the FY (April to March)', () => {
    expect(fyStartYear('2025-04-01')).toBe(2025);
    expect(fyStartYear('2026-03-31')).toBe(2025);
    expect(fyStartYear('2025-03-31')).toBe(2024);
    expect(fyLabel(2025)).toBe('2025-26');
    expect(fyLabel(2099)).toBe('2099-00');
  });
  it('numbers invoices and resets each April', () => {
    const existing = ['11S/25-26/001', '11S/25-26/002', '11S/24-25/017', 'OLD-55', 'PI/25-26/009'];
    expect(nextNumber(existing, '11S', 2025)).toBe('11S/25-26/003');
    expect(nextNumber(existing, '11S', 2026)).toBe('11S/26-27/001');
    expect(nextNumber(existing, 'PI', 2025)).toBe('PI/25-26/010');
    expect(nextNumber(['11S/25-26/999'], '11S', 2025)).toBe('11S/25-26/1000');
  });
  it('gives today in IST', () => {
    // 20:00 UTC on 31 March = 01:30 IST on 1 April
    expect(todayIST(new Date('2026-03-31T20:00:00Z'))).toBe('2026-04-01');
  });
});
