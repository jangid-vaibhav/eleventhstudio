import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useStore } from '../lib/store.jsx';
import { live, byId, withTotals, suggestNumber, defaultBillTypeFor, defaultPlaceOfSupply, isDuplicateNumber, BILL_TYPES } from '../lib/model.js';
import { STATES, stateName } from '../lib/gst.js';
import { todayIST } from '../lib/fy.js';
import { formatINR, amountInWords } from '../lib/money.js';
import { Page, Btn, Text, Select, Money, Area, Tabs, toast } from '../components/ui.jsx';
import { ClientForm, ProjectForm } from './ClientForm.jsx';

const blankItem = (b) => ({ description: 'Professional fees', sac: b.defaultSac || '998391', qty: 1, rate: 0 });

export default function BillEdit() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const { data, save, queuePdf, sync } = useStore();
  const b = data.business;
  const existing = id ? byId(data.invoices, id) : null;

  const [f, setF] = useState(() => {
    if (existing) return { ...existing, items: existing.items.map((x) => ({ ...x })) };
    const date = todayIST();
    const billType = params.get('type') || 'proforma';
    const clientId = params.get('client') || '';
    const projectId = params.get('project') || '';
    return {
      billType, date, clientId, projectId,
      number: '', numberTouched: false,
      placeOfSupply: defaultPlaceOfSupply(data, clientId, projectId) || b.stateCode,
      gstRate: Number(b.defaultGstRate ?? 18),
      items: [blankItem(b)],
      notes: '', reference: '',
    };
  });
  const [adding, setAdding] = useState(null); // 'client' | 'project'
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));

  // keep the suggested number fresh until the user types their own
  useEffect(() => {
    if (existing || f.numberTouched) return;
    setF((x) => ({ ...x, number: suggestNumber(data, x.billType, x.date) }));
  }, [f.billType, f.date, existing, f.numberTouched, data]);

  const clients = live(data.clients).sort((a, c) => a.name.localeCompare(c.name));
  const projects = live(data.projects).filter((p) => p.clientId === f.clientId);
  const calc = useMemo(() => withTotals({ ...f, gstRate: f.billType === 'nongst' ? 0 : f.gstRate }, b), [f, b]);
  const t = calc.totals;
  const typeHint = f.billType !== 'proforma' && defaultBillTypeFor(f.date, b) !== f.billType
    ? (f.billType === 'tax' ? 'This date is before your GST registration – usually a non-GST bill.' : 'This date is after your GST registration – usually a tax invoice.')
    : '';

  function pickClient(cid) {
    setF((x) => ({ ...x, clientId: cid, projectId: '', placeOfSupply: defaultPlaceOfSupply(data, cid, '') || b.stateCode }));
  }
  function pickProject(pid) {
    setF((x) => ({ ...x, projectId: pid, placeOfSupply: defaultPlaceOfSupply(data, x.clientId, pid) || x.placeOfSupply }));
  }
  const setItem = (idx, k, v) => setF((x) => ({ ...x, items: x.items.map((it, j) => (j === idx ? { ...it, [k]: v } : it)) }));

  async function submit() {
    if (!f.clientId) return toast('Choose the client', true);
    if (!f.number.trim()) return toast('Enter a bill number', true);
    if (isDuplicateNumber(data, f.number, existing?.id)) return toast(`Number ${f.number} is already used`, true);
    if (!t.taxable) return toast('Enter the fee amount', true);
    if (f.billType === 'tax' && !b.gstin) return toast('Add your GSTIN in Settings before making tax invoices', true);
    const { numberTouched, ...rest } = calc;
    const rec = await save('invoices', { ...rest, number: f.number.trim(), clientName: byId(data.clients, f.clientId)?.name });
    if (sync.signedIn) queuePdf(rec.id); // keep a PDF copy in Google Drive
    toast(existing ? 'Bill updated' : 'Bill saved');
    nav(`/invoices/${rec.id}`, { replace: true });
  }

  return (
    <Page title={existing ? `Edit ${existing.number}` : 'New bill'} back={existing ? `/invoices/${existing.id}` : '/bills'}>
      <Tabs value={f.billType} onChange={(v) => setF((x) => ({ ...x, billType: v }))}
        options={[['proforma', 'Proforma'], ['tax', 'Tax invoice'], ['nongst', 'Non-GST bill']].filter(([v]) => !existing || existing.billType !== 'proforma' || v === 'proforma')} />
      <p className="small muted" style={{ marginTop: '-.5rem' }}>
        {f.billType === 'proforma' && 'A payment request with GST shown. When the client pays, tap “Payment received” and it becomes a tax invoice.'}
        {f.billType === 'tax' && 'A GST tax invoice with your GSTIN.'}
        {f.billType === 'nongst' && 'For bills from before GST registration. No GST is added.'}
      </p>
      {typeHint && <div className="notice warn">{typeHint}</div>}

      <div className="card">
        <div className="grid2">
          <div>
            <Select label="Client" value={f.clientId} onChange={(v) => (v === '__new' ? setAdding('client') : pickClient(v))} placeholder="Choose…"
              options={[...clients.map((c) => [c.id, c.name]), ['__new', '+ Add new client']]} />
          </div>
          <Select label="Project" value={f.projectId} onChange={(v) => (v === '__new' ? setAdding('project') : pickProject(v))} placeholder={f.clientId ? '—' : 'Choose client first'}
            options={f.clientId ? [...projects.map((p) => [p.id, p.name]), ['__new', '+ Add new project']] : []} />
        </div>
        <div className="grid2">
          <Text label="Date" type="date" value={f.date} onChange={set('date')} />
          <Text label={`${BILL_TYPES[f.billType]} number`} value={f.number} onChange={(v) => setF((x) => ({ ...x, number: v, numberTouched: true }))} hint={f.numberTouched ? '' : 'Next number, filled in for you'} />
        </div>
        {f.billType !== 'nongst' && (
          <div className="grid2">
            <Select label="Place of supply" value={f.placeOfSupply} onChange={set('placeOfSupply')} options={STATES.map(([c, n]) => [c, `${n} (${c})`])}
              hint={calc.taxType === 'intra' ? 'Same state as you → CGST + SGST' : `Other state → IGST`} />
            <Select label="GST rate" value={String(f.gstRate)} onChange={(v) => set('gstRate')(Number(v))} options={[['18', '18%'], ['12', '12%'], ['5', '5%'], ['0', '0%']]} />
          </div>
        )}
      </div>

      <h3>What is this bill for?</h3>
      {f.items.map((it, idx) => (
        <div className="item" key={idx}>
          {f.items.length > 1 && <button type="button" className="icon-btn rm" aria-label="Remove line" onClick={() => setF((x) => ({ ...x, items: x.items.filter((_, j) => j !== idx) }))}>✕</button>}
          <Text label="Description" value={it.description} onChange={(v) => setItem(idx, 'description', v)} placeholder="e.g. Design fees – Stage 2 (working drawings)" />
          <div className="item-grid">
            <Text label="SAC" value={it.sac} onChange={(v) => setItem(idx, 'sac', v)} inputMode="numeric" />
            <Text label="Qty" value={it.qty} onChange={(v) => setItem(idx, 'qty', v.replace(/[^\d.]/g, ''))} inputMode="decimal" />
            <Money label="Rate" value={it.rate} onChange={(v) => setItem(idx, 'rate', v)} />
            <Field2 label="Amount" value={formatINR(calc.items[idx]?.amount || 0)} />
          </div>
        </div>
      ))}
      <Btn kind="ghost" onClick={() => setF((x) => ({ ...x, items: [...x.items, { ...blankItem(b), description: '' }] }))}>+ Add another line</Btn>

      <div className="card soft" style={{ marginTop: '1rem' }}>
        <dl className="kv">
          <dt>{f.billType === 'nongst' ? 'Amount' : 'Taxable value'}</dt><dd>{formatINR(t.taxable)}</dd>
          {calc.taxType === 'intra' && <><dt>CGST @ {f.gstRate / 2}%</dt><dd>{formatINR(t.cgst)}</dd><dt>SGST @ {f.gstRate / 2}%</dt><dd>{formatINR(t.sgst)}</dd></>}
          {calc.taxType === 'inter' && <><dt>IGST @ {f.gstRate}%</dt><dd>{formatINR(t.igst)}</dd></>}
          {t.roundOff !== 0 && <><dt>Round off</dt><dd>{formatINR(t.roundOff)}</dd></>}
          <dt className="total">Total</dt><dd className="total">{formatINR(t.total)}</dd>
        </dl>
        <p className="small muted" style={{ marginTop: '.5rem' }}>{amountInWords(t.total)}</p>
        {f.billType !== 'nongst' && f.placeOfSupply && <p className="small muted">Place of supply: {stateName(f.placeOfSupply)}</p>}
      </div>

      <Area label="Note on the bill (optional)" rows={2} value={f.notes} onChange={set('notes')} placeholder="e.g. 2nd instalment as per agreement dated…" />
      <Text label="Client's PO / reference (optional)" value={f.reference} onChange={set('reference')} />

      <div className="actions">
        <Btn kind="primary" className="btn-big" onClick={submit}>Save bill</Btn>
        <Btn kind="ghost" onClick={() => nav(-1)}>Cancel</Btn>
      </div>

      {adding === 'client' && <ClientForm onClose={() => setAdding(null)} onSaved={(c) => pickClient(c.id)} />}
      {adding === 'project' && <ProjectForm clientId={f.clientId} onClose={() => setAdding(null)} onSaved={(p) => pickProject(p.id)} />}
    </Page>
  );
}

function Field2({ label, value }) {
  return <div className="field"><span className="field-label">{label}</span><div style={{ minHeight: 48, display: 'flex', alignItems: 'center', justifyContent: 'flex-end', fontVariantNumeric: 'tabular-nums' }}>{value}</div></div>;
}
