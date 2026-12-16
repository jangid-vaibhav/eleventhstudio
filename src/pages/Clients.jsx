import { useMemo, useState } from 'react';
import { useStore } from '../lib/store.jsx';
import { live, clientSummary } from '../lib/model.js';
import { stateName } from '../lib/gst.js';
import { Page, Btn, Row, Amount, Empty } from '../components/ui.jsx';
import { ClientForm } from './ClientForm.jsx';

export default function Clients() {
  const { data } = useStore();
  const [adding, setAdding] = useState(false);
  const [q, setQ] = useState('');
  const list = useMemo(() => live(data.clients)
    .filter((c) => !q || (c.name + ' ' + (c.gstin || '') + ' ' + (c.phone || '')).toLowerCase().includes(q.toLowerCase()))
    .map((c) => ({ c, s: clientSummary(data, c.id) }))
    .sort((a, b) => a.c.name.localeCompare(b.c.name)), [data, q]);

  return (
    <Page title="Clients" actions={<Btn kind="primary" onClick={() => setAdding(true)}>+ New client</Btn>}>
      {live(data.clients).length > 6 && <input type="search" placeholder="Find a client" value={q} onChange={(e) => setQ(e.target.value)} style={{ marginBottom: '1rem' }} aria-label="Find a client" />}
      {list.length === 0 ? (
        <Empty action={<Btn kind="primary" onClick={() => setAdding(true)}>Add a client</Btn>}>No clients yet.</Empty>
      ) : (
        <div className="list">
          {list.map(({ c, s }) => (
            <Row key={c.id} to={`/clients/${c.id}`} title={c.name}
              sub={[c.gstin ? 'GST registered' : 'No GSTIN', stateName(c.stateCode)].filter(Boolean).join(' · ')}
              right={s.due > 0 ? <Amount value={s.due} className="due" /> : <span className="small muted">Nothing due</span>}
              rightSub={s.due > 0 ? 'due' : ''} />
          ))}
        </div>
      )}
      {adding && <ClientForm onClose={() => setAdding(false)} />}
    </Page>
  );
}
