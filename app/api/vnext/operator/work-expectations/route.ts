import { createWorkExpectationHandler } from "./handlers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = createWorkExpectationHandler();
export const POST = createWorkExpectationHandler();
