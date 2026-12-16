import { useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import {
  IndianRupee, Download, Share2, Ellipsis, Pencil, Copy, MessageCircle, CloudUpload, ExternalLink, Ban, Trash2, Eye, FileText,
} from 'lucide-react';
import { useStore } from '../lib/store.jsx';
import { byId, live, invoiceStatus, paidOnInvoice, invoiceBalance, BILL_TYPES } from '../lib/model.js';
import { formatDate } from '../lib/fy.js';
import { formatINR, amountInWords } from '../lib/money.js';
import { stateName } from '../lib/gst.js';
import { invoiceDoc, pdfFileName } from '../lib/pdfDocs.js';
import { pdfBlob, downloadBlob, openBlob, shareFile, whatsappLink } from '../lib/browserPdf.js';
import { driveViewUrl } from '../lib/drive.js';
import { Page, Btn, Button, Status, Row, List, Amount, Notice, Section, Totals, Card, CardContent, toast } from '../components/ui.jsx';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator } from '../components/ui/dropdown-menu.jsx';
import PaymentForm from './PaymentForm.jsx';

export default function BillView() {
  const { id } = useParams();
  const nav = useNavigate();
  const { data, save, remove, queuePdf, sync, getLocalFile } = useStore();
  const [pay, setPay] = useState(null);
  const [busy, setBusy] = useState(false);
  const inv = byId(data.invoices, id);
  if (!inv) return <Page title="Bill not found" back="/bills" />;
  const client = byId(data.clients, inv.clientId);
  const project = byId(data.projects, inv.projectId);
  const st = invoiceStatus(data, inv);
  const pays = live(data.payments).filter((p) => p.invoiceId === inv.id).sort((a, b) => (a.date < b.date ? -1 : 1));
  const t = inv.totals;
  const balance = inv.billType === 'proforma' ? t.total : invoiceBalance(data, inv);
  const madeFrom = inv.fromProforma && byId(data.invoices, inv.fromProforma);
  const madeInto = inv.convertedTo && byId(data.invoices, inv.convertedTo);
  const canPay = !inv.cancelled && ((inv.billType === 'proforma' && !inv.convertedTo) || (inv.billType !== 'proforma' && balance > 0));
  const canDelete = (inv.billType === 'proforma' || inv.imported) && pays.length === 0 && !inv.convertedTo;

  // the original scan / PDF of an imported old bill
  const original = inv.sourceRecordId ? byId(data.records, inv.sourceRecordId)?.files?.[0] : null;
  async function openOriginal() {
    if (original.driveId) { window.open(driveViewUrl(original.driveId), '_blank', 'noopener'); return; }
    const blob = await getLocalFile(original.key);
    if (blob) openBlob(blob); else toast('The original was added on another device and has not reached Google Drive yet.', true);
  }

  async function shareOriginal() {
    const blob = original.key ? await getLocalFile(original.key) : null;
    if (blob && (await shareFile(blob, original.name, `${inv.number}`))) return;
    openOriginal();
  }

  async function makePdf() {
    return pdfBlob(invoiceDoc(inv, data));
  }
  async function pdf(mode) {
    setBusy(true);
    try {
      const blob = await makePdf();
      if (mode === 'open') openBlob(blob);
      else if (mode === 'share') {
        if (!(await shareFile(blob, pdfFileName(inv, data), `${BILL_TYPES[inv.billType]} ${inv.number}`))) {
          downloadBlob(blob, pdfFileName(inv, data));
          toast('Sharing is not available here, so the PDF was downloaded instead');
        }
      } else downloadBlob(blob, pdfFileName(inv, data));
    } catch (e) { toast(`Could not make the PDF: ${e.message}`, true); } finally { setBusy(false); }
  }
  function remind() {
    const b = data.business;
    const text = `Hello ${client?.contactPerson || client?.name || ''},\n\nA gentle reminder about ${inv.billType === 'proforma' ? 'proforma invoice' : 'invoice'} ${inv.number} dated ${formatDate(inv.date)}${project ? ` for ${project.name}` : ''}. Amount due: ${formatINR(balance)}.`
      + (b.bank?.upi ? `\n\nUPI: ${b.bank.upi}` : '')
      + (b.bank?.accountNumber ? `\nBank: ${b.bank.accountName || b.name}, A/c ${b.bank.accountNumber}, IFSC ${b.bank.ifsc}` : '')
      + `\n\nThank you,\n${b.name}`;
    window.open(whatsappLink(client?.phone, text), '_blank', 'noopener');
  }

  return (
    <Page title={inv.number} back="/bills"
      description={<span className="flex flex-wrap items-center gap-2"><Status status={st} />{inv.imported ? 'Old bill' : BILL_TYPES[inv.billType]}, {formatDate(inv.date)}</span>}
      actions={
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button variant="outline" size="icon" aria-label="More actions"><Ellipsis /></Button></DropdownMenuTrigger>
          <DropdownMenuContent>
            {!inv.convertedTo && <DropdownMenuItem onSelect={() => nav(`/invoices/${inv.id}/edit`)}><Pencil />Edit</DropdownMenuItem>}
            <DropdownMenuItem onSelect={() => nav(`/bills/new?copy=${inv.id}`)}><Copy />Make a copy</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => pdf('open')}><Eye />Preview PDF</DropdownMenuItem>
            {original && <DropdownMenuItem onSelect={() => pdf('download')}><Download />Download in the new layout</DropdownMenuItem>}
            {canPay && <DropdownMenuItem onSelect={remind}><MessageCircle />Send reminder on WhatsApp</DropdownMenuItem>}
            {sync.signedIn && <DropdownMenuItem onSelect={() => { queuePdf(inv.id); toast('PDF will be saved to Google Drive'); }}><CloudUpload />Save PDF to Drive</DropdownMenuItem>}
            {inv.pdfFileId && <DropdownMenuItem onSelect={() => window.open(driveViewUrl(inv.pdfFileId), '_blank', 'noopener')}><ExternalLink />Open in Google Drive</DropdownMenuItem>}
            {(!inv.cancelled && inv.billType !== 'proforma') || canDelete ? <DropdownMenuSeparator /> : null}
            {!inv.cancelled && inv.billType !== 'proforma' && (
              <DropdownMenuItem variant="destructive" onSelect={async () => {
                if (window.confirm(`Cancel ${inv.number}?\n\nThe number stays used (GST rules) and the amount stops counting.`)) { await save('invoices', { ...inv, cancelled: true }); toast('Bill cancelled'); }
              }}><Ban />Cancel bill</DropdownMenuItem>
            )}
            {canDelete && (
              <DropdownMenuItem variant="destructive" onSelect={async () => { if (window.confirm(`Delete ${inv.number}?`)) { await remove('invoices', inv.id); toast('Bill deleted'); nav('/bills'); } }}><Trash2 />Delete</DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      }>
      <div className="mb-6 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        {canPay && <Btn kind="accent" big icon={IndianRupee} className="col-span-2 sm:col-span-1" onClick={() => setPay(inv.billType === 'proforma' ? { proforma: inv } : { invoiceId: inv.id })}>Payment received</Btn>}
        {original
          ? <Btn kind={canPay ? 'secondary' : 'primary'} big icon={FileText} onClick={openOriginal}>Original bill</Btn>
          : <Btn kind={canPay ? 'secondary' : 'primary'} big icon={Download} onClick={() => pdf('download')} disabled={busy}>Download PDF</Btn>}
        <Btn kind="secondary" big icon={Share2} onClick={() => (original ? shareOriginal() : pdf('share'))} disabled={busy}>Share</Btn>
      </div>

      {madeInto && <Notice action={<Btn size="sm" to={`/invoices/${madeInto.id}`}>Open</Btn>}>Paid. Invoice {madeInto.number} was made from this payment request.</Notice>}
      {madeFrom && <Notice action={<Btn size="sm" to={`/invoices/${madeFrom.id}`}>Open</Btn>}>Made from payment request {madeFrom.number}.</Notice>}
      {inv.cancelled && <Notice tone="warn">This bill is cancelled. It is kept for your records and counted as cancelled in the GST report.</Notice>}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
        <Card className="gap-0 py-0">
          <CardContent className="grid gap-4 border-b py-5 sm:grid-cols-2">
            <div className="min-w-0">
              <div className="text-xs text-muted-foreground">Billed to</div>
              <Link to={`/clients/${inv.clientId}`} className="mt-0.5 block truncate font-medium hover:underline">{client?.name || inv.clientName}</Link>
              {client?.gstin && <div className="num text-sm text-muted-foreground">GSTIN {client.gstin}</div>}
            </div>
            <div className="min-w-0">
              {project && <><div className="text-xs text-muted-foreground">Project</div>
                <Link to={`/projects/${project.id}`} className="mt-0.5 block truncate font-medium hover:underline">{project.name}</Link></>}
              {inv.billType !== 'nongst' && inv.placeOfSupply && <div className="text-sm text-muted-foreground">Place of supply: {stateName(inv.placeOfSupply)}</div>}
            </div>
          </CardContent>
          <CardContent className="py-2">
            {(inv.items || []).map((it, i) => (
              <div key={i} className="flex items-start justify-between gap-4 border-b py-3 last:border-0">
                <div className="min-w-0">
                  <div>{it.description}</div>
                  <div className="text-xs text-muted-foreground">{it.sac ? `SAC ${it.sac}` : ''}{Number(it.qty) !== 1 ? `${it.sac ? ', ' : ''}${it.qty} × ${formatINR(it.rate)}` : ''}</div>
                </div>
                <Amount value={it.amount} />
              </div>
            ))}
          </CardContent>
          {inv.notes && <CardContent className="border-t py-4 text-sm text-muted-foreground">{inv.notes}</CardContent>}
        </Card>

        <Card className="gap-0 py-5"><CardContent>
          <Totals
            rows={[
              [inv.billType === 'nongst' ? 'Amount' : 'Taxable value', formatINR(t.taxable)],
              ...(t.cgst ? [[`CGST ${inv.gstRate / 2}%`, formatINR(t.cgst)]] : []),
              ...(t.sgst ? [[`SGST ${inv.gstRate / 2}%`, formatINR(t.sgst)]] : []),
              ...(t.igst ? [[`IGST ${inv.gstRate}%`, formatINR(t.igst)]] : []),
              ...(t.roundOff ? [['Round off', formatINR(t.roundOff)]] : []),
            ]}
            total={formatINR(t.total)} words={amountInWords(t.total)} />
          {inv.billType !== 'proforma' && (
            <dl className="num mt-4 grid grid-cols-[1fr_auto] gap-y-1.5 border-t pt-4 text-sm">
              <dt className="text-muted-foreground">Received</dt><dd className="text-right">{formatINR(paidOnInvoice(data, inv.id))}</dd>
              <dt className="font-medium">Still due</dt><dd className={`text-right font-semibold ${balance ? 'text-brand-ink' : 'text-paid'}`}>{formatINR(balance)}</dd>
            </dl>
          )}
        </CardContent></Card>
      </div>

      {pays.length > 0 && (
        <Section title="Payments">
          <List>
            {pays.map((p) => (
              <Row key={p.id} icon={IndianRupee} onClick={() => setPay({ existing: p })} title={formatINR(p.amount)}
                sub={`${formatDate(p.date)}, ${p.mode}${p.reference ? `, ${p.reference}` : ''}`}
                right={p.tds ? <span className="text-sm text-muted-foreground">+ {formatINR(p.tds)} TDS</span> : null} />
            ))}
          </List>
        </Section>
      )}

      {pay && <PaymentForm onClose={() => setPay(null)} {...pay} />}
    </Page>
  );
}
