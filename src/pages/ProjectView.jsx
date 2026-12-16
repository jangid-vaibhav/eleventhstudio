import { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useStore } from '../lib/store.jsx';
import { byId, live, projectSummary, invoiceStatus } from '../lib/model.js';
import { formatDate } from '../lib/fy.js';
import { formatINR } from '../lib/money.js';
import { stateName } from '../lib/gst.js';
import { Page, Btn, Row, Amount, Status, Stat, Empty } from '../components/ui.jsx';
import { ProjectForm } from './ClientForm.jsx';
import PaymentForm from './PaymentForm.jsx';

export default function ProjectView() {
  const { id } = useParams();
  const { data } = useStore();
  const [sheet, setSheet] = useState(null);
  const p = byId(data.projects, id);
  if (!p) return <Page title="Project not found" back="/clients" />;
  const c = byId(data.clients, p.clientId);
  const s = projectSummary(data, p);
  const bills = live(data.invoices).filter((i) => i.projectId === id).sort((a, b) => (a.date < b.date ? 1 : -1));
  const pays = live(data.payments).filter((x) => x.projectId === id).sort((a, b) => (a.date < b.date ? 1 : -1));
  const records = live(data.records).filter((r) => r.projectId === id);

  return (
    <Page title={p.name} back={`/clients/${p.clientId}`} actions={<Btn onClick={() => setSheet({ k: 'edit' })}>Edit</Btn>}>
      <p className="muted" style={{ marginTop: '-.75rem' }}>
        <Link to={`/clients/${p.clientId}`}>{c?.name}</Link>{p.location ? ` · ${p.location}` : ''}{p.siteStateCode ? ` · ${stateName(p.siteStateCode)}` : ''} · {p.status || 'Ongoing'}
      </p>
      {s.fee !== null && (
        <div className="card soft">
          <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Total fee (before GST)</span><strong>{formatINR(s.fee)}</strong></div>
          <div className="bar"><span style={{ width: `${s.progressPct}%` }} /></div>
          <div className="small muted">{s.progressPct}% billed · {formatINR(s.notYetBilled)} not billed yet</div>
        </div>
      )}
      <div className="stats">
        <Stat label="Billed (with GST)" value={s.billed} />
        <Stat label="Received" value={s.received} note="Including TDS" />
        <Stat label={s.due >= 0 ? 'Still due' : 'Advance received'} value={Math.abs(s.due)} />
      </div>
      <div className="actions">
        <Btn kind="primary" to={`/bills/new?client=${p.clientId}&project=${id}`}>+ New bill</Btn>
        <Btn onClick={() => setSheet({ k: 'pay' })}>Payment received</Btn>
      </div>
      <h3>Bills</h3>
      {bills.length === 0 ? <Empty>No bills for this project yet.</Empty> : (
        <div className="list">{bills.map((i) => <Row key={i.id} to={`/invoices/${i.id}`} title={i.number} sub={formatDate(i.date)} right={<Amount value={i.totals.total} />} rightSub={<Status status={invoiceStatus(data, i)} />} />)}</div>
      )}
      <h3>Payments</h3>
      {pays.length === 0 ? <Empty>No payments yet.</Empty> : (
        <div className="list">{pays.map((x) => <Row key={x.id} onClick={() => setSheet({ k: 'pay', existing: x })} title={formatINR(x.amount)} sub={`${formatDate(x.date)} · ${x.mode}`} right={x.tds ? <span className="small muted">+{formatINR(x.tds)} TDS</span> : null} />)}</div>
      )}
      {records.length > 0 && (<><h3>Old records</h3><div className="list">{records.map((r) => <Row key={r.id} to={`/records/${r.id}`} title={r.title} sub={[r.kind, r.year].filter(Boolean).join(' · ')} />)}</div></>)}
      {p.notes && <><h3>Notes</h3><p style={{ whiteSpace: 'pre-line' }}>{p.notes}</p></>}
      {sheet?.k === 'edit' && <ProjectForm project={p} onClose={() => setSheet(null)} />}
      {sheet?.k === 'pay' && <PaymentForm clientId={p.clientId} projectId={id} existing={sheet.existing} onClose={() => setSheet(null)} />}
    </Page>
  );
}
