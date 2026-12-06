import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase-server';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const db = getSupabaseAdmin();
    const { count, error } = await db
      .from('master_copy_log')
      .select('id', { count: 'exact', head: true });
    if (error) return NextResponse.json({ count: 0, error: error.message }, { status: 500 });
    return NextResponse.json({ count: count || 0 });
  } catch (e) {
    return NextResponse.json(
      { count: 0, error: e instanceof Error ? e.message : 'Failed' },
      { status: 500 }
    );
  }
}
