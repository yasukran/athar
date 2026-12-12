import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { env, isConfigured } from "@/lib/env";

/** Server-side Supabase client bound to the request cookies. Returns null when the backend is not configured. */
export async function db() {
  if (!isConfigured) return null;
  const store = await cookies();
  return createServerClient(env.supabaseUrl, env.supabaseAnonKey, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // Called from a Server Component: cookies are refreshed by the proxy instead.
        }
      },
    },
  });
}
