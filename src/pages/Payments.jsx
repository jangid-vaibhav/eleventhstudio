import { useMemo, useState } from 'react';
import { IndianRupee, Plus } from 'lucide-react';
import { useStore } from '../lib/store.jsx';
import { live, byId } from '../lib/model.js';
import { fyStartYear, fyLabel, formatDate, todayIST } from '../lib/fy.js';
import { formatINR } from '../lib/money.js';
import { Page, Btn, Row, List, Empty, Select } from '../components/ui.jsx';
import PaymentForm from './PaymentForm.jsx';

export default function Payments() {
  const { data } = useStore();
  const [sheet, setSheet] = useState(null);
  const [fy, setFy] = useState(String(fyStartYear(todayIST())));
  const years = useMemo(() => [...new Set([fyStartYear(todayIST()), ...live(data.payments).map((p) => fyStartYear(p.date))])].sort((a, b) => b - a), [data.payments]);
  const list = live(data.payments).filter((p) => !fy || fyStartYear(p.date) === Number(fy)).sort((a, b) => (a.date < b.date ? 1 : -1));
  const total = list.reduce((s, p) => s + p.amount, 0);
  const tds = list.reduce((s, p) => s + (p.tds || 0), 0);
  return (
    <Page title="Payments" description={<><span className="num font-medium text-foreground">{formatINR(total)}</span> received{fy ? ` in FY ${fyLabel(Number(fy))}` : ''}{tds ? `, plus ${formatINR(tds)} TDS` : ''}</>}
      actions={<Btn kind="primary" icon={Plus} onClick={() => setSheet({})}>Payment received</Btn>}>
      <div className="max-w-xs"><Select value={fy} onChange={setFy} placeholder="All years" options={years.map((y) => [String(y), `FY ${fyLabel(y)}`])} aria-label="Financial year" /></div>
      {list.length === 0 ? <Empty icon={IndianRupee} title="No payments recorded" action={<Btn kind="primary" icon={Plus} onClick={() => setSheet({})}>Record a payment</Btn>}>When a client pays, record it here or from the bill.</Empty> : (
        <List>
          {list.map((p) => (
            <Row key={p.id} onClick={() => setSheet({ existing: p })} title={byId(data.clients, p.clientId)?.name || '—'}
              sub={`${formatDate(p.date)}, ${p.mode}${byId(data.invoices, p.invoiceId) ? `, for ${byId(data.invoices, p.invoiceId).number}` : ', advance'}`}
              right={<span className="num font-medium">{formatINR(p.amount)}</span>} rightSub={p.tds ? `+ ${formatINR(p.tds)} TDS` : ''} />
          ))}
        </List>
      )}
      {sheet && <PaymentForm {...sheet} onClose={() => setSheet(null)} />}
    </Page>
  );
}
