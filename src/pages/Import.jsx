import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '../lib/store.jsx';
import { live, newId, nowIso, isDuplicateNumber } from '../lib/model.js';
import { parseInvoiceText, draftsFromSheet, makeDraft, draftWarnings } from '../lib/importParse.js';
import { pdfPages, ocr, sheetRows, fileKind } from '../lib/extract.js';
import { stateFromGstin, normaliseGstin } from '../lib/gst.js';
import { formatINR } from '../lib/money.js';
import { fyStartYear } from '../lib/fy.js';
import { Page, Btn, DropZone, Text, Money, Select, Area, toast } from '../components/ui.jsx';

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
          toast(`${file.name}: this file type can't be read here. Add it under Old records instead.`, true);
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
      out.records.push({ id: rid, title: f.file.name, kind: 'Old invoice book / register', year: yr, text: f.text.slice(0, 200000), files: [entry], notes: 'Uploaded with “Import old bills”.', createdAt: ts });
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
    <Page title="Import old bills">
      {done && (
        <div className="notice">
          <span>Saved {done.bills} bill{done.bills === 1 ? '' : 's'}{done.clients ? `, ${done.clients} new client${done.clients === 1 ? '' : 's'}` : ''}{done.payments ? `, ${done.payments} payment${done.payments === 1 ? '' : 's'}` : ''}. Originals are kept under Old records.</span>
          <Btn to="/bills">See bills</Btn>
        </div>
      )}
      <p className="muted">Upload old invoices – PDFs, photos, or an Excel/CSV list. You check every row before anything is saved. Original invoice numbers are kept.</p>
      <DropZone onFiles={readFiles} accept=".pdf,.png,.jpg,.jpeg,.webp,.xlsx,.csv,image/*,application/pdf">
        <strong>Drop files here, or tap to choose</strong>
        PDF · photo · Excel (.xlsx) · CSV
      </DropZone>
      {busy && <p className="notice" role="status">{busy}</p>}
      <details style={{ margin: '1rem 0' }}>
        <summary className="muted">Or paste the text of a bill</summary>
        <Area label="" rows={5} value={pasted} onChange={setPasted} placeholder="Paste invoice text here" />
        <Btn onClick={fromPaste}>Read this text</Btn>
      </details>

      {drafts.length > 0 && (
        <>
          <h3>Check each bill ({included.length} of {drafts.length} ticked)</h3>
          <datalist id="client-names">{clientNames.map((n) => <option key={n} value={n} />)}</datalist>
          {drafts.map((d) => (
            <div key={d.key} className={`review ${d.include ? '' : 'off'}`}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
                <label className="check"><input type="checkbox" checked={d.include} onChange={(e) => update(d.key, { include: e.target.checked })} /> <strong>{d.number || 'No number'} · {formatINR(d.total)}</strong></label>
                <span className="small muted">{d.source >= 0 ? files[d.source]?.file.name : 'Pasted text'}</span>
              </div>
              {d.dup && <div className="warns">This invoice number is already saved – left unticked so it isn't added twice.</div>}
              {d.warnings.length > 0 && <div className="warns">⚠ {d.warnings.join(' · ')}</div>}
              <div className="grid3">
                <Select label="Type" value={d.billType} onChange={(v) => update(d.key, { billType: v })} options={[['tax', 'Tax invoice'], ['nongst', 'Non-GST bill']]} />
                <Text label="Invoice number" value={d.number} onChange={(v) => update(d.key, { number: v })} />
                <Text label="Date" type="date" value={d.date} onChange={(v) => update(d.key, { date: v })} hint={d.date ? `FY ${fyStartYear(d.date)}-${String((fyStartYear(d.date) + 1) % 100).padStart(2, '0')}` : ''} />
              </div>
              <div className="grid3">
                <Text label="Client" value={d.clientName} onChange={(v) => update(d.key, { clientName: v })} list="client-names" />
                <Text label="Client GSTIN" value={d.clientGstin} onChange={(v) => update(d.key, { clientGstin: v.toUpperCase() })} />
                <Text label="Project (optional)" value={d.projectName} onChange={(v) => update(d.key, { projectName: v })} />
              </div>
              <div className="grid3">
                <Money label="Amount before GST" value={d.taxable} onChange={(v) => update(d.key, { taxable: v })} />
                {d.billType === 'tax' && <Money label="CGST" value={d.cgst} onChange={(v) => update(d.key, { cgst: v })} />}
                {d.billType === 'tax' && <Money label="SGST" value={d.sgst} onChange={(v) => update(d.key, { sgst: v })} />}
                {d.billType === 'tax' && <Money label="IGST" value={d.igst} onChange={(v) => update(d.key, { igst: v })} />}
                <Money label="Total" value={d.total} onChange={(v) => update(d.key, { total: v })} />
                <Money label="Already received" hint="Leave 0 if not paid" value={d.received} onChange={(v) => update(d.key, { received: v })} />
              </div>
              <div style={{ display: 'flex', gap: '.5rem', flexWrap: 'wrap' }}>
                <Btn kind="ghost" onClick={() => update(d.key, { received: d.total })}>Mark fully paid</Btn>
                <Btn kind="ghost" onClick={() => update(d.key, { total: d.taxable + d.cgst + d.sgst + d.igst })}>Total = amount + GST</Btn>
                <Btn kind="ghost" className="btn-danger" onClick={() => setDrafts((ds) => ds.filter((x) => x.key !== d.key))}>Remove</Btn>
              </div>
              {d.text && <details><summary className="small muted">Text found in the file</summary><div className="pre">{d.text}</div></details>}
            </div>
          ))}
          <div className="actions">
            <Btn kind="primary" className="btn-big" onClick={saveAll} disabled={!!busy}>Save {included.length} bill{included.length === 1 ? '' : 's'}</Btn>
            <Btn kind="ghost" onClick={() => setDrafts((ds) => [...ds, makeDraft({ source: -1 })])}>+ Add a row by hand</Btn>
            <Btn kind="ghost" onClick={() => { setDrafts([]); setFiles([]); }}>Start over</Btn>
          </div>
        </>
      )}
      <p className="small muted">Have project notes, handover papers or other old files? Put them in <Link to="/records">Old records</Link> – they become searchable.</p>
    </Page>
  );
}
