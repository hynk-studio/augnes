import { createStatelessSourceReviewHandler } from "./handlers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = createStatelessSourceReviewHandler();
export const POST = createStatelessSourceReviewHandler();
