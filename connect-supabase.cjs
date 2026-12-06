// Run from the main project folder:  node connect-supabase.cjs
const fs = require('fs');
const path = require('path');

const files = ['lib/supabase-server.ts', 'lib/receipt.ts', 'app/receipt/page.tsx', 'app/receipt-history/page.tsx'];
const src = {};
const eol = {};
for (const f of files) {
  if (!fs.existsSync(f)) stop(`File not found: ${f}. Run this in the main project folder.`);
  const t = fs.readFileSync(f, 'utf8');
  eol[f] = t.includes('\r\n') ? '\r\n' : '\n';
  src[f] = t.replace(/\r\n/g, '\n');
}
if (fs.existsSync('app/receipt-actions.ts')) stop('This script has already been run.');

function stop(msg) { console.error('STOPPED, nothing was changed. ' + msg); process.exit(1); }
function swap(f, find, put) {
  const found = typeof find === 'string' ? src[f].includes(find) : find.test(src[f]);
  if (!found) stop(`${f} looks different from the copy that was shared (missing: ${find}).`);
  src[f] = src[f].replace(find, () => put);
}

// 1. every page uses the same Supabase project
let f = 'lib/supabase-server.ts';
swap(f, 'process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL', 'process.env.SUPABASE_URL');
swap(f, /process\.env\.SUPABASE_SERVICE_ROLE_KEY \|\| process\.env\.NEXT_PUBLIC_SUPABASE_ANON_KEY/, 'process.env.SUPABASE_SECRET_KEY');

// 2. receipt storage moves from the browser to Supabase
f = 'lib/receipt.ts';
swap(f, 'export type ReceiptRecord = {', 'export type ReceiptRecord = {\n  id?: number;');
swap(f, /const HIST_KEY = [\s\S]*?(?=export function printReceipt)/, `const HIST_KEY = 'ssw_receipt_history';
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

`);
src[f] = "import { insertReceipts, listReceipts, removeReceipts } from '@/app/receipt-actions';\n" + src[f];

// 3. receipt page
f = 'app/receipt/page.tsx';
const saveFailed = "await dialog.alert('NOT SAVED', e instanceof Error ? e.message : 'Save failed', 'warn');";
swap(f, `    saveReceiptRecord(rec);
    printReceipt(rec);
`, `    printReceipt(rec);
    try {
      await saveReceiptRecord(rec);
    } catch (e) {
      ${saveFailed}
    }
`);
swap(f, `    saveReceiptRecord(rec);
    const modes`, `    try {
      await saveReceiptRecord(rec);
    } catch (e) {
      ${saveFailed}
      return;
    }
    const modes`);

// 4. receipt history page
f = 'app/receipt-history/page.tsx';
swap(f, 'import { loadReceiptHistory, printReceipt,', 'import { loadReceiptHistory, deleteReceiptRecords, printReceipt,');
swap(f, '    setRows(loadReceiptHistory());\n', `    loadReceiptHistory()
      .then(setRows)
      .catch((e) => dialog.alert('COULD NOT LOAD', e.message, 'warn'));
`);
swap(f, /  const delOne = async [\s\S]*?(?=  const reprint)/, `  const removeRows = async (list: ReceiptRecord[]) => {
    try {
      await deleteReceiptRecords(list.map((r) => r.id!));
      setRows(await loadReceiptHistory());
      setSelected(new Set());
    } catch (e) {
      await dialog.alert('NOT DELETED', e instanceof Error ? e.message : 'Delete failed', 'warn');
    }
  };

  const delOne = async (idx: number) => {
    const ok = await dialog.confirm('Delete', 'Delete this receipt record? This cannot be undone.', 'Delete');
    if (!ok) return;
    await removeRows([rows[idx]]);
  };

  const delSelected = async () => {
    if (!selected.size) return;
    const ok = await dialog.confirm('Delete Selected', \`Delete \${selected.size} receipt(s)? This cannot be undone.\`, 'Delete');
    if (!ok) return;
    await removeRows(rows.filter((_, i) => selected.has(i)));
  };

  const clearAll = async () => {
    const ok = await dialog.confirm('Clear All History', 'Delete ALL receipt history? This cannot be undone.', 'Delete All');
    if (!ok) return;
    await removeRows(rows);
  };

`);

const actions = `'use server';

import { getSupabaseAdmin } from '@/lib/supabase-server';
import type { ReceiptRecord } from '@/lib/receipt';

const fail = (e: unknown) => ({ ok: false as const, error: e instanceof Error ? e.message : 'Database error' });

export async function insertReceipts(recs: ReceiptRecord[]) {
  try {
    const payload = recs.map((r) => ({
      receipt_no: r.receiptNo,
      bill_no: r.billNo,
      date: r.date,
      date_formatted: r.dateFormatted,
      customer: r.customer,
      payments: r.payments,
      amount_paid: r.amountPaid,
      net_amount: r.netAmount,
      balance: r.balance,
      printed_at: r.printedAt,
      saved_at: r.savedAt,
      saved_via: r.savedVia,
    }));
    const { error } = await getSupabaseAdmin()
      .from('receipts')
      .upsert(payload, { onConflict: 'saved_at,bill_no', ignoreDuplicates: true });
    if (error) return { ok: false as const, error: error.message };
    return { ok: true as const };
  } catch (e) {
    return fail(e);
  }
}

export async function listReceipts() {
  try {
    const db = getSupabaseAdmin();
    const rows: ReceiptRecord[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await db
        .from('receipts')
        .select('*')
        .order('saved_at', { ascending: false })
        .order('id', { ascending: false })
        .range(from, from + 999);
      if (error) return { ok: false as const, error: error.message };
      for (const r of data) {
        rows.push({
          id: r.id,
          receiptNo: r.receipt_no,
          billNo: r.bill_no,
          date: r.date,
          dateFormatted: r.date_formatted,
          customer: r.customer,
          payments: r.payments.map((p: { mode: string; amt: number }) => ({ mode: p.mode, amt: Number(p.amt) })),
          amountPaid: Number(r.amount_paid),
          netAmount: Number(r.net_amount),
          balance: Number(r.balance),
          printedAt: r.printed_at,
          savedAt: r.saved_at,
          savedVia: r.saved_via,
        });
      }
      if (data.length < 1000) break;
    }
    return { ok: true as const, rows };
  } catch (e) {
    return fail(e);
  }
}

export async function removeReceipts(ids: number[]) {
  try {
    const db = getSupabaseAdmin();
    for (let i = 0; i < ids.length; i += 200) {
      const { error } = await db.from('receipts').delete().in('id', ids.slice(i, i + 200));
      if (error) return { ok: false as const, error: error.message };
    }
    return { ok: true as const };
  } catch (e) {
    return fail(e);
  }
}
`;

// write only after every check has passed, keeping backups
for (const file of files) {
  const backup = path.join('backup-before-supabase', file);
  fs.mkdirSync(path.dirname(backup), { recursive: true });
  fs.copyFileSync(file, backup);
  fs.writeFileSync(file, src[file].replace(/\n/g, eol[file]), 'utf8');
}
fs.writeFileSync('app/receipt-actions.ts', actions, 'utf8');
console.log('DONE. Old files are saved in the backup-before-supabase folder.');