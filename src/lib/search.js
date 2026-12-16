import { live, byId, STATUS_LABEL, invoiceStatus } from './model.js';
import { formatINR } from './money.js';
import { formatDate } from './fy.js';

const norm = (s) => String(s ?? '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');

/** Everything that can be searched, as simple text entries. */
export function buildIndex(data) {
  const items = [];
  for (const c of live(data.clients)) {
    items.push({ type: 'Client', id: c.id, title: c.name, subtitle: [c.contactPerson, c.phone, c.gstin].filter(Boolean).join(' · '),
      link: `/clients/${c.id}`, text: [c.name, c.address, c.gstin, c.contactPerson, c.phone, c.email, c.notes].join(' ') });
  }
  for (const p of live(data.projects)) {
    const c = byId(data.clients, p.clientId);
    items.push({ type: 'Project', id: p.id, title: p.name, subtitle: c?.name || '', date: p.startDate,
      link: `/projects/${p.id}`, text: [p.name, p.location, p.notes, c?.name, p.status].join(' ') });
  }
  for (const i of live(data.invoices)) {
    const c = byId(data.clients, i.clientId);
    const p = byId(data.projects, i.projectId);
    items.push({ type: i.billType === 'proforma' ? 'Payment request' : 'Bill', id: i.id, title: `${i.number} · ${formatINR(i.totals?.total || 0)}`,
      subtitle: `${c?.name || i.clientName || ''} · ${formatDate(i.date)} · ${STATUS_LABEL[invoiceStatus(data, i)]}`, date: i.date,
      link: `/invoices/${i.id}`,
      text: [i.number, c?.name, i.clientName, p?.name, i.notes, formatDate(i.date), i.date, ...(i.items || []).map((x) => x.description),
        (i.totals?.total || 0) / 100].join(' ') });
  }
  for (const pay of live(data.payments)) {
    const c = byId(data.clients, pay.clientId);
    items.push({ type: 'Payment', id: pay.id, title: `${formatINR(pay.amount)} from ${c?.name || '—'}`,
      subtitle: `${formatDate(pay.date)} · ${pay.mode}${pay.reference ? ' · ' + pay.reference : ''}`, date: pay.date,
      link: `/clients/${pay.clientId}`, text: [c?.name, pay.reference, pay.mode, pay.notes, pay.date, (pay.amount || 0) / 100].join(' ') });
  }
  for (const r of live(data.records)) {
    const c = byId(data.clients, r.clientId);
    items.push({ type: 'Document', id: r.id, title: r.title, subtitle: [r.kind, r.year, c?.name || r.clientName].filter(Boolean).join(' · '),
      date: r.date, link: `/records/${r.id}`,
      text: [r.title, r.kind, r.year, r.clientName, c?.name, r.projectName, (r.tags || []).join(' '), r.notes, r.text,
        ...(r.files || []).map((f) => f.name)].join(' ') });
  }
  return items.map((it) => ({ ...it, _t: norm(it.title), _all: norm(it.title + ' ' + it.subtitle + ' ' + it.text) }));
}

/** Every word typed must appear somewhere. Title matches rank first. */
export function search(index, query, { limit = 50, types } = {}) {
  const words = norm(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const out = [];
  for (const it of index) {
    if (types && !types.includes(it.type)) continue;
    if (!words.every((w) => it._all.includes(w))) continue;
    let score = 0;
    for (const w of words) {
      if (it._t.startsWith(w)) score += 5;
      else if (it._t.includes(w)) score += 3;
      else score += 1;
    }
    out.push({ ...it, score });
  }
  out.sort((a, b) => b.score - a.score || String(b.date || '').localeCompare(String(a.date || '')));
  return out.slice(0, limit);
}

/** A short piece of the text around the first match, to show under a search result. */
export function snippet(text, query, len = 140) {
  const t = String(text || '').replace(/\s+/g, ' ');
  const w = norm(query).split(/\s+/).filter(Boolean)[0];
  if (!w) return t.slice(0, len);
  const i = norm(t).indexOf(w);
  if (i < 0) return t.slice(0, len);
  const start = Math.max(0, i - 50);
  return (start ? '…' : '') + t.slice(start, start + len) + (start + len < t.length ? '…' : '');
}
