import { useMemo, useState } from 'react';
import { FilePlus2, IndianRupee, Hourglass, Landmark, ReceiptText, Cloud, Settings2, PartyPopper } from 'lucide-react';
import { useStore } from '../lib/store.jsx';
import { dashboard, byId } from '../lib/model.js';
import { fyLabel, formatDate, todayIST } from '../lib/fy.js';
import { formatINR } from '../lib/money.js';
import { Page, Btn, Row, List, Amount, Empty, Section, Notice, Badge } from '../components/ui.jsx';
import PaymentForm from './PaymentForm.jsx';

/** The ring: how much of this year's billing has come in. */
function CollectedRing({ received, billed }) {
  const pct = billed > 0 ? Math.min(1, received / billed) : 0;
  const r = 52, c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 120 120" className="size-32 shrink-0 sm:size-36" role="img" aria-label={`${Math.round(pct * 100)}% of this year's bills collected`}>
      <circle cx="60" cy="60" r={r} fill="none" stroke="var(--muted)" strokeWidth="9" />
      {pct > 0 && <circle cx="60" cy="60" r={r} fill="none" stroke="var(--brand)" strokeWidth="9" strokeLinecap="round"
        strokeDasharray={`${c * pct} ${c}`} transform="rotate(-90 60 60)" style={{ transition: 'stroke-dasharray .6s ease' }} />}
      <text x="60" y="58" textAnchor="middle" className="num" style={{ font: '600 26px var(--font-display)', fill: 'var(--foreground)' }}>{Math.round(pct * 100)}%</text>
      <text x="60" y="78" textAnchor="middle" style={{ font: '500 10.5px var(--font-sans)', fill: 'var(--muted-foreground)' }}>collected</text>
    </svg>
  );
}

export default function Home() {
  const { data, sync } = useStore();
  const [pay, setPay] = useState(false);
  const db = useMemo(() => dashboard(data, todayIST()), [data]);
  const b = data.business;
  const setupNeeded = !b.address || !b.stateCode;

  return (
    <Page title={b.name || 'Your business'} description={`Financial year ${fyLabel(db.fy)}`}
      actions={<div className="hidden gap-2 sm:flex">
        <Btn kind="secondary" icon={IndianRupee} onClick={() => setPay(true)}>Payment received</Btn>
        <Btn kind="primary" icon={FilePlus2} to="/bills/new">New bill</Btn>
      </div>}>
      {setupNeeded && (
        <Notice action={<Btn kind="primary" size="sm" icon={Settings2} to="/settings">Set up</Btn>}>
          Add your address, state and bank details once. They print on every bill.
        </Notice>
      )}
      {!sync.signedIn && !setupNeeded && (
        <Notice action={<Btn size="sm" icon={Cloud} to="/settings#drive">Connect</Btn>}>
          Your data is only on this device. Connect Google Drive to keep it safe.
        </Notice>
      )}

      <div className="mb-6 grid grid-cols-2 gap-2 sm:hidden">
        <Btn kind="primary" big icon={FilePlus2} to="/bills/new">New bill</Btn>
        <Btn kind="secondary" big icon={IndianRupee} onClick={() => setPay(true)}>Payment</Btn>
      </div>

      <div className="grid gap-4 rounded-2xl border bg-card p-5 shadow-xs sm:grid-cols-[auto_1fr] sm:items-center sm:gap-8 sm:p-6">
        <div className="flex items-center gap-5">
          <CollectedRing received={db.receivedThisFy + db.tdsThisFy} billed={db.billedThisFy} />
          <div className="sm:hidden">
            <div className="text-sm text-muted-foreground">Received this year</div>
            <div className="num font-display text-2xl font-semibold tracking-tight">{formatINR(db.receivedThisFy, { decimals: false })}</div>
            <div className="text-xs text-muted-foreground">of {formatINR(db.billedThisFy, { decimals: false })} billed</div>
          </div>
        </div>
        <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-3">
          <div className="hidden sm:block">
            <dt className="text-sm text-muted-foreground">Received</dt>
            <dd className="num font-display mt-1 text-2xl font-semibold tracking-tight">{formatINR(db.receivedThisFy, { decimals: false })}</dd>
            <dd className="mt-1 text-xs text-muted-foreground">of {formatINR(db.billedThisFy, { decimals: false })} billed{db.tdsThisFy ? `, plus ${formatINR(db.tdsThisFy, { decimals: false })} TDS` : ''}</dd>
          </div>
          <a href="#/bills?show=unpaid" className="flex items-center justify-between rounded-lg sm:block">
            <dt className="flex items-center gap-2 text-sm text-muted-foreground"><Hourglass className="size-4 sm:hidden" />Still to receive</dt>
            <dd className="num font-display text-lg font-semibold text-brand-ink sm:mt-1 sm:text-2xl">{formatINR(db.totalOutstanding, { decimals: false })}</dd>
          </a>
          <a href="#/reports" className="flex items-center justify-between rounded-lg sm:block">
            <dt className="flex items-center gap-2 text-sm text-muted-foreground"><Landmark className="size-4 sm:hidden" />GST billed</dt>
            <dd className="num font-display text-lg font-semibold sm:mt-1 sm:text-2xl">{formatINR(db.gstThisFy, { decimals: false })}</dd>
          </a>
        </dl>
      </div>

      <Section title="Waiting for payment" action={db.unpaid.length > 8 && <Btn kind="ghost" size="sm" to="/bills?show=unpaid">See all</Btn>}>
        {db.unpaid.length === 0 && db.openProformas.length === 0 ? (
          <Empty icon={PartyPopper} title="Nothing pending">Every bill has been paid.</Empty>
        ) : (
          <List>
            {db.openProformas.map((i) => (
              <Row key={i.id} to={`/invoices/${i.id}`} icon={ReceiptText} title={byId(data.clients, i.clientId)?.name || '—'}
                sub={`Proforma ${i.number}, ${formatDate(i.date)}`} right={<Amount value={i.totals.total} />} rightSub={<Badge variant="secondary">Proforma</Badge>} />
            ))}
            {db.unpaid.slice(0, 8).map(({ invoice: i, balance }) => (
              <Row key={i.id} to={`/invoices/${i.id}`} icon={ReceiptText} title={byId(data.clients, i.clientId)?.name || i.clientName || '—'}
                sub={`${i.number}, ${formatDate(i.date)}`} right={<Amount value={balance} className="font-medium text-brand-ink" />}
                rightSub={balance < i.totals.total ? `of ${formatINR(i.totals.total, { decimals: false })}` : 'due'} />
            ))}
          </List>
        )}
      </Section>

      {db.outstanding.length > 0 && (
        <Section title="Who owes what">
          <List>
            {db.outstanding.map((r) => (
              <Row key={r.client.id} to={`/clients/${r.client.id}`} title={r.client.name} right={<Amount value={r.due} className="font-medium text-brand-ink" />} chevron />
            ))}
          </List>
        </Section>
      )}
      {pay && <PaymentForm onClose={() => setPay(false)} />}
    </Page>
  );
}
