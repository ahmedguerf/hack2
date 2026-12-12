import { requireUser } from "@/lib/auth";
import { body, HttpError, json, route } from "@/lib/http";
import { submitProof } from "@/lib/gamification";

/** Validate today's challenge with a photo proof. Body: { image: dataURL, note? } */
export const POST = route(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const me = await requireUser(req);
  if (me.role === "doctor") throw new HttpError(403, "For patients");
  const { image, note } = await body<{ image: string; note?: string }>(req);
  const r = await submitProof(me, (await params).id, image, note);
  return json({ proofId: r.proofId, progress: { xpGained: r.xpGained, completed: r.completed, awaiting: [], newBadges: r.newBadges } });
});
