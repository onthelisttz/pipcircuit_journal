import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { env } from "@config/env";
import { createSupabaseClient } from "@infrastructure/db/supabase/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Keep-alive endpoint.
 *
 * Inserts a row into `keep_alive` so Supabase registers real database write
 * activity. This is the activity that resets the free-plan inactivity timer;
 * a request that only reaches the API gateway (200 OK) does not.
 *
 * Auth: send the secret as `Authorization: Bearer <secret>` or `?token=<secret>`.
 * Secret source: KEEP_ALIVE_SECRET (falls back to CRON_SECRET for Vercel Cron).
 */
function safeEqual(a: string, b: string): boolean {
  const aBuffer = Buffer.from(a);
  const bBuffer = Buffer.from(b);
  if (aBuffer.length !== bBuffer.length) return false;
  return timingSafeEqual(aBuffer, bBuffer);
}

function getProvidedToken(request: Request): string {
  const authorization = request.headers.get("authorization") ?? "";
  const bearer = authorization.match(/^Bearer\s+(.+)$/i)?.[1]?.trim() ?? "";
  const queryToken = new URL(request.url).searchParams.get("token")?.trim() ?? "";
  return bearer || queryToken;
}

async function ping(request: Request): Promise<NextResponse> {
  const secret = process.env.KEEP_ALIVE_SECRET || process.env.CRON_SECRET || "";
  if (!secret) {
    return NextResponse.json(
      { error: "KEEP_ALIVE_SECRET is not configured" },
      { status: 500 }
    );
  }

  if (!safeEqual(getProvidedToken(request), secret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  const key = serviceRoleKey || env.supabaseAnonKey;
  if (!env.supabaseUrl || !key) {
    return NextResponse.json(
      { error: "Supabase URL/key is not configured" },
      { status: 500 }
    );
  }

  const supabase = createSupabaseClient(env.supabaseUrl, key);
  const { error } = await supabase.from("keep_alive").insert({ source: "cron" });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    ok: true,
    pingedAt: new Date().toISOString(),
    keyType: serviceRoleKey ? "service-role" : "anon",
  });
}

export async function GET(request: Request): Promise<NextResponse> {
  return ping(request);
}

export async function POST(request: Request): Promise<NextResponse> {
  return ping(request);
}
