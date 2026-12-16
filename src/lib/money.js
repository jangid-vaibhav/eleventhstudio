// All money is handled internally as integer paise to avoid floating-point errors.
// ₹1,234.56 -> 123456 paise.

/** Convert a rupee amount (number or string like "1,23,456.78") to integer paise. */
export function toPaise(value) {
  if (value === null || value === undefined || value === '') return 0;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return 0;
    // Use the shortest decimal text of the number ("1.005") so 1.005 becomes 101 paise, not 100.
    const txt = String(value);
    if (/e/i.test(txt)) return Math.round(value * 100);
    return toPaise(txt);
  }
  let s = String(value).replace(/[₹,\s]/g, '').replace(/^Rs\.?/i, '');
  if (s === '' || s === '-' || s === '.') return 0;
  const neg = s.startsWith('-');
  if (neg) s = s.slice(1);
  if (!/^\d*\.?\d*$/.test(s)) return 0;
  const [whole, frac = ''] = s.split('.');
  // Round to 2 decimals using the third decimal (half-up)
  const f3 = (frac + '000').slice(0, 3);
  let paise = Number(whole || '0') * 100 + Number(f3.slice(0, 2));
  if (Number(f3[2]) >= 5) paise += 1;
  return neg ? -paise : paise;
}

/** Paise -> rupees as a JS number (for inputs / CSV). */
export function toRupees(paise) {
  return Math.round(paise) / 100;
}

/**
 * Integer division with "round half up" (away from zero for negatives).
 * Exact for integers – no floating point involved.
 */
export function divRound(numerator, denominator) {
  if (denominator === 0) throw new Error('Division by zero');
  const sign = Math.sign(numerator) * Math.sign(denominator);
  const n = Math.abs(numerator);
  const d = Math.abs(denominator);
  return sign * Math.floor((2 * n + d) / (2 * d));
}

/** Percentage of a paise amount. ratePct can have up to 2 decimals (e.g. 18, 2.5, 0.25). */
export function percentOf(paise, ratePct) {
  const rateHundredths = Math.round(Number(ratePct) * 100); // 18% -> 1800
  return divRound(paise * rateHundredths, 10000);
}

/** Group digits the Indian way: 1234567 -> "12,34,567" */
function groupIndian(intStr) {
  if (intStr.length <= 3) return intStr;
  const last3 = intStr.slice(-3);
  let rest = intStr.slice(0, -3);
  const parts = [];
  while (rest.length > 2) {
    parts.unshift(rest.slice(-2));
    rest = rest.slice(0, -2);
  }
  if (rest) parts.unshift(rest);
  return parts.join(',') + ',' + last3;
}

/** Format paise as Indian currency: 12345600 -> "₹1,23,456.00" */
export function formatINR(paise, { symbol = true, decimals = true } = {}) {
  const p = Math.round(Number(paise) || 0);
  const neg = p < 0;
  const abs = Math.abs(p);
  const rupees = Math.floor(abs / 100);
  const rem = abs % 100;
  let out = groupIndian(String(rupees));
  if (decimals) out += '.' + String(rem).padStart(2, '0');
  return (neg ? '-' : '') + (symbol ? '₹' : '') + out;
}

/** Plain number with 2 decimals, no grouping – for CSV files. */
export function plain(paise) {
  const p = Math.round(Number(paise) || 0);
  const neg = p < 0;
  const abs = Math.abs(p);
  return (neg ? '-' : '') + Math.floor(abs / 100) + '.' + String(abs % 100).padStart(2, '0');
}

const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
  'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function twoDigits(n) {
  if (n < 20) return ONES[n];
  return (TENS[Math.floor(n / 10)] + (n % 10 ? ' ' + ONES[n % 10] : '')).trim();
}

function threeDigits(n) {
  const h = Math.floor(n / 100);
  const r = n % 100;
  const parts = [];
  if (h) parts.push(ONES[h] + ' Hundred');
  if (r) parts.push(twoDigits(r));
  return parts.join(' ');
}

/** Whole number in words using Indian system (Crore, Lakh, Thousand). */
export function numberToWordsIndian(num) {
  num = Math.floor(Math.abs(num));
  if (num === 0) return 'Zero';
  const parts = [];
  const crore = Math.floor(num / 10000000);
  num %= 10000000;
  const lakh = Math.floor(num / 100000);
  num %= 100000;
  const thousand = Math.floor(num / 1000);
  num %= 1000;
  if (crore) parts.push(numberToWordsIndian(crore) + ' Crore');
  if (lakh) parts.push(twoDigits(lakh) + ' Lakh');
  if (thousand) parts.push(twoDigits(thousand) + ' Thousand');
  if (num) parts.push(threeDigits(num));
  return parts.join(' ');
}

/** 12345650 paise -> "Rupees One Lakh Twenty Three Thousand Four Hundred Fifty Six and Fifty Paise Only" */
export function amountInWords(paise) {
  const p = Math.abs(Math.round(paise));
  const rupees = Math.floor(p / 100);
  const ps = p % 100;
  let s = 'Rupees ' + numberToWordsIndian(rupees);
  if (ps) s += ' and ' + twoDigits(ps) + ' Paise';
  return (paise < 0 ? 'Minus ' : '') + s + ' Only';
}
