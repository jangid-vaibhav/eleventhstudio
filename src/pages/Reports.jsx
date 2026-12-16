import { useMemo, useState } from 'react';
import { FileSpreadsheet, Download, Landmark, TrendingUp, FileText } from 'lucide-react';
import { useStore } from '../lib/store.jsx';
import { live } from '../lib/model.js';
import { fyStartYear, fyLabel, fyRange, todayIST, FY_MONTHS, monthName } from '../lib/fy.js';
import { formatINR } from '../lib/money.js';
import { gstr1, gstr1Csv, incomeSummary, incomeSummaryCsv } from '../lib/reports.js';
import { downloadText } from '../lib/browserPdf.js';
import { Page, Btn, Select, Text, Tabs, Grid, Card, CardContent, CardHeader, CardTitle, CardDescription, List, Row, Totals } from '../components/ui.jsx';
import { StatementButton } from './ClientView.jsx';

const monthEnd = (y, m) => new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);

export default function Reports() {
  const { data } = useStore();
  const thisFy = fyStartYear(todayIST());
  const years = useMemo(() => [...new Set([thisFy, ...live(data.invoices).map((i) => fyStartYear(i.date))])].sort((a, b) => b - a), [data.invoices, thisFy]);
  const [fy, setFy] = useState(thisFy);
  const [tab, setTab] = useState('gst');
  const [period, setPeriod] = useState(() => {
    const [y, m] = todayIST().split('-').map(Number);
    const pm = m === 1 ? 12 : m - 1;
    const py = m === 1 ? y - 1 : y;
    return { from: `${py}-${String(pm).padStart(2, '0')}-01`, to: monthEnd(py, pm) };
  });
  const gst = useMemo(() => gstr1(data, period.from, period.to), [data, period]);
  const sum = (idx) => Math.round(gst.register.slice(1).reduce((s, r) => s + Number(r[idx] || 0), 0) * 100);
  const income = useMemo(() => incomeSummary(data, Number(fy)), [data, fy]);
  const clients = live(data.clients).sort((a, b) => a.name.localeCompare(b.name));
  const [stClient, setStClient] = useState('');

  function dl(name) {
    const csv = gstr1Csv(data, period.from, period.to);
    downloadText(csv[name], `GSTR1 ${name} ${period.from} to ${period.to}.csv`);
  }
  const files = [
    ['register', 'Invoice list', 'Every tax invoice with full tax details – easiest for checking', gst.register.length - 1],
    ['b2b', 'B2B', 'Clients with a GSTIN', gst.b2b.length - 1],
    ['b2cs', 'B2C small', 'Clients without a GSTIN, grouped by state', gst.b2cs.length - 1],
    ...(gst.b2cl.length > 1 ? [['b2cl', 'B2C large', 'Other-state bills over ₹1 lakh to clients without GSTIN', gst.b2cl.length - 1]] : []),
    ['hsn', 'SAC summary', 'Totals by SAC code and rate', gst.hsn.length - 1],
    ['docs', 'Documents issued', 'First and last invoice number in the period', gst.docs.length - 1],
  ];

  return (
    <Page title="Reports">
      <Tabs value={tab} onChange={setTab} options={[['gst', 'GST for CA', Landmark], ['income', 'Income', TrendingUp], ['statement', 'Statement', FileText]]} />

      {tab === 'gst' && (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start">
          <div className="min-w-0">
            <p className="mb-4 text-sm text-muted-foreground">GSTR-1 style CSV files to send to your CA. Only tax invoices are included; column names match the GST offline tool.</p>
            <Grid>
              <Select label="Month" value={period.from.slice(0, 7)} onChange={(v) => { const [y, m] = v.split('-').map(Number); setPeriod({ from: `${v}-01`, to: monthEnd(y, m) }); }}
                options={years.flatMap((y) => FY_MONTHS.map((mm) => { const yr = Number(mm) >= 4 ? y : y + 1; return [`${yr}-${mm}`, `${monthName(mm)} ${yr}`]; }))} />
              <Select label="Or a whole year" value="" onChange={(v) => v && setPeriod(fyRange(Number(v)))} placeholder="Choose a year" options={years.map((y) => [String(y), `FY ${fyLabel(y)}`])} />
              <Text label="From" type="date" value={period.from} onChange={(v) => setPeriod((p) => ({ ...p, from: v }))} />
              <Text label="To" type="date" value={period.to} onChange={(v) => setPeriod((p) => ({ ...p, to: v }))} />
            </Grid>
            <List>
              {files.map(([k, title, sub, n]) => (
                <Row key={k} icon={FileSpreadsheet} onClick={() => dl(k)} title={title} sub={sub}
                  right={<span className="flex items-center gap-2 text-sm text-muted-foreground"><span className="num">{n} row{n === 1 ? '' : 's'}</span><Download className="size-4" /></span>} />
              ))}
            </List>
          </div>
          <Card className="gap-3 py-5">
            <CardHeader><CardTitle>This period</CardTitle><CardDescription>{gst.register.length - 1} tax invoice{gst.register.length === 2 ? '' : 's'}</CardDescription></CardHeader>
            <CardContent>
              <Totals rows={[['Taxable value', formatINR(sum(7))], ['CGST', formatINR(sum(8))], ['SGST', formatINR(sum(9))], ['IGST', formatINR(sum(10))]]} total={formatINR(sum(12))} />
            </CardContent>
          </Card>
        </div>
      )}

      {tab === 'income' && (
        <>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="w-full max-w-xs"><Select label="Financial year" value={String(fy)} onChange={(v) => setFy(Number(v))} options={years.map((y) => [String(y), `FY ${fyLabel(y)}`])} /></div>
            <Btn kind="secondary" icon={Download} className="mb-4" onClick={() => downloadText(incomeSummaryCsv(income), `Income FY ${fyLabel(Number(fy))}.csv`)}>Download CSV</Btn>
          </div>
          <Card className="gap-0 overflow-hidden py-0">
            <div className="overflow-x-auto">
              <table className="num w-full min-w-[420px] text-sm">
                <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
                  <tr><th className="px-4 py-2.5 font-medium">Month</th><th className="px-4 py-2.5 text-right font-medium">Fees</th><th className="px-4 py-2.5 text-right font-medium">GST</th><th className="px-4 py-2.5 text-right font-medium">Received</th></tr>
                </thead>
                <tbody>
                  {income.months.map((m) => (
                    <tr key={m.key} className="border-t">
                      <td className="px-4 py-2.5">{m.label}</td>
                      <td className="px-4 py-2.5 text-right">{m.fees ? formatINR(m.fees) : <span className="text-muted-foreground/60">–</span>}</td>
                      <td className="px-4 py-2.5 text-right">{m.gst ? formatINR(m.gst) : <span className="text-muted-foreground/60">–</span>}</td>
                      <td className="px-4 py-2.5 text-right">{m.received ? formatINR(m.received) : <span className="text-muted-foreground/60">–</span>}</td>
                    </tr>
                  ))}
                  <tr className="border-t-2 border-foreground/80 font-semibold">
                    <td className="px-4 py-3">Total</td><td className="px-4 py-3 text-right">{formatINR(income.totals.fees)}</td><td className="px-4 py-3 text-right">{formatINR(income.totals.gst)}</td><td className="px-4 py-3 text-right">{formatINR(income.totals.received)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </Card>
          {income.totals.tds > 0 && <p className="mt-3 text-sm text-muted-foreground">Clients also deducted {formatINR(income.totals.tds)} TDS. Claim it in your income tax return (check Form 26AS).</p>}
          {income.byClient.length > 0 && (
            <>
              <h2 className="mb-3 mt-8 text-base font-semibold">By client</h2>
              <List>{income.byClient.map((c) => <Row key={c.clientId} title={c.name} sub={`Received ${formatINR(c.received)}`} right={<span className="num font-medium">{formatINR(c.fees)}</span>} rightSub="fees" />)}</List>
            </>
          )}
        </>
      )}

      {tab === 'statement' && (
        <div className="max-w-md">
          <p className="mb-4 text-sm text-muted-foreground">All bills and payments for one client, with the running balance. Good to send before a follow-up call.</p>
          <Select label="Client" value={stClient} onChange={setStClient} placeholder="Choose a client" options={clients.map((c) => [c.id, c.name])} />
          {stClient && <StatementButton client={clients.find((c) => c.id === stClient)} big />}
        </div>
      )}
    </Page>
  );
}
