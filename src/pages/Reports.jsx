import { useMemo, useState } from 'react';
import { useStore } from '../lib/store.jsx';
import { live } from '../lib/model.js';
import { fyStartYear, fyLabel, fyRange, todayIST, FY_MONTHS, monthName } from '../lib/fy.js';
import { formatINR } from '../lib/money.js';
import { gstr1, gstr1Csv, incomeSummary, incomeSummaryCsv } from '../lib/reports.js';
import { downloadText } from '../lib/browserPdf.js';
import { Page, Btn, Select, Text, Tabs } from '../components/ui.jsx';
import { StatementButton } from './ClientView.jsx';

function monthEnd(y, m) {
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}

export default function Reports() {
  const { data } = useStore();
  const thisFy = fyStartYear(todayIST());
  const years = useMemo(() => [...new Set([thisFy, ...live(data.invoices).map((i) => fyStartYear(i.date))])].sort((a, b) => b - a), [data.invoices, thisFy]);
  const [fy, setFy] = useState(thisFy);
  const [tab, setTab] = useState('gst');

  // GST period
  const [period, setPeriod] = useState(() => {
    const t = todayIST();
    const [y, m] = t.split('-').map(Number);
    const pm = m === 1 ? 12 : m - 1; // last month by default (GSTR-1 is filed for last month)
    const py = m === 1 ? y - 1 : y;
    return { from: `${py}-${String(pm).padStart(2, '0')}-01`, to: monthEnd(py, pm) };
  });
  const gst = useMemo(() => gstr1(data, period.from, period.to), [data, period]);
  const sumCol = (rows, idx) => rows.slice(1).reduce((s, r) => s + Number(r[idx] || 0), 0);

  const income = useMemo(() => incomeSummary(data, Number(fy)), [data, fy]);
  const clients = live(data.clients).sort((a, b) => a.name.localeCompare(b.name));
  const [stClient, setStClient] = useState('');

  function dl(name) {
    const csv = gstr1Csv(data, period.from, period.to);
    const tag = `${period.from}_to_${period.to}`;
    downloadText(csv[name], `GSTR1-${name}-${tag}.csv`);
  }

  return (
    <Page title="Reports">
      <Tabs value={tab} onChange={setTab} options={[['gst', 'GST report'], ['income', 'Income summary'], ['statement', 'Client statement']]} />

      {tab === 'gst' && (
        <>
          <p className="muted">For your CA – GSTR-1 style files. Only tax invoices are included.</p>
          <div className="grid2">
            <Select label="Month" value={period.from.slice(0, 7)} onChange={(v) => { const [y, m] = v.split('-').map(Number); setPeriod({ from: `${v}-01`, to: monthEnd(y, m) }); }}
              options={years.flatMap((y) => FY_MONTHS.map((mm) => { const yr = Number(mm) >= 4 ? y : y + 1; return [`${yr}-${mm}`, `${monthName(mm)} ${yr}`]; }))} />
            <Select label="Or whole year" value="" onChange={(v) => v && setPeriod(fyRange(Number(v)))} placeholder="—" options={years.map((y) => [String(y), fyLabel(y)])} />
          </div>
          <div className="grid2">
            <Text label="From" type="date" value={period.from} onChange={(v) => setPeriod((p) => ({ ...p, from: v }))} />
            <Text label="To" type="date" value={period.to} onChange={(v) => setPeriod((p) => ({ ...p, to: v }))} />
          </div>
          <div className="card soft">
            <dl className="kv">
              <dt>Tax invoices</dt><dd>{gst.register.length - 1}</dd>
              <dt>Taxable value</dt><dd>{formatINR(Math.round(sumCol(gst.register, 7) * 100))}</dd>
              <dt>CGST</dt><dd>{formatINR(Math.round(sumCol(gst.register, 8) * 100))}</dd>
              <dt>SGST</dt><dd>{formatINR(Math.round(sumCol(gst.register, 9) * 100))}</dd>
              <dt>IGST</dt><dd>{formatINR(Math.round(sumCol(gst.register, 10) * 100))}</dd>
              <dt className="total">Invoice value</dt><dd className="total">{formatINR(Math.round(sumCol(gst.register, 12) * 100))}</dd>
            </dl>
          </div>
          <div className="actions">
            <Btn kind="primary" onClick={() => dl('register')}>Invoice list (all details)</Btn>
            <Btn onClick={() => dl('b2b')}>B2B ({gst.b2b.length - 1})</Btn>
            <Btn onClick={() => dl('b2cs')}>B2C small ({gst.b2cs.length - 1})</Btn>
            {gst.b2cl.length > 1 && <Btn onClick={() => dl('b2cl')}>B2C large ({gst.b2cl.length - 1})</Btn>}
            <Btn onClick={() => dl('hsn')}>SAC summary</Btn>
            <Btn onClick={() => dl('docs')}>Documents issued</Btn>
          </div>
          <p className="small muted">B2B = clients with GSTIN. B2C = clients without GSTIN. Column names match the GST offline tool.</p>
        </>
      )}

      {tab === 'income' && (
        <>
          <Select label="Financial year" value={String(fy)} onChange={(v) => setFy(Number(v))} options={years.map((y) => [String(y), fyLabel(y)])} />
          <div className="scroll-x">
            <table className="simple">
              <thead><tr><th>Month</th><th className="n">Fees</th><th className="n">GST</th><th className="n">Received</th></tr></thead>
              <tbody>
                {income.months.map((m) => (
                  <tr key={m.key}><td>{m.label}</td><td className="n">{m.fees ? formatINR(m.fees) : '—'}</td><td className="n">{m.gst ? formatINR(m.gst) : '—'}</td><td className="n">{m.received ? formatINR(m.received) : '—'}</td></tr>
                ))}
                <tr className="tot"><td>Total</td><td className="n">{formatINR(income.totals.fees)}</td><td className="n">{formatINR(income.totals.gst)}</td><td className="n">{formatINR(income.totals.received)}</td></tr>
              </tbody>
            </table>
          </div>
          {income.totals.tds > 0 && <p className="small muted">Clients also deducted {formatINR(income.totals.tds)} TDS – claim it in your income tax return (check Form 26AS).</p>}
          <div className="actions"><Btn onClick={() => downloadText(incomeSummaryCsv(income), `Income ${fyLabel(Number(fy))}.csv`)}>Download CSV</Btn></div>
          {income.byClient.length > 0 && (
            <>
              <h3>By client</h3>
              <table className="simple">
                <thead><tr><th>Client</th><th className="n">Fees</th><th className="n">Received</th></tr></thead>
                <tbody>{income.byClient.map((c) => <tr key={c.clientId}><td>{c.name}</td><td className="n">{formatINR(c.fees)}</td><td className="n">{formatINR(c.received)}</td></tr>)}</tbody>
              </table>
            </>
          )}
        </>
      )}

      {tab === 'statement' && (
        <>
          <p className="muted">All bills and payments for one client, with the balance – to send to the client.</p>
          <Select label="Client" value={stClient} onChange={setStClient} placeholder="Choose…" options={clients.map((c) => [c.id, c.name])} />
          {stClient && <StatementButton client={clients.find((c) => c.id === stClient)} />}
        </>
      )}
    </Page>
  );
}
