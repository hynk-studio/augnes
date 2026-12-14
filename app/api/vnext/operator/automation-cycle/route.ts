import { createVNextOperatorAutomationCycleHandlerV01, createVNextOperatorAutomationCycleReadHandlerV01 } from "./handlers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = createVNextOperatorAutomationCycleHandlerV01();
export const GET = createVNextOperatorAutomationCycleReadHandlerV01();
