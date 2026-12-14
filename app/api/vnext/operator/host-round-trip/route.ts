import { createVNextOperatorHostRoundTripHandlerV01, createVNextOperatorHostRoundTripReadHandlerV01 } from "./handlers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = createVNextOperatorHostRoundTripHandlerV01();
export const GET = createVNextOperatorHostRoundTripReadHandlerV01();
