import { serve } from "inngest/next";
import { inngest } from "@/lib/inngest/client";
import { pipelineRun } from "@/lib/inngest/pipeline";

export const { GET, POST, PUT } = serve({
  client: inngest,
  functions: [pipelineRun],
});
