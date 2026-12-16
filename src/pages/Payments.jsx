import { useMemo, useState } from 'react';
import { useStore } from '../lib/store.jsx';
import { live, byId } from '../lib/model.js';
import { fyStartYear, fyLabel, formatDate, todayIST } from '../lib/fy.js';
import { formatINR } from '../lib/money.js';
import { Page, Btn, Row, Empty, Select } from '../components/ui.jsx';
import PaymentForm from './PaymentForm.jsx';

export default function Payments() {
  const { data } = useStore();
  const [sheet, setSheet] = useState(null);
  const [fy, setFy] = useState(String(fyStartYear(todayIST())));
  const years = useMemo(() => [...new Set([fyStartYear(todayIST()), ...live(data.payments).map((p) => fyStartYear(p.date))])].sort((a, b) => b - a), [data.payments]);
  const list = live(data.payments).filter((p) => !fy || fyStartYear(p.date) === Number(fy)).sort((a, b) => (a.date < b.date ? 1 : -1));
  const total = list.reduce((s, p) => s + p.amount, 0);
  return (
    <Page title="Payments" actions={<Btn kind="primary" onClick={() => setSheet({})}>+ Payment received</Btn>}>
      <Select label="Financial year" value={fy} onChange={setFy} placeholder="All years" options={years.map((y) => [String(y), fyLabel(y)])} />
      <p><strong>{formatINR(total)}</strong> <span className="muted">received{fy ? ` in ${fyLabel(Number(fy))}` : ''}</span></p>
      {list.length === 0 ? <Empty>No payments recorded.</Empty> : (
        <div className="list">
          {list.map((p) => (
            <Row key={p.id} onClick={() => setSheet({ existing: p })} title={`${formatINR(p.amount)} · ${byId(data.clients, p.clientId)?.name || '—'}`}
              sub={`${formatDate(p.date)} · ${p.mode}${p.reference ? ' · ' + p.reference : ''}${byId(data.invoices, p.invoiceId) ? ' · ' + byId(data.invoices, p.invoiceId).number : ''}`}
              right={p.tds ? <span className="small muted">+{formatINR(p.tds)} TDS</span> : null} />
          ))}
        </div>
      )}
      {sheet && <PaymentForm {...sheet} onClose={() => setSheet(null)} />}
    </Page>
  );
}
