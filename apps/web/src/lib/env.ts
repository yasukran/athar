// Public environment variables. The service-role key is never read by the web
// app; it is only used by the seed script, outside the browser bundle.
export const env = {
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
  // Explicit setting first; on Vercel, fall back to the project's production address.
  siteUrl: (
    process.env.NEXT_PUBLIC_SITE_URL ??
    (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000")
  ).replace(/\/$/, ""),
};

/** False until a Supabase project is configured. Pages then say so instead of showing made-up data. */
export const isConfigured = /^https?:\/\/.+/.test(env.supabaseUrl) && env.supabaseAnonKey.length > 20;

export function storageUrl(bucket: "farm-images" | "product-images" | "avatars", path: string | null | undefined) {
  if (!path || !isConfigured) return null;
  return `${env.supabaseUrl}/storage/v1/object/public/${bucket}/${path}`;
}
