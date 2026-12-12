import { requireUser } from "@/lib/auth";
import { body, route } from "@/lib/http";
import { synthesize } from "@/lib/ai/speech";

/** { text, voice? } -> audio/wav, or 204 when TTS isn't configured (frontend then uses speechSynthesis). */
export const POST = route(async (req: Request) => {
  await requireUser(req);
  const { text, voice } = await body<{ text: string; voice?: string }>(req);
  const audio = text?.trim() ? await synthesize(text, voice) : null;
  if (!audio) return new Response(null, { status: 204 });
  return new Response(audio, { headers: { "Content-Type": "audio/wav", "Cache-Control": "no-store" } });
});
