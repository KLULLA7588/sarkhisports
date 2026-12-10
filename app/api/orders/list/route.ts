import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase-server';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const db = getSupabaseAdmin();
    const { data, error } = await db
      .from('orders3')
      .select('id, invoice_no, customer_name, order_date, delivery_date, advance_date, product, size, pattern, fabric, color, quantity, price, total, gross_amount, net_amount, payment_mode, discount_pct, discount_flat, extra_charges, print_charges, bill_type, bill_status, remarks, size_rate_json, created_at')
      .order('created_at', { ascending: false });
    if (error) return NextResponse.json({ rows: [], error: error.message }, { status: 500 });
    return NextResponse.json({ rows: data || [] });
  } catch (e) {
    return NextResponse.json(
      { rows: [], error: e instanceof Error ? e.message : 'Failed' },
      { status: 500 }
    );
  }
}
