import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase-server';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const db = getSupabaseAdmin();
    const { data, error } = await db.from('mc_bill_status').select('mc_no').eq('bill_made', true);
    if (error) return NextResponse.json({ mc_nos: [] }, { status: 500 });
    return NextResponse.json({ mc_nos: (data || []).map((r) => r.mc_no) });
  } catch {
    return NextResponse.json({ mc_nos: [] }, { status: 500 });
  }
}
