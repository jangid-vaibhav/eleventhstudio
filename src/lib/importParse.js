// Reads old invoices (text from PDFs/photos, or spreadsheet rows) and makes "draft" rows
// for the review screen. Nothing here is trusted blindly – every row is shown for checking.
import { toPaise } from './money.js';
import { normaliseGstin, checkGstin } from './gst.js';

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };

const monthNum = (w) => MONTHS[w.slice(0, 4)] ?? MONTHS[w.slice(0, 3)];
const pad = (n) => String(n).padStart(2, '0');
function ymd(y, m, d) {
  y = Number(y); m = Number(m); d = Number(d);
  if (y < 100) y += 2000;
  if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31 && y >= 1990 && y <= 2100)) return '';
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCDate() !== d) return '';
  return `${y}-${pad(m)}-${pad(d)}`;
}

/** Excel stores dates as days since 1899-12-30. */
function fromExcelSerial(n) {
  const ms = Math.round((n - 25569) * 86400 * 1000);
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

const DATE_RE_SRC = [
  '\\d{4}-\\d{1,2}-\\d{1,2}',
  '\\d{1,2}[\\/.\\-]\\d{1,2}[\\/.\\-]\\d{2,4}',
  '\\d{1,2}(?:st|nd|rd|th)?[\\s\\-.,]*(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*[\\s\\-.,]*\\d{2,4}',
  '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*[\\s\\-.]*\\d{1,2}(?:st|nd|rd|th)?,?[\\s\\-]*\\d{2,4}',
].join('|');
const DATE_RE = new RegExp(`(${DATE_RE_SRC})`, 'i');

/** Understands most ways Indians write dates (day first). Returns 'YYYY-MM-DD' or ''. */
export function parseDateLoose(v) {
  if (v === null || v === undefined || v === '') return '';
  if (v instanceof Date && !isNaN(v)) return `${v.getFullYear()}-${pad(v.getMonth() + 1)}-${pad(v.getDate())}`;
  if (typeof v === 'number' && v > 20000 && v < 80000) return fromExcelSerial(v);
  const s = String(v).trim().toLowerCase();
  let m;
  if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s))) return ymd(m[1], m[2], m[3]);
  if ((m = /(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2,4})/.exec(s))) return ymd(m[3], m[2], m[1]);
  if ((m = /(\d{1,2})(?:st|nd|rd|th)?[\s\-.,]*([a-z]{3,9})[\s\-.,]*(\d{2,4})/.exec(s))) {
    const mon = monthNum(m[2]);
    if (mon) return ymd(m[3], mon, m[1]);
  }
  if ((m = /([a-z]{3,9})[\s\-.]*(\d{1,2})(?:st|nd|rd|th)?,?[\s\-]*(\d{2,4})/.exec(s))) {
    const mon = monthNum(m[1]);
    if (mon) return ymd(m[3], mon, m[2]);
  }
  if (/^\d{5}$/.test(s)) return fromExcelSerial(Number(s));
  return '';
}

const AMOUNT_RE = /(?:rs\.?|₹|inr)?\s*(-?\d{1,3}(?:,\d{2,3})*(?:\.\d{1,2})?|-?\d+(?:\.\d{1,2})?)(?!\s*%)(?![\d,]*\.?\d*\s*%)/gi;

/** All money amounts on a line, ignoring percentages like "9%" and things that look like years in dates. */
function amountsOnLine(line) {
  const out = [];
  const cleaned = line.replace(new RegExp(DATE_RE_SRC, 'gi'), ' ').replace(/\b\d+(?:\.\d+)?\s*%/g, ' ');
  for (const m of cleaned.matchAll(AMOUNT_RE)) {
    const raw = m[1];
    if (!/\d/.test(raw)) continue;
    out.push(toPaise(raw));
  }
  return out;
}

function findAmount(lines, labelRe, { exclude } = {}) {
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (!labelRe.test(l)) continue;
    if (exclude && exclude.test(l)) continue;
    const after = l.slice(l.search(labelRe));
    let amts = amountsOnLine(after.replace(labelRe, ' '));
    if (!amts.length && lines[i + 1]) amts = amountsOnLine(lines[i + 1]);
    const nonZero = amts.filter((a) => a !== 0);
    if (nonZero.length) return nonZero[nonZero.length - 1];
    if (amts.length) return 0;
  }
  return null;
}

/**
 * Pull invoice details out of plain text (from a PDF or a photo).
 * ownGstin: the firm's own GSTIN, so we don't mistake it for the client's.
 */
export function parseInvoiceText(text, { ownGstin = '' } = {}) {
  const lines = String(text || '').split(/\r?\n/).map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const all = lines.join('\n');
  const own = normaliseGstin(ownGstin);

  const gstins = [...new Set((all.toUpperCase().replace(/(\d{2}[A-Z]{5})\s(\d{4})/g, '$1$2').match(/\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]/g) || []))];
  const clientGstin = gstins.find((g) => g !== own) || '';

  let number = '';
  const numM = /(?:invoice|bill|inv)\.?\s*(?:no|number|#)\.?\s*[:\-]?\s*([A-Z0-9][A-Z0-9/\-_.]*[A-Z0-9])/i.exec(all);
  if (numM) number = numM[1];

  let date = '';
  const dateLabel = new RegExp(`(?:invoice\\s*date|bill\\s*date|dated|date)\\s*[:\\-]?\\s*(${DATE_RE_SRC})`, 'i').exec(all);
  if (dateLabel) date = parseDateLoose(dateLabel[1]);
  if (!date) {
    const any = DATE_RE.exec(all);
    if (any) date = parseDateLoose(any[1]);
  }

  // Client name: the line after "Bill to" / "To" / "M/s"
  let clientName = '';
  for (let i = 0; i < lines.length && !clientName; i++) {
    const l = lines[i];
    let m = /^(?:bill(?:ed)?\s*to|invoice\s*to|client|customer|buyer|recipient|to)\s*[:,\-]?\s*(.*)$/i.exec(l);
    if (m) {
      let rest = m[1].replace(/^m\/s\.?\s*/i, '').trim();
      if (!rest || rest.length < 2) rest = (lines[i + 1] || '').replace(/^m\/s\.?\s*/i, '').trim();
      if (rest && !/^(gstin|address|date|invoice)/i.test(rest)) clientName = rest;
      continue;
    }
    m = /\bm\/s\.?\s*(.+)$/i.exec(l);
    if (m) clientName = m[1].trim();
  }
  clientName = clientName.replace(/\s*(gstin|gst no).*$/i, '').replace(/[,.;:]+$/, '').slice(0, 120);

  const cgst = findAmount(lines, /\bcgst\b/i);
  const sgst = findAmount(lines, /\b(sgst|utgst)\b/i);
  const igst = findAmount(lines, /\bigst\b/i);
  let taxable = findAmount(lines, /(taxable\s*(value|amount)?|sub\s*-?\s*total|amount\s*before\s*tax|total\s*fees?|professional\s*fees?)/i);
  let total = findAmount(lines, /(grand\s*total|invoice\s*total|total\s*amount|net\s*(amount|payable)|amount\s*payable|total\s*invoice\s*value)/i)
    ?? findAmount(lines, /^total\b/i, { exclude: /(tax|gst|fees?)\b/i });

  const tax = (cgst || 0) + (sgst || 0) + (igst || 0);
  if (total === null && taxable !== null) total = taxable + tax;
  if (taxable === null && total !== null) taxable = Math.max(0, total - tax);

  return makeDraft({
    number, date, clientName, clientGstin,
    taxable: taxable ?? 0, cgst: cgst ?? 0, sgst: sgst ?? 0, igst: igst ?? 0, total: total ?? 0,
    found: { number: !!number, date: !!date, clientName: !!clientName, clientGstin: !!clientGstin, total: total !== null },
  });
}

/** Common shape for a row on the review screen; adds warnings. */
export function makeDraft(d) {
  const draft = {
    key: Math.random().toString(36).slice(2),
    number: '', date: '', clientName: '', clientGstin: '', projectName: '', notes: '',
    taxable: 0, cgst: 0, sgst: 0, igst: 0, total: 0, received: 0,
    include: true,
    ...d,
  };
  draft.clientGstin = normaliseGstin(draft.clientGstin);
  if (!draft.billType) draft.billType = (draft.cgst || draft.sgst || draft.igst) ? 'tax' : 'nongst';
  draft.warnings = draftWarnings(draft);
  return draft;
}

export function draftWarnings(d) {
  const w = [];
  if (!d.number) w.push('Invoice number missing');
  if (!d.date) w.push('Date missing');
  if (!d.clientName) w.push('Client name missing');
  if (!d.total) w.push('Total missing');
  const sum = (d.taxable || 0) + (d.cgst || 0) + (d.sgst || 0) + (d.igst || 0);
  if (d.total && Math.abs(sum - d.total) > 100) w.push('Amount + GST does not add up to the total');
  if (d.clientGstin && !checkGstin(d.clientGstin).ok) w.push('GSTIN looks wrong');
  if (d.billType === 'nongst' && (d.cgst || d.sgst || d.igst)) w.push('Has GST but marked non-GST');
  return w;
}

// ---------- spreadsheets ----------

const HEADERS = {
  number: /^(inv(oice)?|bill|voucher|vch)\.?\s*(no|number|#|num)\.?$|^(invoice|bill)$|^no\.?$/i,
  date: /^(invoice\s*|bill\s*|vch\s*)?date$/i,
  clientName: /^(client|party|customer|buyer|billed?\s*to)(\s*name)?$|^name$|^particulars$/i,
  clientGstin: /gstin|gst\s*(no|number|in)|^gst$/i,
  projectName: /^(project|site|work)(\s*name)?$/i,
  taxable: /taxable|^(fees?|basic|sub\s*total|value|amount\s*before\s*(gst|tax))$/i,
  cgst: /cgst|central\s*tax/i,
  sgst: /sgst|utgst|state\s*tax/i,
  igst: /igst|integrated\s*tax/i,
  total: /grand\s*total|invoice\s*(value|amount|total)|total\s*(amount|value)?$|net\s*amount|amount\s*\(?(with|incl)/i,
  received: /received|paid|collection/i,
  notes: /remarks?|notes?|narration|description/i,
  amount: /^amount$/i,
};

function detectColumns(row) {
  const map = {};
  row.forEach((cell, idx) => {
    const h = String(cell ?? '').trim();
    if (!h) return;
    for (const [field, re] of Object.entries(HEADERS)) {
      if (map[field] === undefined && re.test(h)) {
        // "Total" alone must not swallow "Taxable"/"CGST" etc.
        if (field === 'total' && (HEADERS.taxable.test(h) || /gst|tax/i.test(h))) continue;
        if (field === 'taxable' && /gst/i.test(h) && !/taxable/i.test(h)) continue;
        map[field] = idx;
        break;
      }
    }
  });
  return map;
}

/** rows: array of arrays (first rows may be titles). Returns { drafts, columns, headerRow }. */
export function draftsFromSheet(rows) {
  let headerRow = -1;
  let cols = {};
  for (let i = 0; i < Math.min(rows.length, 15); i++) {
    const c = detectColumns(rows[i]);
    if (Object.keys(c).length >= 2 && (c.date !== undefined || c.number !== undefined)) { headerRow = i; cols = c; break; }
  }
  if (headerRow < 0) return { drafts: [], columns: {}, headerRow };
  if (cols.taxable === undefined && cols.amount !== undefined) cols.taxable = cols.amount;
  const get = (r, f) => (cols[f] === undefined ? '' : r[cols[f]]);
  const money = (v) => (typeof v === 'number' ? toPaise(v) : toPaise(String(v ?? '')));
  const drafts = [];
  for (const r of rows.slice(headerRow + 1)) {
    if (!r || r.every((c) => String(c ?? '').trim() === '')) continue;
    const first = String(r.find((c) => String(c ?? '').trim() !== '') ?? '').trim().toLowerCase();
    if (/^(total|grand total)/.test(first)) continue;
    const cgst = money(get(r, 'cgst')), sgst = money(get(r, 'sgst')), igst = money(get(r, 'igst'));
    let taxable = money(get(r, 'taxable'));
    let total = money(get(r, 'total'));
    if (!total && taxable) total = taxable + cgst + sgst + igst;
    if (!taxable && total) taxable = total - cgst - sgst - igst;
    drafts.push(makeDraft({
      number: String(get(r, 'number') ?? '').trim(),
      date: parseDateLoose(get(r, 'date')),
      clientName: String(get(r, 'clientName') ?? '').trim(),
      clientGstin: String(get(r, 'clientGstin') ?? '').trim(),
      projectName: String(get(r, 'projectName') ?? '').trim(),
      notes: String(get(r, 'notes') ?? '').trim(),
      taxable, cgst, sgst, igst, total,
      received: money(get(r, 'received')),
    }));
  }
  return { drafts, columns: cols, headerRow };
}
