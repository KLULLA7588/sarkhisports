import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase-server';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const db = getSupabaseAdmin();
    const { data } = await db.from('account_settings').select('*').eq('id', 1).maybeSingle();
    return NextResponse.json(data || {});
  } catch {
    return NextResponse.json({}, { status: 500 });
  }
}
