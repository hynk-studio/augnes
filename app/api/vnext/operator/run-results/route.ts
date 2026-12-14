import { createVNextOperatorRunResultReadHandlerV01 } from "./handlers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = createVNextOperatorRunResultReadHandlerV01();
