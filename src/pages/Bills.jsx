import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { FilePlus2, ReceiptText, Search } from 'lucide-react';
import { useStore } from '../lib/store.jsx';
import { live, byId, invoiceStatus, BILL_TYPES } from '../lib/model.js';
import { fyStartYear, fyLabel, formatDate } from '../lib/fy.js';
import { Page, Btn, Row, List, Amount, Status, Tabs, Empty, Select, Grid } from '../components/ui.jsx';
import { Input } from '../components/ui/input.jsx';

export default function Bills() {
  const { data } = useStore();
  const [params, setParams] = useSearchParams();
  const show = params.get('show') || 'all';
  const [fy, setFy] = useState('');
  const [q, setQ] = useState('');
  const years = useMemo(() => [...new Set(live(data.invoices).map((i) => fyStartYear(i.date)))].sort((a, b) => b - a), [data.invoices]);

  const list = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return live(data.invoices)
      .filter((i) => !fy || fyStartYear(i.date) === Number(fy))
      .filter((i) => {
        const st = invoiceStatus(data, i);
        if (show === 'unpaid') return st === 'unpaid' || st === 'part-paid' || st === 'awaiting';
        if (show === 'proforma') return i.billType === 'proforma';
        if (show === 'tax') return i.billType === 'tax';
        if (show === 'nongst') return i.billType === 'nongst';
        return true;
      })
      .filter((i) => {
        if (!words.length) return true;
        const hay = `${i.number} ${byId(data.clients, i.clientId)?.name || i.clientName || ''} ${byId(data.projects, i.projectId)?.name || ''} ${(i.totals.total / 100)}`.toLowerCase();
        return words.every((w) => hay.includes(w));
      })
      .sort((a, b) => (a.date === b.date ? (a.number < b.number ? 1 : -1) : a.date < b.date ? 1 : -1));
  }, [data, show, fy, q]);

  return (
    <Page title="Bills" actions={<Btn kind="primary" icon={FilePlus2} to="/bills/new">New bill</Btn>}>
      <Tabs value={show} onChange={(v) => setParams(v === 'all' ? {} : { show: v })}
        options={[['all', 'All'], ['unpaid', 'Not paid'], ['proforma', 'Proforma'], ['tax', 'Tax'], ['nongst', 'Non-GST']]} />
      <Grid className="mb-1">
        <label className="relative mb-4 block">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find by client, number or amount" className="pl-9" aria-label="Find a bill" />
        </label>
        {years.length > 1 && <Select value={fy} onChange={setFy} placeholder="All years" options={years.map((y) => [String(y), `FY ${fyLabel(y)}`])} aria-label="Financial year" />}
      </Grid>
      {list.length === 0 ? (
        <Empty icon={ReceiptText} title={q ? 'No bills match' : 'No bills here yet'} action={!q && <Btn kind="primary" icon={FilePlus2} to="/bills/new">Make a bill</Btn>}>
          {q ? 'Try a client name, an invoice number or an amount.' : 'Proformas, tax invoices and old imported bills all show here.'}
        </Empty>
      ) : (
        <List>
          {list.map((i) => (
            <Row key={i.id} to={`/invoices/${i.id}`} title={byId(data.clients, i.clientId)?.name || i.clientName || '—'}
              sub={<>{i.number} <span className="text-muted-foreground/60">|</span> {formatDate(i.date)}{i.billType !== 'tax' && <> <span className="text-muted-foreground/60">|</span> {BILL_TYPES[i.billType]}</>}</>}
              right={<Amount value={i.totals.total} className="font-medium" />} rightSub={<Status status={invoiceStatus(data, i)} />} />
          ))}
        </List>
      )}
      <p className="mt-3 text-sm text-muted-foreground">{list.length} bill{list.length === 1 ? '' : 's'}</p>
    </Page>
  );
}
