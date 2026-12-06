'use server';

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
