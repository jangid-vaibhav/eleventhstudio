// pdfmake document definitions (pure functions – no browser code), so they can be tested in Node.
import { formatINR, amountInWords } from './money.js';
import { stateName } from './gst.js';
import { formatDate } from './fy.js';
import { byId, paidOnInvoice } from './model.js';

// Quiet, Apple-like layout: small logo, lots of white space, hairlines instead of boxes,
// grey labels above values, one clear total. Mulish for text, Anek Latin for name, title and total.
const INK = '#1d1d1f';
const MUTED = '#6e6e73';
const LINE = '#d2d2d7';
const HAIR = '#e8e8ed';
const SOFT = '#f5f5f7';
const ALERT = '#b42318';

/** Font files (in public/fonts) – registered by whoever renders the PDF. */
export const PDF_FONTS = {
  Mulish: { normal: 'Mulish-Regular.ttf', bold: 'Mulish-Bold.ttf', italics: 'Mulish-Regular.ttf', bolditalics: 'Mulish-Bold.ttf' },
  MulishSemi: { normal: 'Mulish-SemiBold.ttf', bold: 'Mulish-Bold.ttf', italics: 'Mulish-SemiBold.ttf', bolditalics: 'Mulish-Bold.ttf' },
  Anek: { normal: 'AnekLatin-Medium.ttf', bold: 'AnekLatin-SemiBold.ttf', italics: 'AnekLatin-Medium.ttf', bolditalics: 'AnekLatin-SemiBold.ttf' },
};

const money = (p) => formatINR(p, { symbol: false });
const TITLES = { tax: 'Tax invoice', proforma: 'Proforma invoice', nongst: 'Invoice' };
const label = (text, extra = {}) => ({ text, style: 'label', ...extra });
const hr = (top = 14, bottom = 14, color = LINE) => ({ canvas: [{ type: 'line', x1: 0, y1: 0, x2: 499, y2: 0, lineWidth: 0.6, lineColor: color }], margin: [0, top, 0, bottom] });
const stateText = (code) => (code ? `${stateName(code)} (${code})` : '');

/** Logo + business name on the left, document title on the right. */
function topRow(b, title, sub) {
  const nameBlock = { stack: [
    { text: b.name || '', style: 'firm' },
    b.tagline ? { text: b.tagline, color: MUTED, margin: [0, 1, 0, 0] } : '',
  ], width: '*' };
  return {
    columns: [
      b.logo ? { image: b.logo, fit: [34, 34], width: 42, margin: [0, 0, 0, 0] } : { text: '', width: 0 },
      nameBlock,
      { width: 'auto', stack: [
        { text: title, style: 'docTitle', alignment: 'right' },
        sub || '',
      ] },
    ],
    columnGap: 0,
  };
}

/** Labelled values in a row: [[label, value], …] */
function metaRow(pairs) {
  return {
    columns: pairs.filter(Boolean).map(([l, v]) => ({ width: '*', stack: [label(l), { text: v || '—', margin: [0, 2, 0, 0] }] })),
    columnGap: 16,
  };
}

function fromBlock(b, showGst) {
  return [
    label('From'),
    { text: b.name || '', bold: true, margin: [0, 2, 0, 1] },
    b.address ? { text: b.address, color: MUTED } : '',
    [b.phone, b.email].some(Boolean) ? { text: [b.phone, b.email].filter(Boolean).join('   '), color: MUTED } : '',
    showGst && b.gstin ? { text: `GSTIN ${b.gstin}`, margin: [0, 3, 0, 0] } : '',
    b.pan ? { text: `PAN ${b.pan}`, color: showGst && b.gstin ? INK : MUTED } : '',
  ];
}

/** Build the pdfmake definition for an invoice / proforma. */
export function invoiceDoc(inv, data) {
  return tidy(buildInvoice(inv, data));
}

function buildInvoice(inv, data) {
  const b = data.business;
  const client = byId(data.clients, inv.clientId) || { name: inv.clientName || '' };
  const project = byId(data.projects, inv.projectId);
  const isGst = inv.billType !== 'nongst';
  const t = inv.totals;
  const half = (inv.gstRate || 0) / 2;
  const clientState = client.stateCode || (client.gstin ? String(client.gstin).slice(0, 2) : '');

  const header = topRow(b, TITLES[inv.billType] || 'Invoice',
    inv.billType === 'proforma' ? { text: 'Not a tax invoice', color: ALERT, alignment: 'right', margin: [0, 2, 0, 0], fontSize: 8.5 } : null);

  const due = inv.cancelled || inv.convertedTo ? 0 : Math.max(0, (t?.total || 0) - paidOnInvoice(data, inv.id));
  const meta = metaRow([
    [inv.billType === 'proforma' ? 'Proforma number' : 'Invoice number', inv.number],
    ['Date', formatDate(inv.date)],
    isGst && inv.placeOfSupply ? ['Place of supply', stateText(inv.placeOfSupply)] : null,
    ['Amount due', due === 0 && paidOnInvoice(data, inv.id) > 0 && !inv.cancelled ? 'Paid in full' : formatINR(due)],
  ]);

  const parties = {
    columns: [
      { width: '*', stack: [
        label('Billed to'),
        { text: client.name, bold: true, margin: [0, 2, 0, 1] },
        client.address ? { text: client.address, color: MUTED } : '',
        isGst && client.gstin ? { text: `GSTIN ${client.gstin}`, margin: [0, 3, 0, 0] } : '',
        clientState ? { text: `State ${stateText(clientState)}`, color: MUTED } : '',
        project?.name ? { stack: [label('Project', { margin: [0, 10, 0, 0] }), { text: [project.name, project.location ? { text: `, ${project.location}`, color: MUTED } : ''], margin: [0, 2, 0, 0] }] } : '',
        inv.reference ? { text: `Your reference: ${inv.reference}`, color: MUTED, margin: [0, 4, 0, 0] } : '',
      ] },
      { width: '*', stack: fromBlock(b, isGst) },
    ],
    columnGap: 24,
  };

  const th = (text, alignment = 'left') => ({ text, style: 'th', alignment });
  const rows = (inv.items || []).map((it) => [
    { text: it.description || '', margin: [0, 0, 8, 0] },
    { text: isGst ? it.sac || '' : '', color: MUTED },
    { text: String(it.qty ?? 1), alignment: 'right' },
    { text: money(it.rate || 0), alignment: 'right' },
    { text: money(it.amount || 0), alignment: 'right' },
  ]);
  if (!rows.length) rows.push([{ text: '', colSpan: 5 }, '', '', '', '']);
  const items = {
    table: {
      headerRows: 1,
      widths: ['*', 46, 30, 72, 80],
      body: [[th('Description'), th(isGst ? 'SAC' : ''), th('Qty', 'right'), th('Rate', 'right'), th('Amount (₹)', 'right')], ...rows],
    },
    layout: {
      hLineWidth: (i, node) => (i === 0 ? 0 : i === 1 || i === node.table.body.length ? 0.6 : 0.5),
      hLineColor: (i, node) => (i === 1 || i === node.table.body.length ? LINE : HAIR),
      vLineWidth: () => 0,
      paddingLeft: (i) => (i === 0 ? 0 : 6), paddingRight: (i, node) => (i === node.table.widths.length - 1 ? 0 : 6),
      paddingTop: (i) => (i === 0 ? 0 : 7), paddingBottom: (i) => (i === 0 ? 6 : 7),
    },
  };

  const sumRows = [];
  const sr = (l, v) => sumRows.push([{ text: l, color: MUTED }, { text: v, alignment: 'right' }]);
  sr(isGst ? 'Taxable value' : 'Subtotal', money(t.taxable));
  if (inv.taxType === 'intra') { sr(`CGST ${half}%`, money(t.cgst)); sr(`SGST ${half}%`, money(t.sgst)); }
  else if (inv.taxType === 'inter') sr(`IGST ${inv.gstRate}%`, money(t.igst));
  if (t.roundOff) sr('Round off', (t.roundOff > 0 ? '+' : '') + money(t.roundOff));

  const totals = {
    margin: [0, 10, 0, 0],
    columns: [
      { width: '*', stack: [label('Amount in words'), { text: amountInWords(t.total), margin: [0, 2, 24, 0] }], margin: [0, 4, 0, 0] },
      { width: 210, stack: [
        { table: { widths: ['*', 'auto'], body: sumRows }, layout: { defaultBorder: false, paddingLeft: () => 0, paddingRight: () => 0, paddingTop: () => 2, paddingBottom: () => 2 } },
        { canvas: [{ type: 'line', x1: 0, y1: 0, x2: 210, y2: 0, lineWidth: 0.6, lineColor: LINE }], margin: [0, 6, 0, 6] },
        { columns: [{ text: 'Total', style: 'totalLabel' }, { text: formatINR(t.total), style: 'total', alignment: 'right', width: 'auto' }] },
      ] },
    ],
  };

  // Payment details on a soft panel, with a UPI QR for the amount still due
  const bank = b.bank || {};
  const bankLines = [
    ['Account name', bank.accountName], ['Account number', bank.accountNumber], ['IFSC', bank.ifsc],
    ['Bank', [bank.bankName, bank.branch].filter(Boolean).join(', ')], ['UPI', bank.upi],
  ].filter(([, v]) => v);
  const upiQr = bank.upi && b.showUpiQr !== false && due > 0
    ? `upi://pay?pa=${encodeURIComponent(bank.upi)}&pn=${encodeURIComponent(bank.accountName || b.name || '')}&am=${(due / 100).toFixed(2)}&cu=INR&tn=${encodeURIComponent(`${inv.number}`)}`
    : '';
  const payPanel = bankLines.length ? {
    margin: [0, 18, 0, 0],
    unbreakable: true,
    table: { widths: ['*'], body: [[{
      columns: [
        { width: '*', stack: [
          { text: 'How to pay', bold: true, margin: [0, 0, 0, 6] },
          { table: { widths: [86, '*'], body: bankLines.map(([k, v]) => [{ text: k, color: MUTED }, { text: v }]) },
            layout: { defaultBorder: false, paddingLeft: () => 0, paddingRight: () => 0, paddingTop: () => 1.5, paddingBottom: () => 1.5 } },
        ] },
        upiQr ? { width: 92, stack: [
          { qr: upiQr, fit: 80, alignment: 'center', eccLevel: 'M', foreground: INK, background: SOFT },
          { text: 'Scan to pay', alignment: 'center', color: MUTED, fontSize: 7.5, margin: [0, 3, 0, 0] },
        ] } : { width: 0, text: '' },
      ],
    }]] },
    layout: { defaultBorder: false, fillColor: () => SOFT, paddingLeft: () => 14, paddingRight: () => 14, paddingTop: () => 10, paddingBottom: () => 10 },
  } : '';

  const signImages = [];
  if (b.stamp) signImages.push({ image: b.stamp, fit: [130, 62] });
  if (b.signature) signImages.push({ image: b.signature, fit: [110, 52], margin: [b.stamp ? -30 : 0, 18, 0, 0] });
  const sign = {
    margin: [0, 16, 0, 0],
    unbreakable: true,
    columns: [
      { width: '*', stack: [
        b.terms ? label('Terms') : '',
        b.terms ? { text: b.terms, color: MUTED, fontSize: 8.5, margin: [0, 2, 24, 0] } : '',
      ] },
      { width: 180, stack: [
        { text: `For ${b.name || ''}`, alignment: 'center' },
        signImages.length
          ? { columns: [{ width: '*', text: '' }, ...signImages.map((x) => ({ ...x, width: 'auto' })), { width: '*', text: '' }], margin: [0, 4, 0, 2] }
          : { text: '', margin: [0, 44, 0, 0] },
        { canvas: [{ type: 'line', x1: 15, y1: 0, x2: 165, y2: 0, lineWidth: 0.6, lineColor: LINE }] },
        { text: 'Authorised signatory', alignment: 'center', color: MUTED, fontSize: 8.5, margin: [0, 3, 0, 0] },
      ] },
    ],
  };

  const note = inv.billType === 'nongst'
    ? 'Issued before GST registration. No GST charged.'
    : inv.billType === 'proforma'
      ? 'Proforma invoice: a request for payment. The tax invoice is issued when payment is received.'
      : 'This is a computer-generated invoice.';

  return {
    pageSize: 'A4',
    pageMargins: [48, 44, 48, 52],
    info: { title: `${TITLES[inv.billType]} ${inv.number}`, author: b.name },
    content: [
      header, hr(16, 14), meta, hr(14, 14, HAIR), parties,
      { text: '', margin: [0, 18, 0, 0] }, items, totals,
      inv.notes ? { text: inv.notes, color: MUTED, margin: [0, 14, 0, 0] } : '',
      payPanel, sign,
    ],
    footer: (page, pages) => ({
      columns: [{ text: note, color: MUTED, fontSize: 7.5 }, { text: pages > 1 ? `Page ${page} of ${pages}` : '', alignment: 'right', color: MUTED, fontSize: 7.5, width: 70 }],
      margin: [48, 18, 48, 0],
    }),
    defaultStyle: STYLE,
    styles: STYLES,
  };
}

/** Drop empty placeholders ('' / null) from stacks and content, so missing details leave no blank lines. */
function tidy(node) {
  if (Array.isArray(node)) return node.map(tidy);
  if (!node || typeof node !== 'object') return node;
  const out = { ...node };
  for (const k of Object.keys(out)) {
    if ((k === 'stack' || k === 'content') && Array.isArray(out[k])) out[k] = out[k].filter((x) => x !== '' && x != null).map(tidy);
    else if (k === 'columns' && Array.isArray(out[k])) out[k] = out[k].map(tidy);
    else if (k === 'table' && out[k]?.body) out[k] = { ...out[k], body: out[k].body.map((row) => row.map(tidy)) };
  }
  return out;
}

const STYLE = { font: 'Mulish', fontSize: 9.5, color: INK, lineHeight: 1.2 };
const STYLES = {
  firm: { font: 'Anek', fontSize: 15, bold: true, lineHeight: 1.05 },
  docTitle: { font: 'Anek', fontSize: 20, color: INK, lineHeight: 1.05 },
  label: { font: 'MulishSemi', fontSize: 7.5, color: MUTED },
  th: { font: 'MulishSemi', fontSize: 8, color: MUTED },
  totalLabel: { font: 'Anek', fontSize: 13, bold: true },
  total: { font: 'Anek', fontSize: 17, bold: true },
};

/** Statement of account for one client. st = clientStatement(...) */
export function statementDoc(data, client, st, range) {
  return tidy(buildStatement(data, client, st, range));
}

function buildStatement(data, client, st, { from, to }) {
  const b = data.business;
  const th = (text, alignment = 'left') => ({ text, style: 'th', alignment });
  const body = [[th('Date'), th('Details'), th('Invoice'), th('Billed', 'right'), th('Paid', 'right'), th('Balance', 'right')]];
  body.push([{ text: from ? formatDate(from) : '', color: MUTED }, { text: 'Opening balance', color: MUTED }, '', '', '', { text: money(st.opening), alignment: 'right' }]);
  for (const r of st.rows) {
    body.push([
      formatDate(r.date), r.details, { text: r.ref, color: MUTED },
      { text: r.debit ? money(r.debit) : '', alignment: 'right' },
      { text: r.credit ? money(r.credit) : '', alignment: 'right' },
      { text: money(r.balance), alignment: 'right' },
    ]);
  }
  body.push([{ text: 'Total', bold: true, colSpan: 3 }, '', '',
    { text: money(st.totalBilled), alignment: 'right', bold: true }, { text: money(st.totalPaid), alignment: 'right', bold: true },
    { text: money(st.closing), alignment: 'right', bold: true }]);

  return {
    pageSize: 'A4',
    pageMargins: [48, 44, 48, 52],
    content: [
      topRow(b, 'Statement of account', { text: `${from ? formatDate(from) : 'From the start'} to ${to ? formatDate(to) : 'today'}`, color: MUTED, alignment: 'right', margin: [0, 2, 0, 0] }),
      hr(18, 16),
      { columns: [
        { width: '*', stack: [label('Client'), { text: client.name, bold: true, margin: [0, 2, 0, 1] },
          client.address ? { text: client.address, color: MUTED } : '', client.gstin ? { text: `GSTIN ${client.gstin}`, margin: [0, 3, 0, 0] } : ''] },
        { width: '*', stack: fromBlock(b, true) },
      ], columnGap: 24 },
      { text: '', margin: [0, 22, 0, 0] },
      { table: { headerRows: 1, widths: [62, '*', 78, 66, 66, 72], body },
        layout: {
          hLineWidth: (i, node) => (i === 0 ? 0 : i === 1 || i >= node.table.body.length - 1 ? 0.6 : 0.5),
          hLineColor: (i, node) => (i === 1 || i >= node.table.body.length - 1 ? LINE : HAIR),
          vLineWidth: () => 0,
          paddingLeft: (i) => (i === 0 ? 0 : 6), paddingRight: (i, node) => (i === node.table.widths.length - 1 ? 0 : 6),
          paddingTop: (i) => (i === 0 ? 0 : 6), paddingBottom: (i) => (i === 0 ? 6 : 6),
        } },
      { margin: [0, 16, 0, 0], columns: [
        { width: '*', text: '' },
        { width: 240, columns: [{ text: st.closing >= 0 ? 'Amount due' : 'Advance with us', style: 'totalLabel' }, { text: formatINR(Math.abs(st.closing)), style: 'total', alignment: 'right', width: 'auto' }] },
      ] },
      st.closing > 0 ? { text: amountInWords(st.closing), color: MUTED, alignment: 'right', margin: [0, 4, 0, 0] } : '',
    ],
    footer: (page, pages) => ({ text: `Page ${page} of ${pages}`, alignment: 'right', color: MUTED, fontSize: 7.5, margin: [48, 18, 48, 0] }),
    defaultStyle: STYLE,
    styles: STYLES,
  };
}

/** File name like "11S-25-26-004 Mehta Builders.pdf" */
export function pdfFileName(inv, data) {
  const client = byId(data.clients, inv.clientId);
  const safe = (s) => String(s || '').replace(/[\\/:*?"<>|]+/g, '-').trim();
  return `${safe(inv.number)} ${safe(client?.name || inv.clientName)}.pdf`.replace(/\s+/g, ' ');
}
