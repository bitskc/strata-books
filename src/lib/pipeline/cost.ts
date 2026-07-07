/**
 * Per-job cost tracking for the pipeline.
 *
 * Accumulates LLM token usage and audio seconds generated, then estimates
 * the total cost in cents. The pipeline checks the quota after each episode
 * and aborts if the estimated cost exceeds the configured maximum.
 */

import { db } from "@/lib/db";
import { pipelineJobs } from "../../../shared/schema";
import { eq, sql } from "drizzle-orm";
import { getSetting } from "@/lib/settings";

/** Rough per-1K-token cost in cents by model tier. */
const LLM_COST_PER_1K_TOKENS_CENTS: Record<string, number> = {
  // Anthropic
  "claude-sonnet-4-20250514": 3,
  "claude-3-5-sonnet": 3,
  "claude-3-haiku": 0.25,
  "claude-3-opus": 15,
  // Gemini
  "gemini-2.0-flash": 0.1,
  "gemini-1.5-flash": 0.075,
  "gemini-1.5-pro": 1.25,
  "gemini-2.5-flash": 0.15,
  // Groq
  "llama-3.3-70b": 0.59,
  "llama-3.1-8b": 0.05,
  // OpenRouter fallback
  default: 1,
};

/** Rough per-minute cost in cents for TTS. */
const TTS_COST_PER_MINUTE_CENTS = 18; // ElevenLabs ~$0.18/min

export interface CostAccumulator {
  llmTokensUsed: number;
  audioSecondsGenerated: number;
}

export function createCostAccumulator(): CostAccumulator {
  return { llmTokensUsed: 0, audioSecondsGenerated: 0 };
}

/** Add LLM token usage to the accumulator. */
export function addLlmTokens(acc: CostAccumulator, tokens: number): void {
  acc.llmTokensUsed += tokens;
}

/** Add generated audio duration (in seconds) to the accumulator. */
export function addAudioSeconds(acc: CostAccumulator, seconds: number): void {
  acc.audioSecondsGenerated += seconds;
}

/**
 * Estimate the total cost in cents from the accumulator.
 * Uses rough per-model rates; this is an estimate, not a bill.
 */
export function estimateCostCents(
  acc: CostAccumulator,
  model?: string
): number {
  const per1k = LLM_COST_PER_1K_TOKENS_CENTS[model ?? "default"] ??
    LLM_COST_PER_1K_TOKENS_CENTS.default;
  const llmCost = (acc.llmTokensUsed / 1000) * per1k;
  const ttsCost = (acc.audioSecondsGenerated / 60) * TTS_COST_PER_MINUTE_CENTS;
  return Math.round(llmCost + ttsCost);
}

/**
 * Persist the accumulated cost data to the pipeline job row.
 */
export async function persistCost(
  jobId: number,
  acc: CostAccumulator,
  model?: string
): Promise<void> {
  const estimatedCostCents = estimateCostCents(acc, model);
  await db
    .update(pipelineJobs)
    .set({
      llmTokensUsed: acc.llmTokensUsed,
      audioSecondsGenerated: acc.audioSecondsGenerated,
      estimatedCostCents,
      updatedAt: new Date(),
    })
    .where(eq(pipelineJobs.id, jobId));
}

/**
 * Check whether the job has exceeded the configured cost quota.
 * Returns true if the job should be aborted.
 */
export async function isOverQuota(
  acc: CostAccumulator,
  model?: string
): Promise<boolean> {
  const maxCostCents = await getSetting("PIPELINE_MAX_COST_CENTS");
  if (!maxCostCents || maxCostCents === "0") return false;
  const limit = parseInt(maxCostCents, 10);
  if (!limit || limit <= 0) return false;
  return estimateCostCents(acc, model) >= limit;
}
