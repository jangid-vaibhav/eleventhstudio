import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '../lib/store.jsx';
import { live, newId, nowIso, isDuplicateNumber } from '../lib/model.js';
import { parseInvoiceText, draftsFromSheet, makeDraft, draftWarnings } from '../lib/importParse.js';
import { pdfPages, ocr, sheetRows, fileKind } from '../lib/extract.js';
import { stateFromGstin, normaliseGstin } from '../lib/gst.js';
import { formatINR } from '../lib/money.js';
import { fyStartYear } from '../lib/fy.js';
import { CheckCheck, Plus, RotateCcw, Trash2, TriangleAlert, Equal, FileSearch, ClipboardPaste, LoaderCircle } from 'lucide-react';
import { Page, Btn, DropZone, Text, Money, Select, Area, Notice, Card, CardContent, toast } from '../components/ui.jsx';

export default function Import() {
  const { data, saveMany, keepFile } = useStore();
  const [files, setFiles] = useState([]); // {file, text}
  const [drafts, setDrafts] = useState([]);
  const [busy, setBusy] = useState('');
  const [pasted, setPasted] = useState('');
  const [done, setDone] = useState(null);
  const own = data.business.gstin;

  async function readFiles(list) {
    setDone(null);
    const newDrafts = [];
    const newFiles = [];
    for (const file of list) {
      const src = newFiles.length + files.length;
      const kind = fileKind(file);
      try {
        setBusy(`Reading ${file.name}…`);
        let text = '';
        if (kind === 'pdf') {
          const pages = await pdfPages(file, { onProgress: setBusy });
          text = pages.join('\n\n');
          // Several invoices in one PDF (one per page)? Split if each page has its own invoice number.
          const perPage = pages.filter((p) => /(invoice|bill)\s*(no|number|#)/i.test(p));
          const chunks = perPage.length > 1 && perPage.length === pages.length ? pages : [text];
          chunks.forEach((c) => newDrafts.push({ ...parseInvoiceText(c, { ownGstin: own }), source: src, text: c }));
        } else if (kind === 'image') {
          setBusy(`Reading the photo ${file.name} (this can take a little while)…`);
          text = await ocr(file, setBusy);
          newDrafts.push({ ...parseInvoiceText(text, { ownGstin: own }), source: src, text });
        } else if (kind === 'sheet') {
          const sheets = await sheetRows(file);
          let found = 0;
          for (const s of sheets) {
            const { drafts: ds } = draftsFromSheet(s.rows);
            ds.forEach((d) => newDrafts.push({ ...d, source: src }));
            found += ds.length;
          }
          text = sheets.map((s) => s.rows.map((r) => r.join(' | ')).join('\n')).join('\n\n');
          if (!found) toast(`${file.name}: could not find columns like “Invoice no”, “Date”, “Amount”. Add a header row and try again.`, true);
        } else if (kind === 'xls') {
          toast(`${file.name}: please open it in Excel and “Save as” .xlsx, then upload again.`, true);
          continue;
        } else {
          toast(`${file.name}: this file type can't be read here. Add it as a document on the client's page instead.`, true);
          continue;
        }
        newFiles.push({ file, text });
      } catch (e) {
        toast(`${file.name}: ${e.message}`, true);
      }
    }
    setBusy('');
    setFiles((f) => [...f, ...newFiles]);
    setDrafts((d) => [...d, ...newDrafts.map(markDup)]);
  }

  function markDup(d) {
    const dup = d.number && isDuplicateNumber(data, d.number);
    return { ...d, include: dup ? false : d.include, dup };
  }

  function update(key, patch) {
    setDrafts((ds) => ds.map((d) => {
      if (d.key !== key) return d;
      const n = { ...d, ...patch };
      n.warnings = draftWarnings(n);
      return n;
    }));
  }

  function fromPaste() {
    if (!pasted.trim()) return;
    setDrafts((d) => [...d, markDup({ ...parseInvoiceText(pasted, { ownGstin: own }), source: -1, text: pasted })]);
    setPasted('');
  }

  async function saveAll() {
    const chosen = drafts.filter((d) => d.include);
    if (!chosen.length) return toast('Tick at least one row to save', true);
    const bad = chosen.filter((d) => !d.number || !d.date || !d.clientName || !d.total);
    if (bad.length) return toast(`${bad.length} ticked row(s) still miss a number, date, client or total`, true);
    setBusy('Saving…');
    const ts = nowIso();
    const clients = [...live(data.clients)];
    const projects = [...live(data.projects)];
    const out = { clients: [], projects: [], invoices: [], payments: [], records: [] };

    // keep each original file as an "Old record" (searchable) and send it to Drive/Imports
    const recordFor = {};
    for (const [i, f] of files.entries()) {
      if (!chosen.some((d) => d.source === i)) continue;
      const rid = newId('rec_');
      const entry = await keepFile(f.file, { collection: 'records', recordId: rid, folder: ['Imports'] });
      const yr = chosen.find((d) => d.source === i)?.date?.slice(0, 4) || '';
      out.records.push({ id: rid, title: f.file.name, kind: 'Old invoice book / register', year: yr, text: f.text.slice(0, 200000), files: [entry], notes: 'Original of an imported old bill.', createdAt: ts });
      recordFor[i] = rid;
    }

    for (const d of chosen) {
      const gstin = normaliseGstin(d.clientGstin);
      let c = clients.find((x) => (gstin && normaliseGstin(x.gstin) === gstin) || x.name.trim().toLowerCase() === d.clientName.trim().toLowerCase());
      if (!c) {
        c = { id: newId('cli_'), name: d.clientName.trim(), gstin, stateCode: stateFromGstin(gstin) || data.business.stateCode || '', address: '', createdAt: ts };
        clients.push(c);
        out.clients.push(c);
      }
      let p = null;
      if (d.projectName?.trim()) {
        p = projects.find((x) => x.clientId === c.id && x.name.trim().toLowerCase() === d.projectName.trim().toLowerCase());
        if (!p) {
          p = { id: newId('pro_'), clientId: c.id, name: d.projectName.trim(), fee: null, status: 'Completed', createdAt: ts };
          projects.push(p);
          out.projects.push(p);
        }
      }
      const tax = d.cgst + d.sgst + d.igst;
      const taxType = d.billType === 'nongst' ? 'none' : d.igst ? 'inter' : 'intra';
      const gstRate = d.billType === 'nongst' || !d.taxable ? 0 : Math.round((tax / d.taxable) * 100);
      const inv = {
        id: newId('inv_'), billType: d.billType, number: d.number.trim(), date: d.date, clientId: c.id, projectId: p?.id || '', clientName: c.name,
        placeOfSupply: c.stateCode || stateFromGstin(gstin) || data.business.stateCode, gstRate, taxType,
        items: [{ description: d.notes || 'Professional fees', sac: data.business.defaultSac, qty: 1, rate: d.taxable, amount: d.taxable }],
        totals: { taxable: d.taxable, cgst: d.cgst, sgst: d.sgst, igst: d.igst, tax, roundOff: d.total - d.taxable - tax, total: d.total },
        fixedTotals: true, imported: true, sourceRecordId: recordFor[d.source] || '', notes: '', createdAt: ts,
      };
      out.invoices.push(inv);
      if (d.received > 0) {
        out.payments.push({ id: newId('pay_'), date: d.paidDate || d.date, amount: d.received, tds: d.tds || 0, mode: 'Other', reference: '', notes: 'Imported', clientId: c.id, projectId: p?.id || '', invoiceId: inv.id, createdAt: ts });
      }
    }
    await saveMany(out);
    setBusy('');
    setDone({ bills: out.invoices.length, clients: out.clients.length, payments: out.payments.length });
    setDrafts([]);
    setFiles([]);
  }

  const clientNames = live(data.clients).map((c) => c.name);
  const included = drafts.filter((d) => d.include);

  return (
    <Page title="Import old bills" back="/bills" description="Drop old bills as PDFs or photos, or an Excel/CSV list. You check each one before it is saved. They then show under Bills with their original number and the original file.">
      {done && (
        <Notice action={<Btn size="sm" to="/bills">See bills</Btn>}>
          Saved {done.bills} bill{done.bills === 1 ? '' : 's'}{done.clients ? `, ${done.clients} new client${done.clients === 1 ? '' : 's'}` : ''}{done.payments ? ` and ${done.payments} payment${done.payments === 1 ? '' : 's'}` : ''}. Each one opens with its original file.
        </Notice>
      )}
      <DropZone onFiles={readFiles} accept=".pdf,.png,.jpg,.jpeg,.webp,.xlsx,.csv,image/*,application/pdf" hint="PDF, photo, Excel (.xlsx) or CSV" />
      {busy && <p className="mt-3 flex items-center gap-2 text-sm text-muted-foreground" role="status"><LoaderCircle className="size-4 animate-spin" />{busy}</p>}
      <details className="group mt-4">
        <summary className="flex cursor-pointer list-none items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ClipboardPaste className="size-4" />Or paste the text of a bill</summary>
        <div className="mt-3">
          <Area rows={5} value={pasted} onChange={setPasted} placeholder="Paste invoice text here" />
          <Btn kind="secondary" icon={FileSearch} onClick={fromPaste}>Read this text</Btn>
        </div>
      </details>

      {drafts.length > 0 && (
        <>
          <div className="mb-3 mt-8 flex items-center justify-between gap-3">
            <h2 className="text-base font-semibold">Check each bill</h2>
            <span className="text-sm text-muted-foreground">{included.length} of {drafts.length} ticked</span>
          </div>
          <datalist id="client-names">{clientNames.map((n) => <option key={n} value={n} />)}</datalist>
          <div className="space-y-4">
            {drafts.map((d) => (
              <Card key={d.key} className={`gap-0 py-4 transition-opacity ${d.include ? '' : 'opacity-55'}`}>
                <CardContent>
                  <div className="mb-3 flex items-start justify-between gap-3">
                    <label className="flex min-w-0 cursor-pointer items-center gap-3">
                      <input type="checkbox" className="size-5 shrink-0 accent-[var(--primary)]" checked={d.include} onChange={(e) => update(d.key, { include: e.target.checked })} />
                      <span className="min-w-0 truncate font-medium">{d.number || 'No number'} <span className="num text-muted-foreground">{formatINR(d.total)}</span></span>
                    </label>
                    <span className="shrink-0 truncate text-xs text-muted-foreground">{d.source >= 0 ? files[d.source]?.file.name : 'Pasted text'}</span>
                  </div>
                  {d.dup && <p className="mb-3 flex items-center gap-2 text-sm text-brand-ink"><TriangleAlert className="size-4 shrink-0" />This number is already saved, so it's left unticked to avoid a duplicate.</p>}
                  {d.warnings.length > 0 && <p className="mb-3 flex items-start gap-2 text-sm text-brand-ink"><TriangleAlert className="mt-0.5 size-4 shrink-0" />{d.warnings.join('. ')}.</p>}
                  <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-3 [&>*]:min-w-0">
                    <Select label="Type" value={d.billType} onChange={(v) => update(d.key, { billType: v })} options={[['tax', 'Tax invoice'], ['nongst', 'Non-GST bill']]} />
                    <Text label="Invoice number" value={d.number} onChange={(v) => update(d.key, { number: v })} />
                    <Text label="Date" type="date" value={d.date} onChange={(v) => update(d.key, { date: v })} hint={d.date ? `FY ${fyStartYear(d.date)}-${String((fyStartYear(d.date) + 1) % 100).padStart(2, '0')}` : ''} />
                    <Text label="Client" value={d.clientName} onChange={(v) => update(d.key, { clientName: v })} list="client-names" />
                    <Text label="Client GSTIN" value={d.clientGstin} onChange={(v) => update(d.key, { clientGstin: v.toUpperCase() })} />
                    <Text label="Project" value={d.projectName} onChange={(v) => update(d.key, { projectName: v })} placeholder="Optional" />
                    <Money label="Amount before GST" value={d.taxable} onChange={(v) => update(d.key, { taxable: v })} />
                    {d.billType === 'tax' && <Money label="CGST" value={d.cgst} onChange={(v) => update(d.key, { cgst: v })} />}
                    {d.billType === 'tax' && <Money label="SGST" value={d.sgst} onChange={(v) => update(d.key, { sgst: v })} />}
                    {d.billType === 'tax' && <Money label="IGST" value={d.igst} onChange={(v) => update(d.key, { igst: v })} />}
                    <Money label="Total" value={d.total} onChange={(v) => update(d.key, { total: v })} />
                    <Money label="Already received" hint="Leave 0 if not paid" value={d.received} onChange={(v) => update(d.key, { received: v })} />
                  </div>
                  <div className="flex flex-wrap gap-1">
                    <Btn kind="ghost" size="sm" icon={CheckCheck} onClick={() => update(d.key, { received: d.total })}>Mark fully paid</Btn>
                    <Btn kind="ghost" size="sm" icon={Equal} onClick={() => update(d.key, { total: d.taxable + d.cgst + d.sgst + d.igst })}>Total = amount + GST</Btn>
                    <Btn kind="danger" size="sm" icon={Trash2} onClick={() => setDrafts((ds) => ds.filter((x) => x.key !== d.key))}>Remove</Btn>
                  </div>
                  {d.text && (
                    <details className="mt-2">
                      <summary className="cursor-pointer text-xs text-muted-foreground hover:text-foreground">Text found in the file</summary>
                      <pre className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap rounded-lg bg-muted p-3 font-sans text-xs">{d.text}</pre>
                    </details>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
          <div className="mt-5 flex flex-wrap gap-2">
            <Btn kind="primary" big onClick={saveAll} disabled={!!busy}>Save {included.length} bill{included.length === 1 ? '' : 's'}</Btn>
            <Btn kind="ghost" big icon={Plus} onClick={() => setDrafts((ds) => [...ds, makeDraft({ source: -1 })])}>Add a row by hand</Btn>
            <Btn kind="ghost" big icon={RotateCcw} onClick={() => { setDrafts([]); setFiles([]); }}>Start over</Btn>
          </div>
        </>
      )}
      <p className="mt-8 text-sm text-muted-foreground">Handover papers, agreements or other files that are not bills? Add them under Documents on the client's page, where they stay searchable.</p>
    </Page>
  );
}
