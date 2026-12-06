'use server';

import { revalidatePath } from 'next/cache';
import { getSupabaseAdmin } from '@/lib/supabase-server';

export type OrderRowInput = {
  product: string;
  size: string;
  pattern: string;
  fabric: string;
  color: string;
  quantity: number;
  price: number;
  total: number;
};

export type SaveOrderInput = {
  customer_name: string;
  invoice_no: string;
  order_date: string;
  delivery_date: string | null;
  advance_date: string | null;
  bill_type: string;
  bill_status: string;
  remarks: string;
  discount_pct: number;
  discount_flat: number;
  extra_charges: number;
  print_charges: number;
  gross_amount: number;
  net_amount: number;
  payment_modes: string;
  rows: OrderRowInput[];
  size_rate_json: unknown[];
  all_items_json: unknown;
};

export async function saveOrder(input: SaveOrderInput): Promise<{ ok: boolean; error?: string }> {
  try {
    if (!input.customer_name?.trim()) return { ok: false, error: 'Customer Name Required' };
    if (!input.rows.length) return { ok: false, error: 'No Items Added' };
    const db = getSupabaseAdmin();
    const payload = input.rows.map((r) => ({
      invoice_no: input.invoice_no,
      customer_name: input.customer_name.trim(),
      order_date: input.order_date,
      delivery_date: input.delivery_date || null,
      advance_date: input.advance_date || null,
      product: r.product,
      size: r.size,
      pattern: r.pattern,
      fabric: r.fabric,
      color: r.color,
      quantity: r.quantity,
      price: r.price,
      total: r.total,
      gross_amount: r.total,
      net_amount: input.net_amount,
      payment_mode: input.payment_modes,
      discount_pct: input.discount_pct,
      discount_flat: input.discount_flat,
      extra_charges: input.extra_charges,
      print_charges: input.print_charges,
      bill_type: input.bill_type || 'Regular Bill',
      bill_status: input.bill_status || 'Pending',
      remarks: input.remarks,
      size_rate_json: input.size_rate_json,
      all_items_json: input.all_items_json,
    }));
    const { error } = await db.from('orders3').insert(payload);
    if (error) return { ok: false, error: error.message };
    revalidatePath('/sales-register');
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Save failed' };
  }
}

export type MasterItemInput = {
  product: string;
  color: string;
  fabric: string;
  pattern: string;
  note: string;
  sizes: { size: string; qty: number; color: string; fabric: string }[];
  totalQty: number;
};

export async function saveMasterCopy(input: {
  mc_no: string;
  party_no: string;
  order_date: string;
  delivery_date: string | null;
  items_json: MasterItemInput[];
  remarks: string;
}): Promise<{ ok: boolean; error?: string }> {
  try {
    if (!input.items_json.length) return { ok: false, error: 'Please add at least one product.' };
    const db = getSupabaseAdmin();
    const { error } = await db.from('master_copy_log').insert({
      mc_no: input.mc_no,
      party_no: input.party_no,
      order_date: input.order_date,
      delivery_date: input.delivery_date || null,
      items_json: input.items_json,
      remarks: input.remarks,
    });
    if (error) return { ok: false, error: error.message };
    revalidatePath('/master');
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Save failed' };
  }
}

export async function deleteMasterCopies(ids: number[]): Promise<{ ok: boolean; error?: string }> {
  try {
    if (!ids.length) return { ok: false, error: 'Nothing selected' };
    const db = getSupabaseAdmin();
    const { error } = await db.from('master_copy_log').delete().in('id', ids);
    if (error) return { ok: false, error: error.message };
    revalidatePath('/master');
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Delete failed' };
  }
}

export async function deleteOrders(ids: number[]): Promise<{ ok: boolean; error?: string }> {
  try {
    if (!ids.length) return { ok: false, error: 'Nothing selected' };
    const db = getSupabaseAdmin();
    const { error } = await db.from('orders3').delete().in('id', ids);
    if (error) return { ok: false, error: error.message };
    revalidatePath('/sales-register');
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Delete failed' };
  }
}

export async function markMcBilled(mcNo: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const db = getSupabaseAdmin();
    const { error } = await db
      .from('mc_bill_status')
      .upsert({ mc_no: mcNo, bill_made: true, made_at: new Date().toISOString() }, { onConflict: 'mc_no' });
    if (error) return { ok: false, error: error.message };
    revalidatePath('/home');
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Failed' };
  }
}

export async function savePrintHistory(input: {
  type: string;
  date: string;
  no: string;
  party_name: string;
  parcel_no: string;
  garage_name: string;
}): Promise<{ ok: boolean; error?: string }> {
  try {
    const db = getSupabaseAdmin();
    const { error } = await db.from('print_history').insert(input);
    if (error) return { ok: false, error: error.message };
    revalidatePath('/garage-history');
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Save failed' };
  }
}

export async function deletePrintHistory(ids: number[]): Promise<{ ok: boolean; error?: string }> {
  try {
    if (!ids.length) return { ok: false, error: 'Nothing selected' };
    const db = getSupabaseAdmin();
    const { error } = await db.from('print_history').delete().in('id', ids);
    if (error) return { ok: false, error: error.message };
    revalidatePath('/garage-history');
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Delete failed' };
  }
}

export type AccountInput = {
  owner_name: string;
  firm_name: string;
  phone: string;
  email: string;
  address: string;
  gst: string;
};

export async function saveAccount(input: AccountInput): Promise<{ ok: boolean; error?: string }> {
  try {
    const db = getSupabaseAdmin();
    const { error } = await db
      .from('account_settings')
      .upsert({ id: 1, ...input, updated_at: new Date().toISOString() }, { onConflict: 'id' });
    if (error) return { ok: false, error: error.message };
    revalidatePath('/account');
    revalidatePath('/home');
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Save failed' };
  }
}
