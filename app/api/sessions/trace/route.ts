import { buildSessionTrace } from "@/lib/session-binding";
import { workReadScopeFromQuery } from "@/lib/work";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const scope = workReadScopeFromQuery(searchParams);
  if (!scope) {
    return NextResponse.json({ error: "Scope must be nonblank and unambiguous." }, { status: 400 });
  }
  const limit = parseOptionalLimit(searchParams.get("limit"));

  return NextResponse.json(buildSessionTrace({ scope, limit }));
}

function parseOptionalLimit(value: string | null) {
  if (!value) {
    return null;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}
