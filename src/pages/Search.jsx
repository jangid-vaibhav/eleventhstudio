import { useMemo, useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useStore } from '../lib/store.jsx';
import { buildIndex, search, snippet } from '../lib/search.js';
import { Page, Row, Empty } from '../components/ui.jsx';

export default function Search() {
  const { data } = useStore();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') || '');
  useEffect(() => setQ(params.get('q') || ''), [params]);
  const index = useMemo(() => buildIndex(data), [data]);
  const results = useMemo(() => search(index, q, { limit: 100 }), [index, q]);
  return (
    <Page title="Search">
      <input type="search" autoFocus value={q} onChange={(e) => { setQ(e.target.value); setParams({ q: e.target.value }, { replace: true }); }}
        placeholder="Name, invoice number, amount, GSTIN, words in old records…" aria-label="Search" style={{ marginBottom: '1rem' }} />
      {q && results.length === 0 && <Empty>Nothing found for “{q}”.</Empty>}
      {results.length > 0 && (
        <div className="list">
          {results.map((r) => (
            <Row key={r.type + r.id} to={r.link} title={r.title}
              sub={r.type === 'Old record' ? <span className="result-snip">{r.subtitle}<br />{snippet(r.text, q)}</span> : r.subtitle}
              right={<span className="pill">{r.type}</span>} />
          ))}
        </div>
      )}
      {!q && <p className="muted">Searches clients, projects, bills, payments and everything inside your old records.</p>}
    </Page>
  );
}
