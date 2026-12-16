import { useMemo, useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search as SearchIcon, Users, FolderOpen, ReceiptText, FileText, IndianRupee, Archive } from 'lucide-react';
import { useStore } from '../lib/store.jsx';
import { buildIndex, search, snippet } from '../lib/search.js';
import { Page, Row, List, Empty, Badge } from '../components/ui.jsx';
import { Input } from '../components/ui/input.jsx';

const ICONS = { Client: Users, Project: FolderOpen, Invoice: ReceiptText, 'Payment request': FileText, Bill: ReceiptText, Payment: IndianRupee, Document: Archive };

export default function Search() {
  const { data } = useStore();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') || '');
  useEffect(() => setQ(params.get('q') || ''), [params]);
  const index = useMemo(() => buildIndex(data), [data]);
  const results = useMemo(() => search(index, q, { limit: 100 }), [index, q]);
  return (
    <Page title="Search">
      <label className="relative mb-5 block">
        <SearchIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input type="search" autoFocus value={q} onChange={(e) => { setQ(e.target.value); setParams({ q: e.target.value }, { replace: true }); }}
          placeholder="Name, bill number, amount, GSTIN, words in documents" aria-label="Search" className="h-11 pl-9" />
      </label>
      {q && results.length === 0 && <Empty icon={SearchIcon} title={`Nothing found for "${q}"`}>Try fewer words, or part of a name or number.</Empty>}
      {results.length > 0 && (
        <List>
          {results.map((r) => (
            <Row key={r.type + r.id} to={r.link} icon={ICONS[r.type]} title={r.title}
              sub={r.type === 'Document' ? `${r.subtitle ? r.subtitle + ' – ' : ''}${snippet(r.text, q, 110)}` : r.subtitle}
              right={<Badge variant="secondary">{r.type}</Badge>} />
          ))}
        </List>
      )}
      {!q && <p className="text-sm text-muted-foreground">Searches clients, projects, bills, payments and the text inside your documents.</p>}
    </Page>
  );
}
