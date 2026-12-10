import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  try {
    return await updateSession(request);
  } catch (err) {
    // Most common first-run mistake: no .env.local / env vars. Say so clearly instead of a bare 500.
    if (err instanceof Error && err.message.startsWith("Supabase is not configured")) {
      return new NextResponse(SETUP_PAGE, { status: 500, headers: { "content-type": "text/html; charset=utf-8" } });
    }
    throw err;
  }
}

const SETUP_PAGE = `<!doctype html><meta charset="utf-8"><title>LifeOS: setup needed</title>
<body style="font-family:system-ui,sans-serif;max-width:620px;margin:10vh auto;padding:0 20px;line-height:1.55;color:#1c1c1a">
<h1 style="font-size:20px">LifeOS isn't configured yet</h1>
<p>The Supabase connection settings are missing, so the app can't start.</p>
<ul>
<li><b>Running locally:</b> copy <code>.env.example</code> to <code>.env.local</code>, fill in
<code>NEXT_PUBLIC_SUPABASE_URL</code> and <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> (from <code>npx supabase status</code>),
then restart <code>npm run dev</code>.</li>
<li><b>On Vercel:</b> add the variables under Project → Settings → Environment Variables, then redeploy.</li>
</ul>
<p>See <code>docs/SETUP_GUIDE.md</code> in the repository for the full checklist.</p>
</body>`;

export const config = {
  matcher: [
    // Everything except static assets and image optimisation.
    "/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|icons/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
