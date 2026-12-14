import { createProspectiveReentryHandler } from "./handlers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = createProspectiveReentryHandler();
export const POST = createProspectiveReentryHandler();
