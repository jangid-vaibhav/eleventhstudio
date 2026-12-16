import { useMemo, useState } from 'react';
import { useStore } from '../lib/store.jsx';
import { dashboard, byId } from '../lib/model.js';
import { fyLabel, formatDate, todayIST } from '../lib/fy.js';
import { Page, Btn, Stat, Row, Amount, Empty } from '../components/ui.jsx';
import PaymentForm from './PaymentForm.jsx';

export default function Home() {
  const { data, sync } = useStore();
  const [pay, setPay] = useState(false);
  const db = useMemo(() => dashboard(data, todayIST()), [data]);
  const b = data.business;
  const setupNeeded = !b.address || !b.stateCode;

  return (
    <Page title={b.name || '11 Studio'}>
      {setupNeeded && (
        <div className="notice">
          <span>Add your address, state and bank details once – they appear on every bill.</span>
          <Btn to="/settings" kind="primary">Set up</Btn>
        </div>
      )}
      {!sync.signedIn && !setupNeeded && (
        <div className="notice">
          <span>Your data is only on this device. Connect Google Drive to keep it safe.</span>
          <Btn to="/settings#drive">Connect</Btn>
        </div>
      )}

      <div className="hero-actions">
        <Btn kind="primary" className="btn-big" to="/bills/new">+ New bill</Btn>
        <Btn className="btn-big" onClick={() => setPay(true)}>Payment received</Btn>
      </div>

      <div className="stats">
        <Stat label={`Received in ${fyLabel(db.fy)}`} value={db.receivedThisFy} note={db.tdsThisFy ? `+ ${(db.tdsThisFy / 100).toLocaleString('en-IN')} TDS` : 'This financial year'} to="/payments" />
        <Stat label="Still to receive" value={db.totalOutstanding} note={`${db.unpaid.length} bill${db.unpaid.length === 1 ? '' : 's'} not fully paid`} to="/bills?show=unpaid" />
        <Stat label={`GST billed in ${fyLabel(db.fy)}`} value={db.gstThisFy} note="On tax invoices" to="/reports" />
      </div>

      <h3>Waiting for payment</h3>
      {db.unpaid.length === 0 && db.openProformas.length === 0 ? (
        <Empty>Nothing pending. 🎉</Empty>
      ) : (
        <div className="list">
          {db.openProformas.map((i) => (
            <Row key={i.id} to={`/invoices/${i.id}`} title={byId(data.clients, i.clientId)?.name || '—'}
              sub={`Proforma ${i.number} · ${formatDate(i.date)}`} right={<Amount value={i.totals.total} />} rightSub="Proforma" />
          ))}
          {db.unpaid.slice(0, 12).map(({ invoice: i, balance }) => (
            <Row key={i.id} to={`/invoices/${i.id}`} title={byId(data.clients, i.clientId)?.name || i.clientName || '—'}
              sub={`${i.number} · ${formatDate(i.date)}`} right={<Amount value={balance} className="due" />}
              rightSub={balance < i.totals.total ? `of ${(i.totals.total / 100).toLocaleString('en-IN')}` : 'due'} />
          ))}
        </div>
      )}

      {db.outstanding.length > 0 && (
        <>
          <h3>Who owes what</h3>
          <div className="list">
            {db.outstanding.map((r) => (
              <Row key={r.client.id} to={`/clients/${r.client.id}`} title={r.client.name} right={<Amount value={r.due} className="due" />} />
            ))}
          </div>
        </>
      )}
      {pay && <PaymentForm onClose={() => setPay(false)} />}
    </Page>
  );
}
