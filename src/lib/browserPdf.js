// Builds PDFs in the browser. pdfmake is loaded only when first needed (keeps the app fast).
let pdfMakePromise;
function loadPdfMake() {
  if (!pdfMakePromise) {
    pdfMakePromise = Promise.all([import('pdfmake/build/pdfmake'), import('pdfmake/build/vfs_fonts')]).then(([pm, fonts]) => {
      const pdfMake = pm.default || pm;
      const vfs = fonts.default || fonts;
      pdfMake.addVirtualFileSystem(vfs.pdfMake?.vfs || vfs.vfs || vfs);
      return pdfMake;
    });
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
