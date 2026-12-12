import { db } from "@/lib/db";
import { requireDoctor, requirePatientOf } from "@/lib/auth";
import { body, HttpError, json, route } from "@/lib/http";
import { rejectProof } from "@/lib/gamification";

/** Doctor review: reject a proof (the challenge is un-validated and its XP removed). Body: { status: "rejected", note? } */
export const PATCH = route(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const doctor = await requireDoctor(req);
  const proof = await db.getProof((await params).id);
  if (!proof) throw new HttpError(404, "Proof not found");
  await requirePatientOf(doctor, proof.user_id);
  const { status, note } = await body<{ status: string; note?: string }>(req);
  if (status !== "rejected") throw new HttpError(400, "Only rejection is supported (proofs are accepted by default)");
  await rejectProof(proof, note?.slice(0, 300) || null);
  return json({ ok: true });
});
