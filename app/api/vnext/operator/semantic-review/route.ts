import { createCanonicalTestStrategicTransportDependenciesV01 } from "@/lib/vnext/model-gateway/canonical-test-strategic-transport";
import { createVNextOperatorSemanticReviewHandlersV01 } from "./handlers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const handlers = createVNextOperatorSemanticReviewHandlersV01({
  strategic_dependencies:
    createCanonicalTestStrategicTransportDependenciesV01(process.env),
});
export const GET = handlers.GET;
export const POST = handlers.POST;
