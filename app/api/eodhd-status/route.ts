// Troubleshooting for the EODHD key: which variable holds it, and whether EODHD accepts it.
// Never returns the key itself.
import { NextResponse } from "next/server";
import { EODHD_KEY_NAMES, eodhdKey, eodhdKeyName } from "@/lib/eodhd";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const name = eodhdKeyName();
  const key = eodhdKey();
  const similar = Object.keys(process.env).filter((k) => /eod/i.test(k));
  const out: Record<string, unknown> = {
    keyFound: Boolean(key),
    variableUsed: name,
    keyLength: key ? key.length : 0,
    variablesContainingEOD: similar,
    acceptedNames: EODHD_KEY_NAMES,
    vercelEnvironment: process.env.VERCEL_ENV ?? "local",
    deployment: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? null,
  };
  if (!key) {
    out.hint =
      similar.length === 0
        ? "No variable containing 'EOD' reaches this deployment. In Vercel → Settings → Environment Variables, check that EODHD_API_KEY is enabled for this environment (" +
          (process.env.VERCEL_ENV ?? "?") +
          "), then redeploy: variables only apply to deployments made after they were saved."
        : "A variable containing 'EOD' exists but is empty or has an unexpected name. Rename it to EODHD_API_KEY and redeploy.";
    return NextResponse.json(out, { headers: { "Cache-Control": "no-store" } });
  }
  try {
    // /user is free and returns the plan and today's usage
    const res = await fetch(`https://eodhd.com/api/user?api_token=${encodeURIComponent(key)}&fmt=json`, { cache: "no-store", signal: AbortSignal.timeout(15_000) });
    out.eodhdStatus = res.status;
    if (res.ok) {
      const u = (await res.json()) as Record<string, unknown>;
      out.plan = u.subscriptionType ?? null;
      out.apiRequestsToday = u.apiRequests ?? null;
      out.dailyLimit = u.dailyRateLimit ?? null;
    } else out.eodhdMessage = (await res.text()).slice(0, 200);
  } catch (e) {
    out.eodhdError = e instanceof Error ? e.message : String(e);
  }
  return NextResponse.json(out, { headers: { "Cache-Control": "no-store" } });
}
