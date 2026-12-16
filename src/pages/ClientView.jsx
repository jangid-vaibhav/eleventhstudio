import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useStore } from '../lib/store.jsx';
import { byId, live, clientSummary, projectSummary, invoiceStatus } from '../lib/model.js';
import { formatDate, todayIST, fyStartYear, fyRange } from '../lib/fy.js';
import { formatINR } from '../lib/money.js';
import { stateName } from '../lib/gst.js';
import { clientStatement } from '../lib/reports.js';
import { statementDoc } from '../lib/pdfDocs.js';
import { pdfBlob, downloadBlob } from '../lib/browserPdf.js';
import { Page, Btn, Row, Amount, Status, Stat, Empty, Text, Sheet, toast } from '../components/ui.jsx';
import { ClientForm, ProjectForm } from './ClientForm.jsx';
import PaymentForm from './PaymentForm.jsx';

export function StatementButton({ client }) {
  const { data } = useStore();
  const [open, setOpen] = useState(false);
  const fy = fyRange(fyStartYear(todayIST()));
  const [from, setFrom] = useState('');
  const [to, setTo] = useState(todayIST());
  async function make() {
    try {
      const st = clientStatement(data, client.id, from || undefined, to || undefined);
      const blob = await pdfBlob(statementDoc(data, client, st, { from, to }));
      downloadBlob(blob, `Statement ${client.name} ${to}.pdf`);
      setOpen(false);
    } catch (e) { toast(e.message, true); }
  }
  return (
    <>
      <Btn onClick={() => setOpen(true)}>Statement PDF</Btn>
      {open && (
        <Sheet title={`Statement – ${client.name}`} onClose={() => setOpen(false)} footer={<Btn kind="primary" onClick={make}>Download PDF</Btn>}>
          <p className="small muted">Leave “From” empty for the full history.</p>
          <div className="grid2">
            <Text label="From" type="date" value={from} onChange={setFrom} />
            <Text label="To" type="date" value={to} onChange={setTo} />
          </div>
          <Btn kind="ghost" onClick={() => { setFrom(fy.from); setTo(fy.to); }}>This financial year</Btn>
        </Sheet>
      )}
    </>
  );
}

export default function ClientView() {
  const { id } = useParams();
  const { data } = useStore();
  const [sheet, setSheet] = useState(null);
  const c = byId(data.clients, id);
  if (!c) return <Page title="Client not found" back="/clients" />;
  const s = clientSummary(data, id);
  const projects = live(data.projects).filter((p) => p.clientId === id);
  const bills = live(data.invoices).filter((i) => i.clientId === id).sort((a, b) => (a.date < b.date ? 1 : -1));
  const pays = live(data.payments).filter((p) => p.clientId === id).sort((a, b) => (a.date < b.date ? 1 : -1));
  const records = live(data.records).filter((r) => r.clientId === id);

  return (
    <Page title={c.name} back="/clients" actions={<Btn onClick={() => setSheet({ k: 'client' })}>Edit</Btn>}>
      <p className="muted" style={{ marginTop: '-.75rem' }}>
        {[c.gstin && `GSTIN ${c.gstin}`, stateName(c.stateCode), c.contactPerson, c.phone, c.email].filter(Boolean).join(' · ') || 'No details yet'}
      </p>
      <div className="stats">
        <Stat label="Billed" value={s.billed} />
        <Stat label="Received" value={s.received} note="Including TDS" />
        <Stat label={s.due >= 0 ? 'Still due' : 'Advance with you'} value={Math.abs(s.due)} />
      </div>
      <div className="actions">
        <Btn kind="primary" to={`/bills/new?client=${id}`}>+ New bill</Btn>
        <Btn onClick={() => setSheet({ k: 'pay' })}>Payment received</Btn>
        <StatementButton client={c} />
      </div>

      <h3>Projects</h3>
      {projects.length === 0 ? <Empty action={<Btn onClick={() => setSheet({ k: 'project' })}>Add project</Btn>}>No projects yet.</Empty> : (
        <div className="list">
          {projects.map((p) => {
            const ps = projectSummary(data, p);
            return (
              <Row key={p.id} to={`/projects/${p.id}`} title={p.name}
                sub={ps.fee !== null ? `Fee ${formatINR(ps.fee, { decimals: false })} · ${ps.progressPct}% billed` : (p.status || '')}
                right={ps.due > 0 ? <Amount value={ps.due} className="due" /> : <span className="small muted">{p.status}</span>} rightSub={ps.due > 0 ? 'due' : ''} />
            );
          })}
        </div>
      )}
      {projects.length > 0 && <Btn kind="ghost" onClick={() => setSheet({ k: 'project' })}>+ Add project</Btn>}

      <h3>Bills</h3>
      {bills.length === 0 ? <Empty>No bills yet.</Empty> : (
        <div className="list">
          {bills.map((i) => <Row key={i.id} to={`/invoices/${i.id}`} title={i.number} sub={formatDate(i.date)} right={<Amount value={i.totals.total} />} rightSub={<Status status={invoiceStatus(data, i)} />} />)}
        </div>
      )}

      <h3>Payments</h3>
      {pays.length === 0 ? <Empty>No payments yet.</Empty> : (
        <div className="list">
          {pays.map((p) => <Row key={p.id} onClick={() => setSheet({ k: 'pay', existing: p })} title={formatINR(p.amount)}
            sub={`${formatDate(p.date)} · ${p.mode}${p.reference ? ' · ' + p.reference : ''}${byId(data.invoices, p.invoiceId) ? ' · for ' + byId(data.invoices, p.invoiceId).number : ''}`}
            right={p.tds ? <span className="small muted">+{formatINR(p.tds)} TDS</span> : null} />)}
        </div>
      )}

      {records.length > 0 && (
        <>
          <h3>Old records</h3>
          <div className="list">{records.map((r) => <Row key={r.id} to={`/records/${r.id}`} title={r.title} sub={[r.kind, r.year].filter(Boolean).join(' · ')} />)}</div>
        </>
      )}
      {c.address && <><h3>Address</h3><p style={{ whiteSpace: 'pre-line' }}>{c.address}</p></>}
      {c.notes && <><h3>Notes</h3><p style={{ whiteSpace: 'pre-line' }}>{c.notes}</p></>}

      {sheet?.k === 'client' && <ClientForm client={c} onClose={() => setSheet(null)} />}
      {sheet?.k === 'project' && <ProjectForm clientId={id} onClose={() => setSheet(null)} />}
      {sheet?.k === 'pay' && <PaymentForm clientId={id} existing={sheet.existing} onClose={() => setSheet(null)} />}
    </Page>
  );
}
