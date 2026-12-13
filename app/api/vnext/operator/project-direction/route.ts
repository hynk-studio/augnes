import { createProjectDirectionHandler } from "./handlers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = createProjectDirectionHandler();
export const POST = createProjectDirectionHandler();
