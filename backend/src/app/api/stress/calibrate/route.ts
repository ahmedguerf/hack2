import { requireUser } from "@/lib/auth";
import { body, HttpError, json, route } from "@/lib/http";
import { calibrate, type StressSample } from "@/lib/stress";

/** { samples } (first ~8 s of a session, user told to sit naturally) -> { baseline } */
export const POST = route(async (req: Request) => {
  await requireUser(req);
  const { samples = [] } = await body<{ samples: StressSample[] }>(req);
  if (samples.filter((s) => s.face).length < 10) throw new HttpError(422, "Not enough face data to calibrate. Make sure your face is visible and well lit.");
  return json({ baseline: calibrate(samples) });
});
