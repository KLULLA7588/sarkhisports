import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase-server';
import { todayISO } from '@/lib/dates';

import { tsToISO } from '@/lib/dates';

export const dynamic = 'force-dynamic';

/** Master copies whose created_at falls on today (Asia/Kolkata). */
export async function GET() {
  try {
    const db = getSupabaseAdmin();
    const { data, error } = await db
      .from('master_copy_log')
      .select('mc_no, order_date, party_no, created_at')
      .order('created_at', { ascending: false });
    if (error) return NextResponse.json({ rows: [] }, { status: 500 });
    const today = todayISO();
    const rows = (data || [])
      .filter((r) => tsToISO(r.created_at) === today)
      .map((r) => ({ mc_no: r.mc_no, order_date: r.order_date, party_no: r.party_no }));
    return NextResponse.json({ rows });
  } catch {
    return NextResponse.json({ rows: [] }, { status: 500 });
  }
}
