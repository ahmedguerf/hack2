import { requireUser } from "@/lib/auth";
import { body, json, route } from "@/lib/http";
import { analyze, type Baseline, type StressSample, type VoiceSignal } from "@/lib/stress";

/** { baseline, samples, voice? } (last ~3 s of webcam features + live voice measures) -> posture & voice scores -> { score, alert, reasons, tip, ... } */
export const POST = route(async (req: Request) => {
  await requireUser(req);
  const { baseline, samples = [], voice } = await body<{ baseline?: Baseline | null; samples: StressSample[]; voice?: VoiceSignal | null }>(req);
  return json(analyze(baseline ?? null, samples.slice(-100), voice));
});
