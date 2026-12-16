import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStore } from '../lib/store.jsx';
import { live, byId, realBills, invoiceBalance, PAYMENT_MODES, convertProforma, suggestNumber, defaultBillTypeFor, isDuplicateNumber } from '../lib/model.js';
import { todayIST, formatDate } from '../lib/fy.js';
import { formatINR } from '../lib/money.js';
import { Trash2 } from 'lucide-react';
import { Sheet, Btn, Select, Text, Money, Area, Notice, Grid, toast } from '../components/ui.jsx';

/**
 * Record a payment. With `proforma` set, it also turns that proforma into a tax invoice.
 */
export default function PaymentForm({ onClose, clientId: c0 = '', projectId: p0 = '', invoiceId: i0 = '', proforma = null, existing = null }) {
  const { data, save, apply, remove, queuePdf, sync } = useStore();
  const nav = useNavigate();
  const inv0 = byId(data.invoices, i0);
  const [f, setF] = useState(() => existing ? { ...existing } : {
    date: todayIST(),
    clientId: proforma?.clientId || inv0?.clientId || c0,
    projectId: proforma?.projectId || inv0?.projectId || p0,
    invoiceId: i0,
    amount: proforma ? proforma.totals.total : inv0 ? invoiceBalance(data, inv0) : 0,
    tds: 0,
    mode: 'Bank transfer',
    reference: '',
    notes: '',
  });
  const [number, setNumber] = useState('');
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));

  const clients = live(data.clients).sort((a, b) => a.name.localeCompare(b.name));
  const projects = live(data.projects).filter((p) => p.clientId === f.clientId);
  const openBills = useMemo(() => realBills(data).filter((i) => i.clientId === f.clientId && (invoiceBalance(data, i) > 0 || i.id === f.invoiceId)), [data, f.clientId, f.invoiceId]);
  const newType = proforma ? defaultBillTypeFor(f.date, data.business) : null;
  const suggested = proforma ? suggestNumber(data, newType, f.date) : '';

  async function submit() {
    if (!f.clientId) return toast('Choose the client', true);
    if (!f.amount && !f.tds) return toast('Enter the amount received', true);
    if (proforma) {
      const num = (number || suggested).trim();
      if (isDuplicateNumber(data, num)) return toast(`Invoice number ${num} is already used`, true);
      let made;
      await apply((d) => { const r = convertProforma(d, proforma.id, { ...f, number: num }); made = r.invoice; return r.data; });
      if (sync.signedIn) queuePdf(made.id);
      toast(`Payment saved. Tax invoice ${made.number} created.`);
      onClose();
      nav(`/invoices/${made.id}`);
      return;
    }
    const inv = byId(data.invoices, f.invoiceId);
    await save('payments', { ...f, projectId: f.projectId || inv?.projectId || '' });
    toast('Payment saved');
    onClose();
  }

  return (
    <Sheet
      title={proforma ? 'Payment received' : existing ? 'Edit payment' : 'Payment received'}
      onClose={onClose}
      footer={<>
        {existing && <Btn kind="danger" icon={Trash2} className="mr-auto" onClick={async () => { if (window.confirm('Delete this payment?')) { await remove('payments', existing.id); onClose(); } }}>Delete</Btn>}
        <Btn kind="ghost" onClick={onClose}>Cancel</Btn>
        <Btn kind="primary" onClick={submit}>{proforma ? 'Save & make tax invoice' : 'Save payment'}</Btn>
      </>}
    >
      {proforma && (
        <Notice>This makes a {newType === 'tax' ? 'tax invoice' : 'bill'} from proforma {proforma.number} for {formatINR(proforma.totals.total)}, dated on the day the money came in.</Notice>
      )}
      {!proforma && (
        <>
          <Select label="Client" value={f.clientId} onChange={(v) => setF((x) => ({ ...x, clientId: v, projectId: '', invoiceId: '' }))} placeholder="Choose…" options={clients.map((c) => [c.id, c.name])} />
          <Select label="Against bill" value={f.invoiceId} onChange={(v) => {
            const inv = byId(data.invoices, v);
            setF((x) => ({ ...x, invoiceId: v, projectId: inv?.projectId || x.projectId, amount: inv && !existing ? invoiceBalance(data, inv) : x.amount }));
          }} placeholder={f.clientId ? 'Advance (not for a bill yet)' : 'Choose the client first'} options={openBills.map((i) => [i.id, `${i.number} – ${formatINR(invoiceBalance(data, i), { decimals: false })} due`])} />
          {projects.length > 0 && <Select label="Project" value={f.projectId} onChange={set('projectId')} placeholder="—" options={projects.map((p) => [p.id, p.name])} />}
        </>
      )}
      <Grid>
        <Text label="Date received" type="date" value={f.date} onChange={set('date')} />
        <Money label="Amount received" value={f.amount} onChange={set('amount')} />
      </Grid>
      <Grid>
        <Select label="How" value={f.mode} onChange={set('mode')} options={PAYMENT_MODES} />
        <Text label="Reference" placeholder="UTR or cheque no." value={f.reference} onChange={set('reference')} />
      </Grid>
      <Money label="TDS deducted by client" hint="If the client kept back TDS, enter it here. It counts as paid." value={f.tds} onChange={set('tds')} />
      {proforma && <Text label="Tax invoice number" value={number || suggested} onChange={setNumber} hint="Filled in for you" />}
      <Area label="Note" rows={2} value={f.notes} onChange={set('notes')} />
    </Sheet>
  );
}
