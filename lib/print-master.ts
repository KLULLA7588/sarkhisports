import { openPrintWindow } from '@/lib/print-window';
import { todayISO, toDMY, pad, zonedParts, TIMEZONE } from '@/lib/dates';

export type McItemJson = {


  product: string;
  color?: string;
  fabric?: string;
  pattern?: string;
  note?: string;
  sizes: { size: string; qty: number; color?: string; fabric?: string }[];
  totalQty?: number;
};

export type HistoryRow = {
  id: number;
  mc_no: string;
  party_no: string | null;
  order_date: string | null;
  delivery_date: string | null;
  items_json: McItemJson[] | null;
  remarks: string | null;
  created_at: string;
};

export type PrintData = {
  mc_no: string;
  party_no: string;
  order_date: string;
  delivery_date: string;
  items_json: McItemJson[];
  remarks: string;
};

export function printMasterCopy(d: PrintData) {
  const win = openPrintWindow();
  if (!win) return;
  const now = new Date();
    const { y, m, d: day } = zonedParts(now, TIMEZONE);
  const hh = String(now.getHours()).padStart(2, '0');
  const mi = String(now.getMinutes()).padStart(2, '0');
  const totalQty = d.items_json.reduce((q, it) => q + (it.totalQty || it.sizes.reduce((x, sz) => x + sz.qty, 0)), 0);
  const rowsHtml = d.items_json
    .map((it, i) => {
      const sizes = it.sizes
        .map((sz) => `<div class="chip">${sz.size} — ${sz.qty}</div><div class="cf">${[sz.color, sz.fabric].filter(Boolean).join(' / ')}</div>`)
        .join('');
      return `<tr class="${i % 2 ? 'alt' : ''}">
        <td>${i + 1}</td>
        <td><b>${it.product}</b><div class="small">${[it.pattern, it.fabric].filter(Boolean).join(' / ')}</div>${it.note ? `<div class="note">${it.note}</div>` : ''}</td>
        <td>${sizes}</td>
        <td class="r"><b>${it.totalQty || it.sizes.reduce((x, sz) => x + sz.qty, 0)}</b></td>
      </tr>`;
    })
    .join('');
  win.document.write(`<!DOCTYPE html><html><head><title>${d.mc_no}</title><style>@page{margin:0}
    body{font-family:Arial;color:#000;margin:20px;font-size:12px}
    .hdr{text-align:center}.hdr h1{margin:0;font-size:20px}.hdr p{margin:2px 0;font-size:11px}
    .title{border:3px double #000;text-align:center;font-size:15px;font-weight:bold;padding:5px;margin:10px 0}
    .stamp{text-align:right;font-size:10px;color:#444}
    .grid{display:flex;border:1px solid #000;margin:8px 0}.grid>div{flex:1;padding:5px 8px;border-right:1px solid #000;font-size:11px}.grid>div:last-child{border-right:none}
    .lbl{font-size:8px;color:#555;text-transform:uppercase}.val{font-weight:bold;font-size:12px}
    .notebar{border:1px solid #000;padding:4px 8px;font-size:11px;margin:6px 0}
    .label{font-weight:bold;margin:8px 0 4px;font-size:12px}
    table{width:100%;border-collapse:collapse}
    th{background:#000;color:#fff;padding:4px 6px;font-size:10px;text-align:left}
    td{border:1px solid #000;padding:4px 6px;font-size:11px;vertical-align:top}
    tr.alt td{background:#f2f2f2}
    .chip{display:inline-block;border:1px solid #000;border-radius:3px;padding:1px 5px;margin:1px 2px 1px 0;font-size:10px}
    .cf{font-size:9px;color:#444;margin-bottom:2px}
    .small{font-size:9px;color:#555}.note{font-size:10px;font-style:italic;margin-top:2px}
    .r{text-align:right}
    .foot{margin-top:30px;display:flex;justify-content:space-between;font-size:11px}
    @media print{body{margin:10mm}}
  </style></head><body>
  <div class="hdr"><h1>Sarthi Sports Wear</h1><p>Ph: 9422107750 | Mob: 7620425141 | Nagpur, Maharashtra</p></div>
  <div class="title">MASTER COPY</div>
  <div class="stamp">Printed: ${pad(day, 2)}/${pad(m, 2)}/${y} ${hh}:${mi}</div>
  <div class="grid">
    <div><div class="lbl">Master Copy No.</div><div class="val">${d.mc_no}</div></div>
    <div><div class="lbl">Order Date</div><div class="val">${toDMY(d.order_date)}</div></div>
    <div><div class="lbl">Party No.</div><div class="val">${d.party_no || '—'}</div></div>
    <div><div class="lbl">Delivery Date</div><div class="val">${d.delivery_date ? toDMY(d.delivery_date) : '—'}</div></div>
    <div><div class="lbl">Remarks</div><div class="val">${d.remarks || '—'}</div></div>
  </div>
  ${d.remarks ? `<div class="notebar"><b>Note:</b> ${d.remarks}</div>` : ''}
  <div class="label">► Order Details - ${d.items_json.length} Item(s) | Total Qty: ${totalQty}</div>
  <table><thead><tr><th style="width:30px">Sr.</th><th style="width:26%">Product / Description</th><th>Size Breakup (Size — Qty | Color / Fabric)</th><th style="width:60px">Total Qty</th></tr></thead>
  <tbody>${rowsHtml}</tbody>
  <tfoot><tr><td colspan="3" style="text-align:right;font-weight:bold">GRAND TOTAL QUANTITY</td><td class="r"><b>${totalQty}</b></td></tr></tfoot></table>
  <div class="foot"><span>Authorised Signature</span><span>Sarthi Sports Wear, Nagpur</span></div>
  <script>window.onload=function(){window.focus();window.print();}</script></body></html>`);
  win.document.close();
}

export function printAllHistory(rows: HistoryRow[], totalQty: number) {
  const win = openPrintWindow();
  if (!win) return;
  const body = rows
    .map((h, i) => {
      const items = h.items_json || [];
      const prods = items
        .map((it) => `<div><b>${it.product}</b> ×${it.totalQty || it.sizes.reduce((x, s) => x + s.qty, 0)} <span class="small">${it.sizes.map((s) => `${s.size}(${s.qty})`).join(', ')}</span></div>`)
        .join('');
      const q = items.reduce((x, it) => x + (it.totalQty || it.sizes.reduce((s2, sz) => s2 + sz.qty, 0)), 0);
      return `<tr class="${i % 2 ? 'alt' : ''}"><td>${i + 1}</td><td class="b">${h.mc_no}</td><td>${toDMY(h.order_date)}</td><td>${h.delivery_date ? toDMY(h.delivery_date) : '—'}</td><td>${h.party_no || '—'}</td><td>${prods}</td><td class="r">${q}</td><td>${h.remarks || ''}</td></tr>`;
    })
    .join('');
  win.document.write(`<!DOCTYPE html><html><head><title>MC History</title><style>@page{margin:0}
    body{font-family:Arial;color:#000;margin:18px;font-size:11px}
    .hdr{display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #000;padding-bottom:6px;margin-bottom:8px}
    h1{margin:0;font-size:18px}
    .badge{border:1px solid #000;padding:2px 8px;font-size:10px;font-weight:bold}
    .stats{font-size:10px;color:#444;margin-bottom:6px}
    table{width:100%;border-collapse:collapse}
    th{background:#000;color:#fff;padding:3px 5px;font-size:9px;text-align:left}
    td{border:1px solid #000;padding:3px 5px;font-size:10px;vertical-align:top}
    tr.alt td{background:#f2f2f2}
    .b{font-weight:bold}.r{text-align:right}.small{font-size:9px;color:#555}
  </style></head><body>
  <div class="hdr"><h1>Sarthi Sports Wear — Master Copy History</h1><span class="badge">HISTORY REPORT</span></div>
  <div class="stats">${rows.length} record(s) | Total Qty: ${totalQty} | Generated ${toDMY(todayISO())}</div>
  <table><thead><tr><th>#</th><th>MC No.</th><th>Order Date</th><th>Delivery Date</th><th>Party No.</th><th>Products &amp; Sizes</th><th>Qty</th><th>Remarks</th></tr></thead>
  <tbody>${body}</tbody></table>
  <script>window.onload=function(){window.focus();window.print();}</script></body></html>`);
  win.document.close();
}