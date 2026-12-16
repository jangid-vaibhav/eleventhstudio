import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { UserPlus, Users, Search } from 'lucide-react';
import { useStore } from '../lib/store.jsx';
import { live, clientSummary } from '../lib/model.js';
import { stateName } from '../lib/gst.js';
import { Page, Btn, Row, List, Amount, Empty } from '../components/ui.jsx';
import { Input } from '../components/ui/input.jsx';
import { ClientForm } from './ClientForm.jsx';

const initials = (n) => n.split(/\s+/).filter((w) => /^[A-Za-z0-9]/.test(w) && !/^(mr|mrs|ms|dr|m\/s)\.?$/i.test(w)).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

export default function Clients() {
  const { data } = useStore();
  const [adding, setAdding] = useState(false);
  const [q, setQ] = useState('');
  const all = live(data.clients);
  const list = useMemo(() => all
    .filter((c) => !q || `${c.name} ${c.gstin || ''} ${c.phone || ''} ${c.contactPerson || ''}`.toLowerCase().includes(q.toLowerCase()))
    .map((c) => ({ c, s: clientSummary(data, c.id) }))
    .sort((a, b) => a.c.name.localeCompare(b.c.name)), [data, q]); // eslint-disable-line react-hooks/exhaustive-deps

  const projectLine = (cid) => {
    const names = live(data.projects).filter((p) => p.clientId === cid).map((p) => p.name);
    return names.length ? `${names.length} project${names.length === 1 ? '' : 's'}: ${names.join(', ')}` : '';
  };

  return (
    <Page title="Clients" description={`${all.length} client${all.length === 1 ? '' : 's'}`} actions={<Btn kind="primary" icon={UserPlus} onClick={() => setAdding(true)}>New client</Btn>}>
      {all.length > 5 && (
        <label className="relative mb-4 block">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input type="search" placeholder="Find a client" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Find a client" className="pl-9" />
        </label>
      )}
      {list.length === 0 ? (
        <Empty icon={Users} title={q ? 'No client matches' : 'No clients yet'} >
          {q ? 'Try part of the name, GSTIN or phone number.' : 'Add the people and companies you work for. Each client keeps its projects, bills, payments and documents together.'}
        </Empty>
      ) : (
        <List>
          {list.map(({ c, s }) => (
            <Row key={c.id} to={`/clients/${c.id}`}
              icon={() => <span className="text-xs font-semibold text-muted-foreground">{initials(c.name) || '?'}</span>}
              title={c.name}
              sub={projectLine(c.id) || [c.gstin ? 'GST registered' : '', stateName(c.stateCode)].filter(Boolean).join(', ')}
              right={s.due > 0 ? <Amount value={s.due} className="font-medium text-brand-ink" /> : <span className="text-sm text-muted-foreground">Nothing due</span>}
              rightSub={s.due > 0 ? 'due' : ''} />
          ))}
        </List>
      )}
      <p className="mt-4 text-sm text-muted-foreground"><Link to="/records" className="underline-offset-4 hover:text-foreground hover:underline">All documents</Link></p>
      {adding && <ClientForm onClose={() => setAdding(false)} />}
    </Page>
  );
}
