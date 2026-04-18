import { serve } from "inngest/next";
import { inngest } from "@/lib/inngest/client";
import { pipelineRun, episodeRetryAudio, episodeRegenerateCommentary, pipelineExtend, episodeGenerateYouTubeVideo, bookGenerateYouTubeVideo } from "@/lib/inngest/pipeline";

export const { GET, POST, PUT } = serve({
  client: inngest,
  functions: [pipelineRun, episodeRetryAudio, episodeRegenerateCommentary, pipelineExtend, episodeGenerateYouTubeVideo, bookGenerateYouTubeVideo],
});
