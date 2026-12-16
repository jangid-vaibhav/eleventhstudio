// Indian financial year: 1 April to 31 March.

/** 'YYYY-MM-DD' -> start year of its financial year (2025-10-05 -> 2025, 2026-02-01 -> 2025) */
export function fyStartYear(dateStr) {
  const [y, m] = String(dateStr).split('-').map(Number);
  return m >= 4 ? y : y - 1;
}

/** 2025 -> "2025-26" */
export function fyLabel(startYear) {
  return `${startYear}-${String((startYear + 1) % 100).padStart(2, '0')}`;
}

/** 2025 -> "25-26" (used inside invoice numbers) */
export function fyShort(startYear) {
  return `${String(startYear % 100).padStart(2, '0')}-${String((startYear + 1) % 100).padStart(2, '0')}`;
}

export function fyRange(startYear) {
  return { from: `${startYear}-04-01`, to: `${startYear + 1}-03-31` };
}

export function inFy(dateStr, startYear) {
  const { from, to } = fyRange(startYear);
  return dateStr >= from && dateStr <= to;
}

/** Today in India as 'YYYY-MM-DD' (works no matter what time zone the device is in). */
export function todayIST(now = new Date()) {
  const ist = new Date(now.getTime() + (5.5 * 60 + now.getTimezoneOffset()) * 60000);
  const y = ist.getFullYear();
  const m = String(ist.getMonth() + 1).padStart(2, '0');
  const d = String(ist.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const FY_MONTHS = ['04', '05', '06', '07', '08', '09', '10', '11', '12', '01', '02', '03'];

export function monthName(mm) {
  return MONTHS[Number(mm) - 1];
}

/** '2026-01-05' -> '05 Jan 2026' */
export function formatDate(dateStr) {
  if (!dateStr) return '';
  const [y, m, d] = String(dateStr).split('-');
  if (!y || !m || !d) return String(dateStr);
  return `${d} ${MONTHS[Number(m) - 1]} ${y}`;
}

/** '2026-01-05' -> '05-01-2026' (dd-mm-yyyy, used in CSV for the CA) */
export function formatDateDMY(dateStr) {
  const [y, m, d] = String(dateStr || '').split('-');
  return y && m && d ? `${d}-${m}-${y}` : '';
}

/** '2026-01-05' -> '05-Jan-2026' (format the GST offline tool accepts) */
export function formatDateGst(dateStr) {
  const [y, m, d] = String(dateStr || '').split('-');
  return y && m && d ? `${d}-${MONTHS[Number(m) - 1]}-${y}` : '';
}

/**
 * Next number in a series, e.g. "11S/25-26/007".
 * Looks at existing numbers that match PREFIX/FY/NNN for the same FY and takes max + 1,
 * so it resets every April and never re-uses a number.
 */
export function nextNumber(existingNumbers, prefix, startYear, pad = 3) {
  const fy = fyShort(startYear);
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`^${esc(prefix)}/${esc(fy)}/(\\d+)$`, 'i');
  let max = 0;
  for (const n of existingNumbers) {
    const m = re.exec(String(n || '').trim());
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `${prefix}/${fy}/${String(max + 1).padStart(pad, '0')}`;
}
