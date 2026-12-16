import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { FilePlus2, IndianRupee, FileDown, Pencil, FolderPlus, Phone, Mail, MapPin, ReceiptText, FileText, FolderOpen, Hash, Paperclip } from 'lucide-react';
import { useStore } from '../lib/store.jsx';
import { byId, live, clientSummary, projectSummary, invoiceStatus } from '../lib/model.js';
import { formatDate, todayIST, fyStartYear, fyRange } from '../lib/fy.js';
import { formatINR } from '../lib/money.js';
import { stateName } from '../lib/gst.js';
import { clientStatement } from '../lib/reports.js';
import { statementDoc } from '../lib/pdfDocs.js';
import { pdfBlob, downloadBlob } from '../lib/browserPdf.js';
import { Page, Btn, Row, List, Amount, Status, Stat, Empty, Text, Sheet, Section, Grid, toast } from '../components/ui.jsx';
import { ClientForm, ProjectForm } from './ClientForm.jsx';
import PaymentForm from './PaymentForm.jsx';
import { RecordForm } from './Records.jsx';

export function StatementButton({ client, big }) {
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
      <Btn kind="secondary" big={big} icon={FileDown} onClick={() => setOpen(true)}>Statement</Btn>
      {open && (
        <Sheet title="Statement of account" description={`All bills and payments for ${client.name}, with the balance.`} onClose={() => setOpen(false)}
          footer={<><Btn kind="ghost" onClick={() => setOpen(false)}>Cancel</Btn><Btn kind="primary" icon={FileDown} onClick={make}>Download PDF</Btn></>}>
          <Grid>
            <Text label="From" type="date" value={from} onChange={setFrom} hint="Leave empty for the full history" />
            <Text label="To" type="date" value={to} onChange={setTo} />
          </Grid>
          <Btn kind="secondary" size="sm" onClick={() => { setFrom(fy.from); setTo(fy.to); }}>This financial year</Btn>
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
  const contact = [
    c.gstin && [Hash, `GSTIN ${c.gstin}`],
    c.phone && [Phone, c.phone, `tel:${c.phone}`],
    c.email && [Mail, c.email, `mailto:${c.email}`],
    (c.address || c.stateCode) && [MapPin, [c.address, stateName(c.stateCode)].filter(Boolean).join(', ')],
  ].filter(Boolean);

  return (
    <Page title={c.name} back="/clients" description={c.contactPerson ? `Contact: ${c.contactPerson}` : undefined}
      actions={<Btn kind="secondary" icon={Pencil} onClick={() => setSheet({ k: 'client' })}>Edit</Btn>}>
      {contact.length > 0 && (
        <ul className="-mt-3 mb-6 flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">
          {contact.map(([Icon, text, href]) => (
            <li key={text} className="flex min-w-0 items-center gap-1.5"><Icon className="size-4 shrink-0" />{href ? <a href={href} className="truncate hover:text-foreground hover:underline">{text}</a> : <span className="truncate">{text}</span>}</li>
          ))}
        </ul>
      )}
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <Stat label="Billed" value={s.billed} />
        <Stat label="Received" value={s.received} note="Including TDS" />
        <Stat label={s.due >= 0 ? 'Still due' : 'Advance with you'} value={Math.abs(s.due)} />
      </div>
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <Btn kind="primary" icon={FilePlus2} to={`/bills/new?client=${id}`}>New bill</Btn>
        <Btn kind="secondary" icon={IndianRupee} onClick={() => setSheet({ k: 'pay' })}>Payment received</Btn>
        <StatementButton client={c} />
      </div>

      <Section title="Projects" action={<Btn kind="ghost" size="sm" icon={FolderPlus} onClick={() => setSheet({ k: 'project' })}>Add project</Btn>}>
        {projects.length === 0 ? <Empty icon={FolderOpen}>No projects yet. Add one to track its fee and what's still to bill.</Empty> : (
          <List>
            {projects.map((p) => {
              const ps = projectSummary(data, p);
              return (
                <Row key={p.id} to={`/projects/${p.id}`} icon={FolderOpen} title={p.name}
                  sub={ps.fee !== null ? `Fee ${formatINR(ps.fee, { decimals: false })}, ${ps.progressPct}% billed` : (p.status || '')}
                  right={ps.due > 0 ? <Amount value={ps.due} className="font-medium text-brand-ink" /> : <span className="text-sm text-muted-foreground">{p.status}</span>} rightSub={ps.due > 0 ? 'due' : ''} />
              );
            })}
          </List>
        )}
      </Section>

      <Section title="Bills">
        {bills.length === 0 ? <Empty icon={ReceiptText}>No bills yet.</Empty> : (
          <List>{bills.filter((i) => !i.convertedTo).map((i) => <Row key={i.id} to={`/invoices/${i.id}`} title={i.number}
            sub={[formatDate(i.date), byId(data.projects, i.projectId)?.name, i.billType === 'proforma' ? 'Payment request' : i.imported ? 'Old bill' : ''].filter(Boolean).join(' · ')}
            right={<Amount value={i.totals.total} />} rightSub={<Status status={invoiceStatus(data, i)} />} />)}</List>
        )}
      </Section>

      <Section title="Payments">
        {pays.length === 0 ? <Empty icon={IndianRupee}>No payments yet.</Empty> : (
          <List>
            {pays.map((p) => <Row key={p.id} onClick={() => setSheet({ k: 'pay', existing: p })} title={formatINR(p.amount)}
              sub={`${formatDate(p.date)}, ${p.mode}${byId(data.invoices, p.invoiceId) ? `, for ${byId(data.invoices, p.invoiceId).number}` : ', advance'}`}
              right={p.tds ? <span className="text-sm text-muted-foreground">+ {formatINR(p.tds)} TDS</span> : null} />)}
          </List>
        )}
      </Section>

      <Section title="Documents" action={<Btn kind="ghost" size="sm" icon={Paperclip} onClick={() => setSheet({ k: 'doc' })}>Add</Btn>}>
        {records.length === 0 ? <Empty icon={FileText}>Agreements, drawings, handover and completion papers for this client. All searchable.</Empty> : (
          <List>{records.map((r) => <Row key={r.id} to={`/records/${r.id}`} icon={FileText} title={r.title} sub={[r.projectName, r.kind, r.year].filter(Boolean).join(' · ')} />)}</List>
        )}
      </Section>
      {c.notes && <Section title="Notes"><p className="whitespace-pre-line text-sm">{c.notes}</p></Section>}

      {sheet?.k === 'client' && <ClientForm client={c} onClose={() => setSheet(null)} />}
      {sheet?.k === 'project' && <ProjectForm clientId={id} onClose={() => setSheet(null)} />}
      {sheet?.k === 'doc' && <RecordForm defaults={{ clientId: id }} onClose={() => setSheet(null)} />}
      {sheet?.k === 'pay' && <PaymentForm clientId={id} existing={sheet.existing} onClose={() => setSheet(null)} />}
    </Page>
  );
}
