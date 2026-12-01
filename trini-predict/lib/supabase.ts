"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Public, browser-safe values (Supabase publishable key). Row-level security and
// SECURITY DEFINER functions in supabase/migrations protect every write.
// Override with NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.
const URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://wvkcoyrefwwvwfwqnxsy.supabase.co";
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "sb_publishable_9Lx3ulUQUP2nRqsSrNvSvw_fZcKD6cS";

let client: SupabaseClient | null = null;
export function supabase(): SupabaseClient {
  if (!client) client = createClient(URL, KEY, { auth: { persistSession: true, autoRefreshToken: true } });
  return client;
}
