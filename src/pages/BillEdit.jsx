import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Plus, X, FileText, ReceiptText } from 'lucide-react';
import { useStore } from '../lib/store.jsx';
import { live, byId, withTotals, suggestNumber, defaultBillTypeFor, defaultPlaceOfSupply, isDuplicateNumber } from '../lib/model.js';
import { STATES, stateName } from '../lib/gst.js';
import { todayIST } from '../lib/fy.js';
import { formatINR, amountInWords } from '../lib/money.js';
import { Page, Btn, Text, Select, Money, Area, Tabs, Notice, Grid, Totals, Field, Card, CardContent, toast } from '../components/ui.jsx';
import { Input } from '../components/ui/input.jsx';
import { ClientForm, ProjectForm } from './ClientForm.jsx';

const blankItem = (b) => ({ description: 'Professional fees', sac: b.defaultSac || '998391', qty: 1, rate: 0 });

const TYPE_HELP = {
  proforma: 'Ask for payment first. GST is shown, but you pay it only once the client pays: then tap "Payment received" and it becomes a GST invoice.',
  tax: 'A GST invoice. GST is added to your fee.',
  nongst: 'No GST is added, because this date is before your GST registration.',
};

export default function BillEdit() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const { data, save, queuePdf, sync } = useStore();
  const b = data.business;
  const existing = id ? byId(data.invoices, id) : null;
  const copyFrom = !id && params.get('copy') ? byId(data.invoices, params.get('copy')) : null;

  const [f, setF] = useState(() => {
    if (existing) return { ...existing, items: existing.items.map((x) => ({ ...x })) };
    const date = todayIST();
    if (copyFrom) {
      return {
        billType: copyFrom.billType === 'nongst' ? defaultBillTypeFor(date, b) : copyFrom.billType,
        date, clientId: copyFrom.clientId, projectId: copyFrom.projectId, number: '', numberTouched: false,
        placeOfSupply: copyFrom.placeOfSupply, gstRate: copyFrom.gstRate || Number(b.defaultGstRate ?? 18),
        items: copyFrom.items.map(({ description, sac, qty, rate }) => ({ description, sac, qty, rate })), notes: copyFrom.notes || '', reference: '',
      };
    }
    const clientId = params.get('client') || '';
    const projectId = params.get('project') || '';
    return {
      billType: params.get('type') === 'proforma' && b.gstin ? 'proforma' : defaultBillTypeFor(date, b), date, clientId, projectId, number: '', numberTouched: false,
      placeOfSupply: defaultPlaceOfSupply(data, clientId, projectId) || b.stateCode,
      gstRate: Number(b.defaultGstRate ?? 18), items: [blankItem(b)], notes: '', reference: '',
    };
  });
  const [adding, setAdding] = useState(null);
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));

  useEffect(() => {
    if (existing || f.numberTouched) return;
    setF((x) => ({ ...x, number: suggestNumber(data, x.billType, x.date) }));
  }, [f.billType, f.date, existing, f.numberTouched, data]);

  const clients = live(data.clients).sort((a, c) => a.name.localeCompare(c.name));
  const projects = live(data.projects).filter((p) => p.clientId === f.clientId);
  const calc = useMemo(() => withTotals({ ...f, gstRate: f.billType === 'nongst' ? 0 : f.gstRate }, b), [f, b]);
  const t = calc.totals;
  const isRequest = f.billType === 'proforma';
  // An invoice is a GST invoice or a plain one by itself: it depends on the date and your GST registration
  const autoType = (date) => defaultBillTypeFor(date, b);
  const setDate = (date) => setF((x) => ({ ...x, date, billType: x.billType === 'proforma' || x.imported ? x.billType : autoType(date) }));

  // `rec` is passed for a client/project just created here, which `data` may not include yet
  const withRec = (key, rec) => (rec ? { ...data, [key]: [...data[key].filter((r) => r.id !== rec.id), rec] } : data);
  const pickClient = (cid, rec) => setF((x) => ({ ...x, clientId: cid, projectId: '', placeOfSupply: defaultPlaceOfSupply(withRec('clients', rec), cid, '') || b.stateCode }));
  const pickProject = (pid, rec) => setF((x) => ({ ...x, projectId: pid, placeOfSupply: defaultPlaceOfSupply(withRec('projects', rec), x.clientId, pid) || x.placeOfSupply }));
  const setItem = (idx, k, v) => setF((x) => ({ ...x, items: x.items.map((it, j) => (j === idx ? { ...it, [k]: v } : it)) }));

  async function submit() {
    if (!f.clientId) return toast('Choose the client', true);
    if (!f.number.trim()) return toast('Enter a bill number', true);
    if (isDuplicateNumber(data, f.number, existing?.id)) return toast(`Number ${f.number} is already used. Pick another.`, true);
    if (!t.taxable) return toast('Enter the fee amount', true);
    if (f.billType !== 'nongst' && !f.placeOfSupply) return toast('Choose the place of supply', true);
    if (f.billType === 'tax' && !b.gstin) return toast('Add your GSTIN in Settings before making tax invoices', true);
    const { numberTouched, ...rest } = calc;
    const rec = await save('invoices', { ...rest, number: f.number.trim(), clientName: byId(data.clients, f.clientId)?.name });
    if (sync.signedIn) queuePdf(rec.id);
    toast(existing ? 'Bill updated' : 'Bill saved');
    nav(`/invoices/${rec.id}`, { replace: true });
  }

  const taxRows = [[f.billType === 'nongst' ? 'Amount' : 'Taxable value', formatINR(t.taxable)]];
  if (calc.taxType === 'intra') taxRows.push([`CGST ${f.gstRate / 2}%`, formatINR(t.cgst)], [`SGST ${f.gstRate / 2}%`, formatINR(t.sgst)]);
  if (calc.taxType === 'inter') taxRows.push([`IGST ${f.gstRate}%`, formatINR(t.igst)]);
  if (t.roundOff) taxRows.push(['Round off', formatINR(t.roundOff)]);

  return (
    <Page title={existing ? `Edit ${existing.number}` : copyFrom ? `Copy of ${copyFrom.number}` : 'New bill'} back={existing ? `/invoices/${existing.id}` : '/bills'} wide>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <div className="min-w-0">
          {!existing && b.gstin && (
            <Tabs value={isRequest ? 'request' : 'invoice'} onChange={(v) => setF((x) => ({ ...x, billType: v === 'request' ? 'proforma' : autoType(x.date) }))} className="mb-2"
              options={[['invoice', 'Invoice', ReceiptText], ['request', 'Payment request', FileText]]} />
          )}
          <p className="mb-5 text-sm text-muted-foreground">{TYPE_HELP[f.billType]}</p>

          <Card className="mb-6 py-5"><CardContent>
            <Grid>
              <Select label="Client" value={f.clientId} onChange={(v) => (v === '__new' ? setAdding('client') : pickClient(v))} placeholder="Choose a client"
                options={[...clients.map((c) => [c.id, c.name]), ['__new', '+ Add a new client']]} />
              <Select label="Project" value={f.projectId} onChange={(v) => (v === '__new' ? setAdding('project') : pickProject(v))} placeholder={f.clientId ? 'No project' : 'Choose the client first'}
                options={f.clientId ? [...projects.map((p) => [p.id, p.name]), ['__new', '+ Add a new project']] : []} disabled={!f.clientId} />
              <Text label="Date" type="date" value={f.date} onChange={setDate} />
              <Text label="Number" value={f.number} onChange={(v) => setF((x) => ({ ...x, number: v, numberTouched: true }))} hint={f.numberTouched ? '' : 'Next number in the series'} />
              {f.billType !== 'nongst' && <>
                <Select label="Place of supply" value={f.placeOfSupply} onChange={set('placeOfSupply')} placeholder="Choose the state" options={STATES.map(([c, n]) => [c, `${n} (${c})`])}
                  hint={!f.placeOfSupply || !b.stateCode ? '' : calc.taxType === 'intra' ? 'Same state as you, so CGST + SGST' : 'Other state, so IGST'} />
                <Select label="GST rate" value={String(f.gstRate)} onChange={(v) => set('gstRate')(Number(v))} options={[['18', '18%'], ['12', '12%'], ['5', '5%'], ['0', '0%']]} />
              </>}
            </Grid>
          </CardContent></Card>

          <h2 className="mb-3 text-base font-semibold">What is this bill for?</h2>
          <div className="space-y-3">
            {f.items.map((it, idx) => (
              <Card key={idx} className="relative gap-0 py-4"><CardContent>
                {f.items.length > 1 && (
                  <button type="button" aria-label={`Remove line ${idx + 1}`} onClick={() => setF((x) => ({ ...x, items: x.items.filter((_, j) => j !== idx) }))}
                    className="absolute right-2 top-2 flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"><X className="size-4" /></button>
                )}
                <Text label="Description" value={it.description} onChange={(v) => setItem(idx, 'description', v)} placeholder="e.g. Design fees, stage 2 (working drawings)" className={f.items.length > 1 ? 'pr-8' : ''} />
                <div className="grid grid-cols-2 gap-x-3 sm:grid-cols-[100px_80px_minmax(0,1fr)_minmax(0,1fr)] [&>*]:min-w-0">
                  <Text label="SAC" value={it.sac} onChange={(v) => setItem(idx, 'sac', v)} inputMode="numeric" />
                  <Text label="Qty" value={it.qty} onChange={(v) => setItem(idx, 'qty', v.replace(/[^\d.]/g, ''))} inputMode="decimal" />
                  <Money label="Rate" value={it.rate} onChange={(v) => setItem(idx, 'rate', v)} />
                  <Field label="Amount"><Input readOnly tabIndex={-1} value={formatINR(calc.items[idx]?.amount || 0)} className="num border-transparent bg-muted text-right shadow-none" /></Field>
                </div>
              </CardContent></Card>
            ))}
          </div>
          <Btn kind="ghost" icon={Plus} className="mt-2" onClick={() => setF((x) => ({ ...x, items: [...x.items, { ...blankItem(b), description: '' }] }))}>Add another line</Btn>

          <div className="mt-6">
            <Area label="Note on the bill" rows={2} value={f.notes} onChange={set('notes')} placeholder="Optional. e.g. 2nd instalment as per agreement dated 4 March" />
            <Text label="Client's PO or reference" value={f.reference} onChange={set('reference')} placeholder="Optional" />
          </div>
        </div>

        {/* Summary: beside the form on wide screens (sticks to the top), after the form on phones */}
        <aside className="lg:sticky lg:top-20">
          <Card className="gap-4 py-5">
            <CardContent>
              <Totals rows={taxRows} total={formatINR(t.total)} words={amountInWords(t.total)} />
              {f.billType !== 'nongst' && f.placeOfSupply && <p className="mt-3 text-xs text-muted-foreground">Place of supply: {stateName(f.placeOfSupply)}</p>}
            </CardContent>
            <CardContent className="flex flex-col gap-2 border-t pt-4">
              <Btn kind="primary" big className="w-full" onClick={submit}>{existing ? 'Save changes' : 'Save bill'}</Btn>
              <Btn kind="ghost" className="w-full" onClick={() => nav(-1)}>Cancel</Btn>
            </CardContent>
          </Card>
        </aside>
      </div>

      {adding === 'client' && <ClientForm onClose={() => setAdding(null)} onSaved={(c) => pickClient(c.id, c)} />}
      {adding === 'project' && <ProjectForm clientId={f.clientId} onClose={() => setAdding(null)} onSaved={(p) => pickProject(p.id, p)} />}
    </Page>
  );
}
