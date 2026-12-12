import { requireUser } from "@/lib/auth";
import { body, HttpError, json, route } from "@/lib/http";
import { analyze, type Baseline, type SpeechSignal, type StressSample } from "@/lib/stress";

/** { baseline, samples, speech? } (last ~3 s window + live speech pace/fillers) -> { score, alert, reasons, tip, ... } */
export const POST = route(async (req: Request) => {
  await requireUser(req);
  const { baseline, samples = [], speech } = await body<{ baseline: Baseline; samples: StressSample[]; speech?: SpeechSignal | null }>(req);
  if (!baseline) throw new HttpError(400, "Missing baseline");
  return json(analyze(baseline, samples.slice(-100), speech));
});
