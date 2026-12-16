// Builds PDFs in the browser. pdfmake and the fonts (Mulish, Anek Latin from public/fonts)
// are loaded only when the first PDF is made, which keeps the app fast.
import { PDF_FONTS } from './pdfDocs.js';

let pdfMakePromise;
function toBase64(buf) {
  let bin = '';
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
function loadPdfMake() {
  if (!pdfMakePromise) {
    pdfMakePromise = (async () => {
      const pm = await import('pdfmake/build/pdfmake');
      const pdfMake = pm.default || pm;
      const files = [...new Set(Object.values(PDF_FONTS).flatMap((f) => Object.values(f)))];
      const vfs = {};
      await Promise.all(files.map(async (f) => {
        const res = await fetch(new URL(`fonts/${f}`, document.baseURI));
        if (!res.ok) throw new Error(`Could not load the font ${f}`);
        vfs[f] = toBase64(await res.arrayBuffer());
      }));
      pdfMake.addVirtualFileSystem(vfs);
      pdfMake.setFonts(PDF_FONTS);
      return pdfMake;
    })().catch((e) => { pdfMakePromise = null; throw e; });
  }
  return pdfMakePromise;
}

export async function pdfBlob(docDefinition) {
  const pdfMake = await loadPdfMake();
  return pdfMake.createPdf(docDefinition).getBlob();
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export function downloadText(text, filename, type = 'text/csv') {
  // BOM so Excel opens ₹ and Indian names correctly
  downloadBlob(new Blob(['﻿' + text], { type: `${type};charset=utf-8` }), filename);
}

export function openBlob(blob) {
  const url = URL.createObjectURL(blob);
  window.open(url, '_blank', 'noopener');
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/** Share a file with the phone's share sheet (WhatsApp, Mail…). Returns false if the device can't. */
export async function shareFile(blob, filename, title) {
  const file = new File([blob], filename, { type: blob.type || 'application/pdf' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title }); } catch (e) { if (e.name !== 'AbortError') throw e; }
    return true;
  }
  return false;
}

/** wa.me link; Indian 10-digit numbers get +91. */
export function whatsappLink(phone, text) {
  let d = String(phone || '').replace(/\D/g, '');
  if (d.length === 10) d = '91' + d;
  if (d.length === 11 && d.startsWith('0')) d = '91' + d.slice(1);
  return `https://wa.me/${d}?text=${encodeURIComponent(text)}`;
}
