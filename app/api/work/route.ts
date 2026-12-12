import {
  buildEmptyRuntimeStartupFallbackMetadata,
  getMissingEmptyRuntimeOptionalTables,
} from "@/lib/empty-runtime-startup-fallback";
import { listWorkItems, normalizeWorkReadScope } from "@/lib/work";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const scope = normalizeWorkReadScope(searchParams.get("scope"));
  if (!scope) {
    return NextResponse.json({ error: "Scope must not be blank." }, { status: 400 });
  }

  try {
    return NextResponse.json({
      scope,
      work_items: listWorkItems(scope),
    });
  } catch (error) {
    const missingTables = getMissingEmptyRuntimeOptionalTables(error);

    if (missingTables.length === 0) {
      throw error;
    }

    return NextResponse.json({
      scope,
      work_items: [],
      ...buildEmptyRuntimeStartupFallbackMetadata({
        route: "GET /api/work",
        scope,
        missingTables,
      }),
    });
  }
}
