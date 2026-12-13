import { createVNextOperatorSemanticTransitionHandlersV01 } from "./handlers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const handlers = createVNextOperatorSemanticTransitionHandlersV01();
export const GET = handlers.GET;
export const POST = handlers.POST;
