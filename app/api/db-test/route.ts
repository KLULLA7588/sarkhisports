import { supabase } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export async function GET() {
  const url = process.env.SUPABASE_URL;

  try {
    await fetch(`${url}/rest/v1/`, { cache: 'no-store' });
  } catch (e: any) {
    return Response.json({ ok: false, url, reason: e.cause?.code ?? e.cause?.message ?? e.message });
  }

  const { error } = await supabase.from('receipts').select('id').limit(1);
  return Response.json({ ok: !error, url, error: error?.message ?? null });
}