import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useStore } from '../lib/store.jsx';
import { live, byId, invoiceStatus, invoiceBalance, BILL_TYPES } from '../lib/model.js';
import { fyStartYear, fyLabel, formatDate, todayIST } from '../lib/fy.js';
import { Page, Btn, Row, Amount, Status, Tabs, Empty, Select } from '../components/ui.jsx';

export default function Bills() {
  const { data } = useStore();
  const [params, setParams] = useSearchParams();
  const show = params.get('show') || 'all';
  const [fy, setFy] = useState('');
  const years = useMemo(() => [...new Set(live(data.invoices).map((i) => fyStartYear(i.date)))].sort((a, b) => b - a), [data.invoices]);

  const list = useMemo(() => live(data.invoices)
    .filter((i) => !fy || fyStartYear(i.date) === Number(fy))
    .filter((i) => {
      const st = invoiceStatus(data, i);
      if (show === 'unpaid') return st === 'unpaid' || st === 'part-paid';
      if (show === 'proforma') return i.billType === 'proforma';
      if (show === 'tax') return i.billType === 'tax';
      if (show === 'nongst') return i.billType === 'nongst';
      return true;
    })
    .sort((a, b) => (a.date === b.date ? (a.number < b.number ? 1 : -1) : a.date < b.date ? 1 : -1)), [data, show, fy]);

  return (
    <Page title="Bills" actions={<Btn kind="primary" to="/bills/new">+ New bill</Btn>}>
      <Tabs value={show} onChange={(v) => setParams(v === 'all' ? {} : { show: v })} options={[['all', 'All'], ['unpaid', 'Not paid'], ['proforma', 'Proforma'], ['tax', 'Tax invoices'], ['nongst', 'Non-GST']]} />
      {years.length > 1 && <Select label="Financial year" value={fy} onChange={setFy} placeholder="All years" options={years.map((y) => [String(y), fyLabel(y)])} className="fy-pick" />}
      {list.length === 0 ? (
        <Empty action={<Btn kind="primary" to="/bills/new">Make your first bill</Btn>}>No bills here yet.</Empty>
      ) : (
        <div className="list">
          {list.map((i) => {
            const st = invoiceStatus(data, i);
            const bal = invoiceBalance(data, i);
            return (
              <Row key={i.id} to={`/invoices/${i.id}`} title={byId(data.clients, i.clientId)?.name || i.clientName || '—'}
                sub={`${i.number} · ${formatDate(i.date)}${i.billType !== 'tax' ? ' · ' + BILL_TYPES[i.billType] : ''}`}
                right={<Amount value={i.totals.total} />} rightSub={<Status status={st} />} />
            );
          })}
        </div>
      )}
      <p className="small muted" style={{ marginTop: '1rem' }}>{list.length} bill{list.length === 1 ? '' : 's'} · Current year {fyLabel(fyStartYear(todayIST()))}</p>
    </Page>
  );
}
