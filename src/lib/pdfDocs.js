// pdfmake document definitions (pure functions – no browser code), so they can be tested in Node.
import { formatINR, amountInWords } from './money.js';
import { stateName } from './gst.js';
import { formatDate } from './fy.js';
import { byId, paidOnInvoice } from './model.js';

const INK = '#1f2328';
const MUTED = '#5c6370';
const LINE = '#d0d4da';

const money = (p) => formatINR(p, { symbol: false });

const TITLES = { tax: 'TAX INVOICE', proforma: 'PROFORMA INVOICE', nongst: 'INVOICE' };

function firmBlock(b, showGst) {
  const lines = [
    { text: b.name || '', style: 'firm' },
    b.tagline ? { text: b.tagline, color: MUTED, margin: [0, 0, 0, 4] } : null,
    b.address ? { text: b.address, color: MUTED } : null,
    [b.phone, b.email, b.website].some(Boolean) ? { text: [b.phone, b.email, b.website].filter(Boolean).join('  ·  '), color: MUTED } : null,
    showGst && b.gstin ? { text: [{ text: 'GSTIN: ', bold: true }, b.gstin, b.stateCode ? `   State: ${stateName(b.stateCode)} (${b.stateCode})` : ''], margin: [0, 4, 0, 0] } : null,
    b.pan ? { text: [{ text: 'PAN: ', bold: true }, b.pan] } : null,
  ].filter(Boolean);
  return lines;
}

function kv(label, value) {
  return { columns: [{ text: label, color: MUTED, width: 85 }, { text: value || '—', bold: true }], margin: [0, 1, 0, 1] };
}

/** Build the pdfmake definition for an invoice / proforma. */
export function invoiceDoc(inv, data) {
  const b = data.business;
  const client = byId(data.clients, inv.clientId) || { name: inv.clientName || '' };
  const project = byId(data.projects, inv.projectId);
  const isGst = inv.billType !== 'nongst';
  const t = inv.totals;
  const half = (inv.gstRate || 0) / 2;

  const header = {
    columns: [
      b.logo ? { image: b.logo, fit: [70, 70], width: 78 } : { text: '', width: 0 },
      { stack: firmBlock(b, isGst), width: '*' },
      {
        width: 190,
        stack: [
          { text: TITLES[inv.billType] || 'INVOICE', style: 'docTitle', alignment: 'right' },
          inv.billType === 'proforma'
            ? { text: 'This is not a tax invoice', alignment: 'right', color: '#b42318', bold: true, margin: [0, 2, 0, 6] }
            : { text: '', margin: [0, 0, 0, 6] },
          { columns: [{ text: 'Number', color: MUTED, alignment: 'right' }, { text: inv.number, bold: true, alignment: 'right', width: 'auto' }], columnGap: 8 },
          { columns: [{ text: 'Date', color: MUTED, alignment: 'right' }, { text: formatDate(inv.date), bold: true, alignment: 'right', width: 'auto' }], columnGap: 8 },
          isGst && inv.placeOfSupply
            ? { columns: [{ text: 'Place of supply', color: MUTED, alignment: 'right' }, { text: `${stateName(inv.placeOfSupply)} (${inv.placeOfSupply})`, bold: true, alignment: 'right', width: 'auto' }], columnGap: 8 }
            : '',
        ],
      },
    ],
    columnGap: 10,
  };

  const billTo = {
    margin: [0, 16, 0, 10],
    table: {
      widths: ['*', '*'],
      body: [[
        {
          stack: [
            { text: 'BILL TO', style: 'label' },
            { text: client.name, bold: true, fontSize: 11, margin: [0, 2, 0, 2] },
            client.address ? { text: client.address, color: MUTED } : '',
            isGst && client.gstin ? { text: [{ text: 'GSTIN: ', bold: true }, client.gstin], margin: [0, 3, 0, 0] } : '',
            client.stateCode || client.gstin ? { text: `State: ${stateName(client.stateCode || String(client.gstin).slice(0, 2))} (${client.stateCode || String(client.gstin).slice(0, 2)})`, color: MUTED } : '',
          ],
        },
        {
          stack: [
            { text: 'PROJECT', style: 'label' },
            { text: project?.name || '—', bold: true, margin: [0, 2, 0, 2] },
            project?.location ? { text: project.location, color: MUTED } : '',
            inv.reference ? { text: `Your reference: ${inv.reference}`, color: MUTED, margin: [0, 3, 0, 0] } : '',
          ],
        },
      ]],
    },
    layout: { hLineColor: LINE, vLineColor: LINE, paddingLeft: () => 8, paddingRight: () => 8, paddingTop: () => 6, paddingBottom: () => 6 },
  };

  const itemRows = (inv.items || []).map((it, idx) => [
    { text: String(idx + 1), alignment: 'center' },
    { text: it.description || '' },
    { text: it.sac || '', alignment: 'center' },
    { text: String(it.qty ?? 1), alignment: 'right' },
    { text: money(it.rate || 0), alignment: 'right' },
    { text: money(it.amount || 0), alignment: 'right' },
  ]);
  if (!itemRows.length) itemRows.push([{ text: '', colSpan: 6 }, '', '', '', '', '']);

  const items = {
    table: {
      headerRows: 1,
      widths: [22, '*', 50, 40, 75, 85],
      body: [
        [
          { text: '#', style: 'th', alignment: 'center' },
          { text: 'Description', style: 'th' },
          { text: isGst ? 'SAC' : '', style: 'th', alignment: 'center' },
          { text: 'Qty', style: 'th', alignment: 'right' },
          { text: 'Rate (₹)', style: 'th', alignment: 'right' },
          { text: 'Amount (₹)', style: 'th', alignment: 'right' },
        ],
        ...itemRows,
      ],
    },
    layout: {
      fillColor: (row) => (row === 0 ? '#f2f4f7' : null),
      hLineColor: LINE, vLineColor: () => '#ffffff', hLineWidth: (i, node) => (i === 0 || i === 1 || i === node.table.body.length ? 1 : 0.5),
      paddingTop: () => 5, paddingBottom: () => 5,
    },
  };

  const totalRows = [];
  const tr = (label, value, opts = {}) => totalRows.push([
    { text: label, alignment: 'right', color: opts.bold ? INK : MUTED, bold: !!opts.bold },
    { text: value, alignment: 'right', bold: !!opts.bold, fontSize: opts.bold ? 11 : 9.5 },
  ]);
  tr(isGst ? 'Taxable value' : 'Amount', money(t.taxable));
  if (inv.taxType === 'intra') {
    tr(`CGST @ ${half}%`, money(t.cgst));
    tr(`SGST @ ${half}%`, money(t.sgst));
  } else if (inv.taxType === 'inter') {
    tr(`IGST @ ${inv.gstRate}%`, money(t.igst));
  }
  if (t.roundOff) tr('Round off', (t.roundOff > 0 ? '+' : '') + money(t.roundOff));
  tr('Total', formatINR(t.total), { bold: true });

  const totals = {
    columns: [
      { width: '*', stack: [
        { text: 'Amount in words', style: 'label' },
        { text: amountInWords(t.total), bold: true, margin: [0, 2, 0, 0] },
        inv.notes ? { text: inv.notes, color: MUTED, margin: [0, 8, 0, 0] } : '',
      ], margin: [0, 8, 10, 0] },
      { width: 220, table: { widths: ['*', 90], body: totalRows },
        layout: { hLineWidth: (i, node) => (i === node.table.body.length - 1 ? 1 : 0), vLineWidth: () => 0, hLineColor: INK, paddingTop: () => 3, paddingBottom: () => 3 }, margin: [0, 6, 0, 0] },
    ],
  };

  const bank = b.bank || {};
  const bankLines = [
    ['Account name', bank.accountName], ['Account no.', bank.accountNumber], ['IFSC', bank.ifsc],
    ['Bank', [bank.bankName, bank.branch].filter(Boolean).join(', ')], ['UPI', bank.upi],
  ].filter(([, v]) => v);

  // UPI QR for the amount still due, so the client can scan and pay
  const due = inv.cancelled || inv.convertedTo ? 0 : Math.max(0, (t?.total || 0) - paidOnInvoice(data, inv.id));
  const upiQr = bank.upi && b.showUpiQr !== false && due > 0
    ? `upi://pay?pa=${encodeURIComponent(bank.upi)}&pn=${encodeURIComponent(bank.accountName || b.name || '')}&am=${(due / 100).toFixed(2)}&cu=INR&tn=${encodeURIComponent(`${inv.number}`)}`
    : '';

  const signImages = [];
  if (b.stamp) signImages.push({ image: b.stamp, fit: [150, 75] });
  if (b.signature) signImages.push({ image: b.signature, fit: [120, 60], margin: [b.stamp ? -30 : 0, 20, 0, 0] });

  const footer = {
    margin: [0, 18, 0, 0],
    unbreakable: true,
    columns: [
      { width: '*', stack: [
        bankLines.length ? { text: 'BANK DETAILS', style: 'label', margin: [0, 0, 0, 3] } : '',
        ...bankLines.map(([k, v]) => kv(k, v)),
        b.terms ? { text: 'Terms', style: 'label', margin: [0, 10, 0, 2] } : '',
        b.terms ? { text: b.terms, color: MUTED, fontSize: 8.5 } : '',
      ] },
      upiQr ? { width: 100, stack: [
        { qr: upiQr, fit: 84, alignment: 'center', eccLevel: 'M' },
        { text: 'Scan to pay with UPI', alignment: 'center', color: MUTED, fontSize: 7.5, margin: [0, 3, 0, 0] },
      ] } : { width: 0, text: '' },
      { width: 190, stack: [
        { text: `For ${b.name || ''}`, alignment: 'center', bold: true },
        signImages.length
          ? { columns: [{ width: '*', text: '' }, ...signImages.map((s) => ({ ...s, width: 'auto' })), { width: '*', text: '' }], margin: [0, 4, 0, 2] }
          : { text: '', margin: [0, 50, 0, 0] },
        { canvas: [{ type: 'line', x1: 20, y1: 0, x2: 170, y2: 0, lineWidth: 0.7, lineColor: MUTED }] },
        { text: 'Authorised signatory', alignment: 'center', color: MUTED, margin: [0, 3, 0, 0] },
      ] },
    ],
  };

  const note = inv.billType === 'nongst'
    ? 'This bill was issued before GST registration – no GST charged.'
    : inv.billType === 'proforma'
      ? 'Proforma invoice – for payment request only. A tax invoice will be issued when payment is received.'
      : 'This is a computer-generated invoice.';

  return {
    pageSize: 'A4',
    pageMargins: [36, 36, 36, 46],
    info: { title: `${TITLES[inv.billType]} ${inv.number}`, author: b.name },
    content: [header, billTo, items, totals, footer],
    footer: (page, pages) => ({
      columns: [{ text: note, color: MUTED, fontSize: 7.5 }, { text: `Page ${page} of ${pages}`, alignment: 'right', color: MUTED, fontSize: 7.5, width: 70 }],
      margin: [36, 14, 36, 0],
    }),
    defaultStyle: { fontSize: 9.5, color: INK, lineHeight: 1.15 },
    styles: {
      firm: { fontSize: 16, bold: true },
      docTitle: { fontSize: 15, bold: true, characterSpacing: 1 },
      label: { fontSize: 7.5, bold: true, color: MUTED, characterSpacing: 0.8 },
      th: { bold: true, fontSize: 8.5 },
    },
  };
}

/** Statement of account for one client. st = clientStatement(...) */
export function statementDoc(data, client, st, { from, to }) {
  const b = data.business;
  const body = [[
    { text: 'Date', style: 'th' }, { text: 'Details', style: 'th' }, { text: 'Invoice', style: 'th' },
    { text: 'Billed (₹)', style: 'th', alignment: 'right' }, { text: 'Paid (₹)', style: 'th', alignment: 'right' },
    { text: 'Balance (₹)', style: 'th', alignment: 'right' },
  ]];
  body.push([{ text: from ? formatDate(from) : '', color: MUTED }, { text: 'Opening balance', italics: true }, '', '', '', { text: money(st.opening), alignment: 'right' }]);
  for (const r of st.rows) {
    body.push([
      formatDate(r.date), r.details, r.ref,
      { text: r.debit ? money(r.debit) : '', alignment: 'right' },
      { text: r.credit ? money(r.credit) : '', alignment: 'right' },
      { text: money(r.balance), alignment: 'right' },
    ]);
  }
  body.push([{ text: '', colSpan: 3 }, '', '',
    { text: money(st.totalBilled), alignment: 'right', bold: true }, { text: money(st.totalPaid), alignment: 'right', bold: true },
    { text: money(st.closing), alignment: 'right', bold: true }]);

  return {
    pageSize: 'A4',
    pageMargins: [36, 36, 36, 46],
    content: [
      { columns: [
        b.logo ? { image: b.logo, fit: [56, 56], width: 64 } : { text: '', width: 0 },
        { stack: firmBlock(b, true), width: '*' },
        { width: 200, stack: [
          { text: 'STATEMENT OF ACCOUNT', style: 'docTitle', alignment: 'right' },
          { text: `${from ? formatDate(from) : 'Beginning'} to ${to ? formatDate(to) : 'today'}`, alignment: 'right', color: MUTED },
        ] },
      ], columnGap: 10 },
      { margin: [0, 16, 0, 10], stack: [
        { text: 'CLIENT', style: 'label' },
        { text: client.name, bold: true, fontSize: 11 },
        client.address ? { text: client.address, color: MUTED } : '',
        client.gstin ? { text: `GSTIN: ${client.gstin}` } : '',
      ] },
      { table: { headerRows: 1, widths: [60, '*', 80, 70, 70, 75], body },
        layout: { fillColor: (row) => (row === 0 ? '#f2f4f7' : null), hLineColor: LINE, vLineColor: () => '#ffffff', paddingTop: () => 4, paddingBottom: () => 4 } },
      { margin: [0, 14, 0, 0], columns: [
        { width: '*', text: '' },
        { width: 240, table: { widths: ['*', 100], body: [
          [{ text: st.closing >= 0 ? 'Amount due' : 'Advance with us', bold: true }, { text: formatINR(Math.abs(st.closing)), bold: true, alignment: 'right', fontSize: 12 }],
        ] }, layout: 'noBorders' },
      ] },
      st.closing > 0 ? { text: amountInWords(st.closing), color: MUTED, alignment: 'right', margin: [0, 2, 0, 0] } : '',
    ],
    footer: (page, pages) => ({ text: `Page ${page} of ${pages}`, alignment: 'right', color: MUTED, fontSize: 7.5, margin: [36, 14, 36, 0] }),
    defaultStyle: { fontSize: 9.5, color: INK, lineHeight: 1.15 },
    styles: {
      firm: { fontSize: 16, bold: true },
      docTitle: { fontSize: 14, bold: true, characterSpacing: 1 },
      label: { fontSize: 7.5, bold: true, color: MUTED, characterSpacing: 0.8 },
      th: { bold: true, fontSize: 8.5 },
    },
  };
}

/** File name like "11S-25-26-004 Mehta Builders.pdf" */
export function pdfFileName(inv, data) {
  const client = byId(data.clients, inv.clientId);
  const safe = (s) => String(s || '').replace(/[\\/:*?"<>|]+/g, '-').trim();
  return `${safe(inv.number)} ${safe(client?.name || inv.clientName)}.pdf`.replace(/\s+/g, ' ');
}
