import { json } from "@/lib/http";
import { env } from "@/lib/env";
import { dbKind } from "@/lib/db";
import { llmStatus } from "@/lib/ai/llm";
import { sttLive, ttsLive } from "@/lib/ai/speech";
import { SCENARIOS } from "@/lib/ai/scenarios";
import { LEVELS, BADGES } from "@/lib/gamification";

export const GET = async () =>
  json({
    db: dbKind(),
    llm: llmStatus(),
    stt: sttLive() ? "groq" : "browser",
    tts: ttsLive() ? "groq" : "browser",
    alertBelow: { posture: env.postureAlert, voice: env.voiceAlert },
    autoSendSilenceMs: env.autoSendSilenceMs,
    levels: LEVELS,
    badges: BADGES,
    scenarios: SCENARIOS.map(({ mockLines: _m, ...s }) => s),
  });
