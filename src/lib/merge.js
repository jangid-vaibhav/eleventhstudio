import { COLLECTIONS, normaliseData } from './model.js';

const ts = (r) => r?.updatedAt || r?.createdAt || '';

/**
 * Merge two copies of the data (e.g. this device's offline changes and the copy on Google Drive).
 * Every record has an id and updatedAt; for each id the newer copy wins.
 * Deleted records are kept as "tombstones" ({deleted: true}) so a deletion also syncs.
 */
export function mergeData(a, b) {
  const A = normaliseData(a);
  const B = normaliseData(b);
  const out = normaliseData({});
  out.business = ts(B.business) > ts(A.business) ? B.business : A.business;
  for (const c of COLLECTIONS) {
    const map = new Map();
    for (const r of A[c]) map.set(r.id, r);
    for (const r of B[c]) {
      const cur = map.get(r.id);
      if (!cur || ts(r) > ts(cur)) map.set(r.id, r);
    }
    out[c] = [...map.values()];
  }
  return out;
}

/** Quick fingerprint to tell whether two copies differ. */
export function fingerprint(d) {
  const n = normaliseData(d);
  const parts = [ts(n.business)];
  for (const c of COLLECTIONS) {
    parts.push(c, n[c].length, n[c].reduce((m, r) => (ts(r) > m ? ts(r) : m), ''));
  }
  return parts.join('|');
}
