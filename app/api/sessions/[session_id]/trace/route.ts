import { buildSessionTrace } from "@/lib/session-binding";
import { workReadScopeFromQuery } from "@/lib/work";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ session_id: string }> },
) {
  const { session_id } = await params;
  const { searchParams } = new URL(request.url);
  const scope = workReadScopeFromQuery(searchParams);
  if (!scope) {
    return NextResponse.json({ error: "Scope must be nonblank and unambiguous." }, { status: 400 });
  }
  if (!session_id.trim()) {
    return NextResponse.json({ error: "session_id must not be blank." }, { status: 400 });
  }
  const trace = buildSessionTrace({ scope, session_id });

  if (trace.sessions.length === 0) {
    return NextResponse.json(
      { error: `Unknown session_id ${session_id} for scope ${scope}.` },
      { status: 404 },
    );
  }

  return NextResponse.json(trace);
}
