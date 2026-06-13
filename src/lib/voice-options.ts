export const VOICE_OPTIONS = [
  {
    key: "adam",
    label: "Adam",
    subtitle: "Warm, steady narrator",
    elevenLabsVoiceId: "pNInz6obpgDQGcFmaJgB",
  },
  {
    key: "rachel",
    label: "Rachel",
    subtitle: "Clear, bright storyteller",
    elevenLabsVoiceId: "21m00Tcm4TlvDq8ikWAM",
  },
  {
    key: "bella",
    label: "Bella",
    subtitle: "Soft, reflective pacing",
    elevenLabsVoiceId: "EXAVITQu4vr4xnSDxMaL",
  },
] as const;

export type PreferredVoice = (typeof VOICE_OPTIONS)[number]["key"];

export const DEFAULT_PREFERRED_VOICE: PreferredVoice = "adam";

export function isPreferredVoice(value: unknown): value is PreferredVoice {
  return VOICE_OPTIONS.some((voice) => voice.key === value);
}

export function getVoiceByKey(key: PreferredVoice) {
  return VOICE_OPTIONS.find((voice) => voice.key === key) ?? VOICE_OPTIONS[0];
}
