import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase-server';

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => null);
    const mcNo = body?.mc_no;
    if (typeof mcNo !== 'string' || !mcNo.trim()) {
      return NextResponse.json({ ok: false, error: 'mc_no required' }, { status: 400 });
    }
    const db = getSupabaseAdmin();
    const { error } = await db
      .from('mc_bill_status')
      .upsert({ mc_no: mcNo.trim(), bill_made: true, made_at: new Date().toISOString() }, { onConflict: 'mc_no' });
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : 'Failed' },
      { status: 500 }
    );
  }
}
