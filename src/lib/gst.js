import { percentOf, divRound } from './money.js';

// GST state codes (first two digits of a GSTIN) – names as used on the GST portal.
export const STATES = [
  ['01', 'Jammu and Kashmir'], ['02', 'Himachal Pradesh'], ['03', 'Punjab'], ['04', 'Chandigarh'],
  ['05', 'Uttarakhand'], ['06', 'Haryana'], ['07', 'Delhi'], ['08', 'Rajasthan'], ['09', 'Uttar Pradesh'],
  ['10', 'Bihar'], ['11', 'Sikkim'], ['12', 'Arunachal Pradesh'], ['13', 'Nagaland'], ['14', 'Manipur'],
  ['15', 'Mizoram'], ['16', 'Tripura'], ['17', 'Meghalaya'], ['18', 'Assam'], ['19', 'West Bengal'],
  ['20', 'Jharkhand'], ['21', 'Odisha'], ['22', 'Chhattisgarh'], ['23', 'Madhya Pradesh'], ['24', 'Gujarat'],
  ['26', 'Dadra and Nagar Haveli and Daman and Diu'], ['27', 'Maharashtra'], ['29', 'Karnataka'],
  ['30', 'Goa'], ['31', 'Lakshadweep'], ['32', 'Kerala'], ['33', 'Tamil Nadu'], ['34', 'Puducherry'],
  ['35', 'Andaman and Nicobar Islands'], ['36', 'Telangana'], ['37', 'Andhra Pradesh'], ['38', 'Ladakh'],
  ['97', 'Other Territory'], ['96', 'Outside India'],
];

const STATE_MAP = new Map(STATES);
// Old codes still found on older GSTINs/invoices
STATE_MAP.set('25', 'Daman and Diu');
STATE_MAP.set('28', 'Andhra Pradesh (Old)');

export function stateName(code) {
  return STATE_MAP.get(String(code || '').padStart(2, '0')) || '';
}

/** "27" -> "27-Maharashtra" (format used in GSTR-1 files) */
export function placeOfSupplyLabel(code) {
  const name = stateName(code);
  return name ? `${String(code).padStart(2, '0')}-${name}` : '';
}

const GSTIN_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
export const GSTIN_PATTERN = /\b\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]\b/;

export function normaliseGstin(g) {
  return String(g || '').toUpperCase().replace(/[^0-9A-Z]/g, '');
}

/** Checksum digit of a GSTIN (15th character), computed from the first 14. */
export function gstinCheckChar(first14) {
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const v = GSTIN_CHARS.indexOf(first14[i]);
    if (v < 0) return null;
    const product = v * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(product / 36) + (product % 36);
  }
  return GSTIN_CHARS[(36 - (sum % 36)) % 36];
}

/**
 * Check a GSTIN. Returns { ok, reason, stateCode, pan }.
 * An empty GSTIN is "ok" (unregistered client) with stateCode ''.
 */
export function checkGstin(raw) {
  const g = normaliseGstin(raw);
  if (!g) return { ok: true, empty: true, stateCode: '', pan: '' };
  if (g.length !== 15) return { ok: false, reason: 'A GSTIN has 15 characters.' };
  if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][0-9A-Z][Z][0-9A-Z]$/.test(g)) {
    return { ok: false, reason: 'This does not look like a GSTIN (format: 27ABCDE1234F1Z5).' };
  }
  const stateCode = g.slice(0, 2);
  if (!STATE_MAP.has(stateCode)) return { ok: false, reason: `Unknown state code ${stateCode}.` };
  if (gstinCheckChar(g.slice(0, 14)) !== g[14]) {
    return { ok: false, reason: 'The last character does not match – please re-check for a typo.', stateCode };
  }
  return { ok: true, stateCode, pan: g.slice(2, 12) };
}

/** State code from the first two digits of a GSTIN ('' if none). */
export function stateFromGstin(raw) {
  const g = normaliseGstin(raw);
  if (g.length >= 2 && STATE_MAP.has(g.slice(0, 2))) return g.slice(0, 2);
  return '';
}

/**
 * Decide which tax applies.
 *  - 'none'  : non-GST bill (before registration)
 *  - 'intra' : same state  -> CGST + SGST (half rate each)
 *  - 'inter' : other state -> IGST (full rate)
 */
export function taxTypeFor({ billType, businessStateCode, placeOfSupply }) {
  if (billType === 'nongst') return 'none';
  if (!businessStateCode || !placeOfSupply) return 'intra';
  return String(businessStateCode).padStart(2, '0') === String(placeOfSupply).padStart(2, '0') ? 'intra' : 'inter';
}

/** Line amount in paise: qty (decimal, up to 3 places) x rate (paise). */
export function lineAmount(qty, ratePaise) {
  const q = Math.round(Number(qty || 0) * 1000);
  return divRound(Math.round(ratePaise || 0) * q, 1000);
}

/**
 * Work out every total on an invoice. All inputs/outputs are integer paise.
 *
 * Rules:
 *  - Each line is rounded to the paisa.
 *  - Tax is calculated on the total taxable value (not per line).
 *  - CGST and SGST are each calculated at half the rate and rounded separately
 *    (so CGST + SGST can differ from IGST by a paisa – that is correct).
 *  - Rounding is "half up" to the nearest paisa.
 *  - If roundToRupee is on, the grand total is rounded to the nearest rupee
 *    (50 paise and above goes up) and the difference is shown as "Round off".
 */
export function computeInvoice({ items = [], gstRate = 18, taxType = 'intra', roundToRupee = true }) {
  const lines = items.map((it) => ({ ...it, amount: lineAmount(it.qty ?? 1, it.rate) }));
  const taxable = lines.reduce((s, l) => s + l.amount, 0);
  let cgst = 0, sgst = 0, igst = 0;
  if (taxType === 'intra') {
    cgst = percentOf(taxable, gstRate / 2);
    sgst = percentOf(taxable, gstRate / 2);
  } else if (taxType === 'inter') {
    igst = percentOf(taxable, gstRate);
  }
  const tax = cgst + sgst + igst;
  const beforeRound = taxable + tax;
  let roundOff = 0;
  if (roundToRupee) {
    const rounded = divRound(beforeRound, 100) * 100;
    roundOff = rounded - beforeRound;
  }
  return {
    lines,
    taxable,
    cgst,
    sgst,
    igst,
    tax,
    roundOff,
    total: beforeRound + roundOff,
    gstRate: taxType === 'none' ? 0 : Number(gstRate),
    taxType,
  };
}
