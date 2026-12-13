import { createAgentProjectDirectionHandler } from "./handlers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = createAgentProjectDirectionHandler();
export const POST = createAgentProjectDirectionHandler();
