import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { FilePlus2, FileUp, ReceiptText, Search } from 'lucide-react';
import { useStore } from '../lib/store.jsx';
import { live, byId, invoiceStatus } from '../lib/model.js';
import { fyStartYear, fyLabel, formatDate } from '../lib/fy.js';
import { Page, Btn, Row, List, Amount, Status, Tabs, Empty, Select } from '../components/ui.jsx';
import { Input } from '../components/ui/input.jsx';

const PAID = new Set(['paid']);
const NOT_PAID = new Set(['unpaid', 'part-paid', 'awaiting']);

/** Every bill in one place: new ones, payment requests and old imported ones. */
export default function Bills() {
  const { data } = useStore();
  const [params, setParams] = useSearchParams();
  const show = params.get('show') === 'unpaid' ? 'unpaid' : params.get('show') === 'paid' ? 'paid' : 'all';
  const [fy, setFy] = useState('');
  const [q, setQ] = useState('');
  const years = useMemo(() => [...new Set(live(data.invoices).map((i) => fyStartYear(i.date)))].sort((a, b) => b - a), [data.invoices]);

  const list = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return live(data.invoices)
      .filter((i) => !fy || fyStartYear(i.date) === Number(fy))
      .filter((i) => {
        const st = invoiceStatus(data, i);
        if (show === 'paid') return PAID.has(st);
        if (show === 'unpaid') return NOT_PAID.has(st);
        return st !== 'converted'; // a paid payment request lives on as its invoice
      })
      .filter((i) => {
        if (!words.length) return true;
        const hay = `${i.number} ${byId(data.clients, i.clientId)?.name || i.clientName || ''} ${byId(data.projects, i.projectId)?.name || ''} ${(i.totals.total / 100)}`.toLowerCase();
        return words.every((w) => hay.includes(w));
      })
      .sort((a, b) => (a.date === b.date ? (a.number < b.number ? 1 : -1) : a.date < b.date ? 1 : -1));
  }, [data, show, fy, q]);

  return (
    <Page title="Bills" actions={<>
      <Btn kind="secondary" icon={FileUp} to="/import"><span className="sm:hidden">Import</span><span className="hidden sm:inline">Import old bills</span></Btn>
      <Btn kind="primary" icon={FilePlus2} to="/bills/new">New bill</Btn>
    </>}>
      <Tabs value={show} onChange={(v) => setParams(v === 'all' ? {} : { show: v })}
        options={[['all', 'All'], ['paid', 'Paid'], ['unpaid', 'Not paid']]} />
      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        <label className="relative block min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find by client, project, number or amount" className="pl-9" aria-label="Find a bill" />
        </label>
        {years.length > 1 && <Select value={fy} onChange={setFy} placeholder="All years" options={years.map((y) => [String(y), `FY ${fyLabel(y)}`])} aria-label="Financial year" className="mb-0 sm:w-44" />}
      </div>
      {list.length === 0 ? (
        <Empty icon={ReceiptText} title={q ? 'No bills match' : show === 'unpaid' ? 'Nothing waiting for payment' : show === 'paid' ? 'No paid bills yet' : 'No bills yet'}>
          {q ? 'Try a client name, a bill number or an amount.' : show === 'all' ? 'Tap New bill to make one, or bring in your old bills with Import old bills.' : ''}
        </Empty>
      ) : (
        <List>
          {list.map((i) => {
            const project = byId(data.projects, i.projectId)?.name;
            const tag = i.billType === 'proforma' ? 'Payment request' : i.imported ? 'Old bill' : '';
            return (
              <Row key={i.id} to={`/invoices/${i.id}`} title={byId(data.clients, i.clientId)?.name || i.clientName || '—'}
                sub={[i.number, formatDate(i.date), project, tag].filter(Boolean).join(' · ')}
                right={<Amount value={i.totals.total} className="font-medium" />} rightSub={<Status status={invoiceStatus(data, i)} />} />
            );
          })}
        </List>
      )}
      {list.length > 0 && <p className="mt-3 text-sm text-muted-foreground">{list.length} bill{list.length === 1 ? '' : 's'}</p>}
    </Page>
  );
}
