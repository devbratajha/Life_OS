/**
 * Environment access. Public values (NEXT_PUBLIC_*) are inlined into browser
 * bundles; everything else must only be read on the server.
 */

export function publicEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  // Supabase now issues "publishable" keys; the legacy anon key works the same way.
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    throw new Error(
      "Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local.",
    );
  }
  return { supabaseUrl: url, supabaseKey: key };
}

export function geminiEnv() {
  return {
    apiKey: process.env.GEMINI_API_KEY || null,
    model: process.env.GEMINI_MODEL || "gemini-3.8-flash",
  };
}
