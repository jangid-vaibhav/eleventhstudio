import { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { FilePlus2, IndianRupee, Pencil, ReceiptText, Archive, MapPin, CircleCheck } from 'lucide-react';
import { useStore } from '../lib/store.jsx';
import { byId, live, projectSummary, invoiceStatus } from '../lib/model.js';
import { formatDate } from '../lib/fy.js';
import { formatINR } from '../lib/money.js';
import { stateName } from '../lib/gst.js';
import { Page, Btn, Row, List, Amount, Status, Stat, Empty, Section, Badge, Card, CardContent, toast } from '../components/ui.jsx';
import { ProjectForm } from './ClientForm.jsx';
import PaymentForm from './PaymentForm.jsx';

export default function ProjectView() {
  const { id } = useParams();
  const { data, save } = useStore();
  const [sheet, setSheet] = useState(null);
  const p = byId(data.projects, id);
  if (!p) return <Page title="Project not found" back="/clients" />;
  const c = byId(data.clients, p.clientId);
  const s = projectSummary(data, p);
  const bills = live(data.invoices).filter((i) => i.projectId === id).sort((a, b) => (a.date < b.date ? 1 : -1));
  const pays = live(data.payments).filter((x) => x.projectId === id).sort((a, b) => (a.date < b.date ? 1 : -1));
  const records = live(data.records).filter((r) => r.projectId === id);

  return (
    <Page title={p.name} back={`/clients/${p.clientId}`}
      description={<span className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Link to={`/clients/${p.clientId}`} className="hover:underline">{c?.name}</Link>
        {(p.location || p.siteStateCode) && <span className="inline-flex items-center gap-1"><MapPin className="size-3.5" />{[p.location, stateName(p.siteStateCode)].filter(Boolean).join(', ')}</span>}
        <Badge variant={p.status === 'Completed' ? 'paid' : 'secondary'}>{p.status || 'Ongoing'}</Badge>
      </span>}
      actions={<Btn kind="secondary" icon={Pencil} onClick={() => setSheet({ k: 'edit' })}>Edit</Btn>}>
      {s.fee !== null && (
        <Card className="mb-4 gap-0 py-5"><CardContent>
          <div className="flex items-baseline justify-between gap-4"><span className="text-sm text-muted-foreground">Total fee before GST</span><span className="num font-semibold">{formatINR(s.fee)}</span></div>
          <div className="my-3 h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={s.progressPct} aria-valuemin={0} aria-valuemax={100} aria-label="Share of fee billed">
            <div className="h-full rounded-full bg-brand" style={{ width: `${s.progressPct}%` }} />
          </div>
          <div className="flex justify-between text-sm text-muted-foreground"><span>{s.progressPct}% billed</span><span className="num">{formatINR(s.notYetBilled)} still to bill</span></div>
        </CardContent></Card>
      )}
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <Stat label="Billed, with GST" value={s.billed} />
        <Stat label="Received" value={s.received} note="Including TDS" />
        <Stat label={s.due >= 0 ? 'Still due' : 'Advance received'} value={Math.abs(s.due)} />
      </div>
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <Btn kind="primary" icon={FilePlus2} to={`/bills/new?client=${p.clientId}&project=${id}`}>New bill</Btn>
        <Btn kind="secondary" icon={IndianRupee} onClick={() => setSheet({ k: 'pay' })}>Payment received</Btn>
        {p.status !== 'Completed' && <Btn kind="ghost" icon={CircleCheck} onClick={async () => { await save('projects', { ...p, status: 'Completed', endDate: p.endDate || new Date().toISOString().slice(0, 10) }); toast('Marked as completed'); }}>Mark completed</Btn>}
      </div>
      <Section title="Bills">
        {bills.length === 0 ? <Empty icon={ReceiptText}>No bills for this project yet.</Empty> : (
          <List>{bills.map((i) => <Row key={i.id} to={`/invoices/${i.id}`} title={i.number} sub={formatDate(i.date)} right={<Amount value={i.totals.total} />} rightSub={<Status status={invoiceStatus(data, i)} />} />)}</List>
        )}
      </Section>
      <Section title="Payments">
        {pays.length === 0 ? <Empty icon={IndianRupee}>No payments yet.</Empty> : (
          <List>{pays.map((x) => <Row key={x.id} onClick={() => setSheet({ k: 'pay', existing: x })} title={formatINR(x.amount)} sub={`${formatDate(x.date)}, ${x.mode}`} right={x.tds ? <span className="text-sm text-muted-foreground">+ {formatINR(x.tds)} TDS</span> : null} />)}</List>
        )}
      </Section>
      {records.length > 0 && <Section title="Old records"><List>{records.map((r) => <Row key={r.id} to={`/records/${r.id}`} icon={Archive} title={r.title} sub={[r.kind, r.year].filter(Boolean).join(', ')} />)}</List></Section>}
      {p.notes && <Section title="Notes"><p className="whitespace-pre-line text-sm">{p.notes}</p></Section>}
      {sheet?.k === 'edit' && <ProjectForm project={p} onClose={() => setSheet(null)} />}
      {sheet?.k === 'pay' && <PaymentForm clientId={p.clientId} projectId={id} existing={sheet.existing} onClose={() => setSheet(null)} />}
    </Page>
  );
}
