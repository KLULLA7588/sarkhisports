import { insertReceipts, listReceipts, removeReceipts } from '@/app/receipt-actions';
import { openPrintWindow } from '@/lib/print-window';
import { SHOP_NAME } from '@/lib/constants';
const SHOP_MOBILE = 'Mob: 9422107750';

export type ReceiptPayment = { mode: string; amt: string };
export type ReceiptRecord = {
  id?: number;
  receiptNo: string;
  billNo: string;
  date: string;
  dateFormatted: string;
  customer: string;
  payments: { mode: string; amt: number }[];
  amountPaid: number;
  netAmount: number;
  balance: number;
  printedAt: string;
  savedAt: string;
  savedVia: 'print' | 'done';
};

const HIST_KEY = 'ssw_receipt_history';
const MOVED_KEY = 'ssw_receipt_history_moved';

// copies old browser records to Supabase once; the browser copy is kept as a backup
async function moveOldReceipts() {
  if (localStorage.getItem(MOVED_KEY)) return;
  const old: ReceiptRecord[] = JSON.parse(localStorage.getItem(HIST_KEY) || '[]');
  for (let i = 0; i < old.length; i += 200) {
    const res = await insertReceipts(old.slice(i, i + 200));
    if (!res.ok) throw new Error(res.error);
  }
  localStorage.setItem(MOVED_KEY, '1');
}

export async function loadReceiptHistory(): Promise<ReceiptRecord[]> {
  await moveOldReceipts();
  const res = await listReceipts();
  if (!res.ok) throw new Error(res.error);
  return res.rows;
}

export async function saveReceiptRecord(rec: ReceiptRecord) {
  const res = await insertReceipts([rec]);
  if (!res.ok) throw new Error(res.error);
}

export async function deleteReceiptRecords(ids: number[]) {
  const res = await removeReceipts(ids);
  if (!res.ok) throw new Error(res.error);
}

export function printReceipt(rec: ReceiptRecord) {
  const win = openPrintWindow();
  if (!win) return;
  const rows = rec.payments
    .map((p, i) => `<tr><td class="c">${i + 1}</td><td>${p.mode}</td><td class="r">₹ ${p.amt.toFixed(2)}</td></tr>`)
    .join('');
  win.document.write(`<!DOCTYPE html><html><head><title>${rec.billNo}</title><style>
    @page{margin:0}
    *{box-sizing:border-box}
    body{font-family:Arial,sans-serif;color:#000;margin:0;padding:12mm;font-size:13px}
    .pg{border:2px solid #000;padding:20px 24px}
    .hdr{text-align:center;padding-bottom:10px;border-bottom:3px double #000}
    .hdr h1{margin:0;font-size:24px;letter-spacing:1px}
    .hdr p{margin:4px 0 0;font-size:12px}
    .title{background:#000;color:#fff;text-align:center;font-size:18px;font-weight:bold;letter-spacing:3px;padding:7px;margin:16px 0}
    .meta{display:flex;border:1px solid #000;margin-bottom:14px}
    .meta div{flex:1;padding:8px 12px}
    .meta div+div{border-left:1px solid #000}
    .l{font-size:10px;color:#444;text-transform:uppercase;letter-spacing:1px}
    .v{font-size:15px;font-weight:bold;margin-top:2px}
    table{width:100%;border-collapse:collapse}
    th{background:#000;color:#fff;padding:7px 10px;font-size:11px;text-align:left;text-transform:uppercase}
    td{border:1px solid #000;padding:9px 10px;font-size:14px}
    .c{text-align:center}.r{text-align:right}
    .tot{margin:14px 0 0 auto;width:55%}
    .tot div{display:flex;justify-content:space-between;padding:6px 10px;border:1px solid #000;border-top:none;font-size:14px}
    .tot div:first-child{border-top:1px solid #000}
    .tot .g{background:#000;color:#fff;font-weight:bold;font-size:15px}
    .sigs{display:flex;justify-content:space-between;gap:30px;margin-top:80px}
    .sig{flex:1;text-align:center;font-size:12px;border-top:1px solid #000;padding-top:6px}
  </style></head><body><div class="pg">
        <div class="hdr"><h1>${SHOP_NAME}</h1><p>Nagpur, Maharashtra</p><p>${SHOP_MOBILE}</p></div>
    <div class="title">PAYMENT RECEIPT</div>
    <div class="meta">
      <div><div class="l">Receipt No.</div><div class="v">${rec.receiptNo}</div></div>
      <div><div class="l">Bill No.</div><div class="v">${rec.billNo}</div></div>
      <div><div class="l">Date</div><div class="v">${rec.dateFormatted}</div></div>
    </div>
    <div class="meta">
      <div><div class="l">Received From</div><div class="v">${rec.customer}</div></div>
      <div><div class="l">Bill Amount</div><div class="v">₹ ${rec.netAmount.toFixed(2)}</div></div>
    </div>
    <table><thead><tr><th style="width:50px">#</th><th>Payment Mode</th><th class="r" style="width:140px">Amount</th></tr></thead><tbody>${rows}</tbody></table>
    <div class="tot">
      <div><span>Bill Amount</span><span>₹ ${rec.netAmount.toFixed(2)}</span></div>
      ${rec.balance > 0 ? `<div><span>Balance Due</span><span>₹ ${rec.balance.toFixed(2)}</span></div>` : ''}
      <div class="g"><span>TOTAL PAID</span><span>₹ ${rec.amountPaid.toFixed(2)}</span></div>
    </div>
    <div class="sigs"><div class="sig">Received By</div><div class="sig">Authorised Signatory</div></div>
  </div></body></html>`);
  win.document.close();
  setTimeout(() => {
    win.focus();
    win.print();
  }, 300);
}