import { useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { useStore } from '../lib/store.jsx';
import { byId, live, invoiceStatus, paidOnInvoice, invoiceBalance, BILL_TYPES } from '../lib/model.js';
import { formatDate } from '../lib/fy.js';
import { formatINR, amountInWords } from '../lib/money.js';
import { stateName } from '../lib/gst.js';
import { invoiceDoc, pdfFileName } from '../lib/pdfDocs.js';
import { pdfBlob, downloadBlob, openBlob } from '../lib/browserPdf.js';
import { driveViewUrl } from '../lib/drive.js';
import { Page, Btn, Status, Row, Amount, toast } from '../components/ui.jsx';
import PaymentForm from './PaymentForm.jsx';

export default function BillView() {
  const { id } = useParams();
  const nav = useNavigate();
  const { data, save, remove, queuePdf, sync } = useStore();
  const [pay, setPay] = useState(null);
  const inv = byId(data.invoices, id);
  if (!inv) return <Page title="Bill not found" back="/bills" />;
  const client = byId(data.clients, inv.clientId);
  const project = byId(data.projects, inv.projectId);
  const st = invoiceStatus(data, inv);
  const pays = live(data.payments).filter((p) => p.invoiceId === inv.id).sort((a, b) => (a.date < b.date ? -1 : 1));
  const t = inv.totals;
  const madeFrom = inv.fromProforma && byId(data.invoices, inv.fromProforma);
  const madeInto = inv.convertedTo && byId(data.invoices, inv.convertedTo);

  async function pdf(open) {
    try {
      const blob = await pdfBlob(invoiceDoc(inv, data));
      if (open) openBlob(blob); else downloadBlob(blob, pdfFileName(inv, data));
    } catch (e) { toast('Could not make the PDF: ' + e.message, true); }
  }

  return (
    <Page title={inv.number} back="/bills" actions={<Status status={st} />}>
      <p className="muted" style={{ marginTop: '-.75rem' }}>{BILL_TYPES[inv.billType]} · {formatDate(inv.date)}{inv.imported ? ' · imported' : ''}</p>

      <div className="actions">
        {inv.billType === 'proforma' && !inv.convertedTo && !inv.cancelled && (
          <Btn kind="accent" className="btn-big" onClick={() => setPay({ proforma: inv })}>Payment received</Btn>
        )}
        {inv.billType !== 'proforma' && !inv.cancelled && invoiceBalance(data, inv) > 0 && (
          <Btn kind="accent" className="btn-big" onClick={() => setPay({ invoiceId: inv.id })}>Payment received</Btn>
        )}
        <Btn kind="primary" className="btn-big" onClick={() => pdf(false)}>Download PDF</Btn>
        <Btn onClick={() => pdf(true)}>Preview</Btn>
      </div>

      {madeInto && <div className="notice">Paid – tax invoice <Link to={`/invoices/${madeInto.id}`}>{madeInto.number}</Link> was made from this proforma.</div>}
      {madeFrom && <div className="notice">Made from proforma <Link to={`/invoices/${madeFrom.id}`}>{madeFrom.number}</Link>.</div>}
      {inv.cancelled && <div className="notice warn">This bill is cancelled. It is kept for your records and shows in the GST report as cancelled.</div>}

      <div className="card">
        <div className="grid2">
          <div>
            <span className="small muted">Client</span>
            <p><Link to={`/clients/${inv.clientId}`}><strong>{client?.name || inv.clientName}</strong></Link><br />
              {client?.gstin && <span className="small">GSTIN {client.gstin}</span>}</p>
          </div>
          <div>
            <span className="small muted">Project</span>
            <p>{project ? <Link to={`/projects/${project.id}`}>{project.name}</Link> : '—'}</p>
          </div>
        </div>
        {(inv.items || []).map((it, i) => (
          <div key={i} style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', padding: '.4rem 0', borderTop: '1px solid var(--line)' }}>
            <span>{it.description}{Number(it.qty) !== 1 && <span className="muted small"> · {it.qty} × {formatINR(it.rate)}</span>}</span>
            <Amount value={it.amount} />
          </div>
        ))}
        <dl className="kv" style={{ marginTop: '.75rem' }}>
          <dt>{inv.billType === 'nongst' ? 'Amount' : 'Taxable value'}</dt><dd>{formatINR(t.taxable)}</dd>
          {t.cgst > 0 && <><dt>CGST @ {inv.gstRate / 2}%</dt><dd>{formatINR(t.cgst)}</dd></>}
          {t.sgst > 0 && <><dt>SGST @ {inv.gstRate / 2}%</dt><dd>{formatINR(t.sgst)}</dd></>}
          {t.igst > 0 && <><dt>IGST @ {inv.gstRate}%</dt><dd>{formatINR(t.igst)}</dd></>}
          {t.roundOff !== 0 && <><dt>Round off</dt><dd>{formatINR(t.roundOff)}</dd></>}
          <dt className="total">Total</dt><dd className="total">{formatINR(t.total)}</dd>
          {inv.billType !== 'proforma' && <><dt>Received</dt><dd>{formatINR(paidOnInvoice(data, inv.id))}</dd>
            <dt>Still due</dt><dd className={invoiceBalance(data, inv) ? 'due' : ''}>{formatINR(invoiceBalance(data, inv))}</dd></>}
        </dl>
        <p className="small muted" style={{ marginTop: '.5rem' }}>{amountInWords(t.total)}{inv.placeOfSupply && inv.billType !== 'nongst' ? ` · Place of supply: ${stateName(inv.placeOfSupply)}` : ''}</p>
        {inv.notes && <p className="small">{inv.notes}</p>}
      </div>

      {pays.length > 0 && (
        <>
          <h3>Payments</h3>
          <div className="list">
            {pays.map((p) => (
              <Row key={p.id} onClick={() => setPay({ existing: p })} title={formatINR(p.amount)} sub={`${formatDate(p.date)} · ${p.mode}${p.reference ? ' · ' + p.reference : ''}`}
                right={p.tds ? <span className="small muted">+ {formatINR(p.tds)} TDS</span> : null} />
            ))}
          </div>
        </>
      )}

      <div className="actions" style={{ marginTop: '2rem' }}>
        {!inv.convertedTo && <Btn to={`/invoices/${inv.id}/edit`}>Edit</Btn>}
        {inv.pdfFileId && <Btn onClick={() => window.open(driveViewUrl(inv.pdfFileId), '_blank', 'noopener')}>Open in Drive</Btn>}
        {sync.signedIn && <Btn kind="ghost" onClick={() => { queuePdf(inv.id); toast('PDF will be saved to Google Drive'); }}>Save PDF to Drive</Btn>}
        {!inv.cancelled && inv.billType !== 'proforma' && (
          <Btn kind="ghost" className="btn-danger" onClick={async () => {
            if (window.confirm(`Cancel ${inv.number}? The number stays used (GST rules), the amount stops counting.`)) { await save('invoices', { ...inv, cancelled: true }); toast('Bill cancelled'); }
          }}>Cancel bill</Btn>
        )}
        {(inv.billType === 'proforma' || inv.imported) && pays.length === 0 && !inv.convertedTo && (
          <Btn kind="ghost" className="btn-danger" onClick={async () => { if (window.confirm(`Delete ${inv.number}?`)) { await remove('invoices', inv.id); nav('/bills'); } }}>Delete</Btn>
        )}
      </div>

      {pay && <PaymentForm onClose={() => setPay(null)} {...pay} />}
    </Page>
  );
}
