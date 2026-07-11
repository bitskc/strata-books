import { serve } from "inngest/next";
import { inngest } from "@/lib/inngest/client";
import { pipelineRun, episodeRetryAudio, episodeRegenerateCommentary, pipelineExtend } from "@/lib/inngest/pipeline";

// Pipeline steps (TTS synthesis, FFmpeg mixing) run far longer than Vercel's
// default function timeout. 300s is the maximum on the Hobby plan.
export const maxDuration = 300;

export const { GET, POST, PUT } = serve({
  client: inngest,
  functions: [pipelineRun, episodeRetryAudio, episodeRegenerateCommentary, pipelineExtend],
});
