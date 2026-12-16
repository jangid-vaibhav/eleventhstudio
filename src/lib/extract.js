// Gets text/rows out of uploaded files, entirely in the browser (files never go to any other server).
import { parseCsv } from './csv.js';

let pdfjsPromise;
async function pdfjs() {
  if (!pdfjsPromise) {
    pdfjsPromise = Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]).then(([lib, worker]) => {
      lib.GlobalWorkerOptions.workerSrc = worker.default;
      return lib;
    });
  }
  return pdfjsPromise;
}

/** Text of a PDF, one string per page, lines rebuilt from positions. */
export async function pdfPages(file, { ocrIfEmpty = true, onProgress } = {}) {
  const lib = await pdfjs();
  const doc = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const pages = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    const rows = new Map();
    for (const it of content.items) {
      if (!it.str?.trim()) continue;
      const y = Math.round(it.transform[5] / 3) * 3;
      if (!rows.has(y)) rows.set(y, []);
      rows.get(y).push({ x: it.transform[4], s: it.str });
    }
    let text = [...rows.entries()].sort((a, b) => b[0] - a[0])
      .map(([, items]) => items.sort((a, b) => a.x - b.x).map((i) => i.s).join(' ')).join('\n');
    if (ocrIfEmpty && text.replace(/\s/g, '').length < 20) {
      // Scanned PDF – draw the page and read it with OCR
      onProgress?.(`Reading scanned page ${p} of ${doc.numPages}…`);
      const viewport = page.getViewport({ scale: 2 });
      const canvas = document.createElement('canvas');
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      await page.render({ canvasContext: canvas.getContext('2d'), viewport, canvas }).promise;
      text = await ocr(canvas, onProgress);
    }
    pages.push(text);
  }
  return pages;
}

let ocrWorker;
/** OCR (reads text from a photo). Downloads the English language data the first time (~10 MB). */
export async function ocr(image, onProgress) {
  if (!ocrWorker) {
    onProgress?.('Getting the text reader ready (first time only)…');
    const { createWorker } = await import('tesseract.js');
    ocrWorker = await createWorker('eng');
  }
  const { data } = await ocrWorker.recognize(image);
  return data.text || '';
}

/** Rows of every sheet in an .xlsx or .csv file: [{sheet, rows}] */
export async function sheetRows(file) {
  if (/\.csv$/i.test(file.name) || file.type === 'text/csv') {
    return [{ sheet: file.name, rows: parseCsv(await file.text()) }];
  }
  const { default: readXlsxFile } = await import('read-excel-file/browser');
  const sheets = await readXlsxFile(file);
  return sheets.map((s) => ({ sheet: s.sheet, rows: s.data }));
}

export function fileKind(file) {
  const n = file.name.toLowerCase();
  if (n.endsWith('.pdf') || file.type === 'application/pdf') return 'pdf';
  if (/\.(png|jpe?g|webp|bmp|gif|heic)$/.test(n) || file.type.startsWith('image/')) return 'image';
  if (/\.(xlsx|csv)$/.test(n)) return 'sheet';
  if (n.endsWith('.xls')) return 'xls';
  if (/\.(txt|md)$/.test(n) || file.type.startsWith('text/')) return 'text';
  if (n.endsWith('.docx')) return 'docx';
  return 'other';
}

/** Best-effort plain text of any file, for searching old records. */
export async function textOf(file, onProgress) {
  const kind = fileKind(file);
  if (kind === 'pdf') return (await pdfPages(file, { onProgress })).join('\n\n');
  if (kind === 'image') { onProgress?.(`Reading text from ${file.name}…`); return ocr(file, onProgress); }
  if (kind === 'sheet') return (await sheetRows(file)).map((s) => s.rows.map((r) => r.join(' | ')).join('\n')).join('\n\n');
  if (kind === 'text') return file.text();
  if (kind === 'docx') return docxText(file);
  return '';
}

/** Text from a Word .docx (it is a zip with word/document.xml inside). */
async function docxText(file) {
  const { unzipSync, strFromU8 } = await import('fflate');
  const files = unzipSync(new Uint8Array(await file.arrayBuffer()), { filter: (f) => f.name === 'word/document.xml' });
  const xml = files['word/document.xml'] ? strFromU8(files['word/document.xml']) : '';
  return xml.replace(/<\/w:p>/g, '\n').replace(/<w:tab\/>/g, '\t').replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'");
}
