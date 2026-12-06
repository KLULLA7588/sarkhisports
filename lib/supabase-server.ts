import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let cached: SupabaseClient | null = null;

export function getSupabaseAdmin(): SupabaseClient {
  if (!cached) {
    const url = process.env.SUPABASE_URL;
    const key =
      process.env.SUPABASE_SECRET_KEY;
    if (!url || !key) throw new Error('Supabase environment variables are not configured');
    cached = createClient(url, key, { auth: { persistSession: false } });
  }
  return cached;
}
