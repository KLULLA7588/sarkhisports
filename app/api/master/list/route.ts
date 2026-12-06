import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase-server';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const db = getSupabaseAdmin();
    const { data, error } = await db
      .from('master_copy_log')
      .select('*')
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
