import { requireUser } from "@/lib/auth";
import { env } from "@/lib/env";
import { body, HttpError, json, route } from "@/lib/http";
import { complete } from "@/lib/ai/llm";
import { getScenario, nextSpeaker } from "@/lib/ai/scenarios";
import { localPersonaLine, personaMessages, type SimTurn } from "@/lib/ai/simulation";
import { answerMetrics } from "@/lib/ai/speech-metrics";

/**
 * Next AI line in a meeting simulation. Body: { scenario, topic?, transcript } where user turns may carry
 * durationMs and stress. -> { speaker, role, voice, text, lastAnswer } (lastAnswer = measured metrics).
 */
export const POST = route(async (req: Request) => {
  await requireUser(req);
  const { scenario: id, topic, transcript = [] } = await body<{ scenario: string; topic?: string; transcript: SimTurn[] }>(req);
  const s = getScenario(id);
  if (!s) throw new HttpError(404, "Unknown scenario");
  const persona = nextSpeaker(s, transcript);
  const text = await complete(personaMessages(s, persona, transcript, topic, Math.min(env.postureAlert, env.voiceAlert) + 10), {
    mock: () => localPersonaLine(s, transcript, Math.min(env.postureAlert, env.voiceAlert) + 10),
    maxTokens: 100, temperature: 0.7,
  });
  const last = transcript.at(-1);
  return json({
    speaker: persona.name, role: persona.role, voice: persona.voice,
    text: text.replace(/^\[?\w+\]?:\s*/, ""),
    lastAnswer: last?.role === "user" ? answerMetrics(last) : null,
  });
});
