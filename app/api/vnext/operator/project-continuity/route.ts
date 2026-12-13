import { createVNextOperatorProjectContinuityHandlerV01, createVNextOperatorContextUseReviewHandlerV01 } from "./handlers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = createVNextOperatorProjectContinuityHandlerV01();
export const POST = createVNextOperatorContextUseReviewHandlerV01();
