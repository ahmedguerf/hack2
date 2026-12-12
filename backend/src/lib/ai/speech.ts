import { HttpError } from "../core";
import { env, isRealKey } from "../env";

const GROQ = "https://api.groq.com/openai/v1";
export const sttLive = () => env.sttProvider === "groq" && isRealKey(env.groqKey);
/** When Groq refuses TTS (e.g. model terms not accepted yet), pause server TTS for 10 min instead of failing on every sentence. */
let ttsBlockedUntil = 0;
export const ttsLive = () => env.ttsProvider === "groq" && isRealKey(env.groqKey) && Date.now() > ttsBlockedUntil;

/** Speech-to-text with Groq Whisper. Returns null when not configured (the frontend then uses the browser's Web Speech API). */
export async function transcribe(audio: Blob, filename: string, language?: string): Promise<string | null> {
  if (!sttLive()) return null;
  const form = new FormData();
  form.append("file", audio, filename);
  form.append("model", env.sttModel);
  form.append("response_format", "json");
  if (language) form.append("language", language);
  const res = await fetch(`${GROQ}/audio/transcriptions`, { method: "POST", headers: { Authorization: `Bearer ${env.groqKey}` }, body: form });
  if (!res.ok) {
    console.error("[stt]", res.status, (await res.text()).slice(0, 300));
    throw new HttpError(502, "Transcription failed, try again"); // not an empty answer: the person did speak
  }
  return ((await res.json()).text ?? "").trim();
}

/** Text-to-speech with Groq (Orpheus). Returns null when not configured or on error (frontend falls back to speechSynthesis). */
export async function synthesize(text: string, voice?: string): Promise<ArrayBuffer | null> {
  if (!ttsLive()) return null;
  const res = await fetch(`${GROQ}/audio/speech`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${env.groqKey}` },
    body: JSON.stringify({ model: env.ttsModel, voice: voice || env.ttsVoice, input: text.slice(0, 1000), response_format: "wav" }),
  });
  if (!res.ok) {
    const err = await res.text();
    if (res.status === 400 || res.status === 401 || res.status === 403) ttsBlockedUntil = Date.now() + 10 * 60_000;
    console.error("[tts]", res.status, err.slice(0, 300), "-> using the browser voice for 10 minutes");
    return null;
  }
  return res.arrayBuffer();
}
