"use client";
import { createBrowserClient } from "@supabase/ssr";
import { env, isConfigured } from "@/lib/env";

/** Browser Supabase client (anon key + the user's session). Used for direct-to-storage uploads. */
export function browserDb() {
  if (!isConfigured) return null;
  return createBrowserClient(env.supabaseUrl, env.supabaseAnonKey);
}
