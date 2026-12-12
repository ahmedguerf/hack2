import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { HttpError, json, route } from "@/lib/http";

/** A proof photo: visible to the patient who sent it and to their doctor only. */
export const GET = route(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const me = await requireUser(req);
  const p = await db.getProof((await params).id);
  if (!p) throw new HttpError(404, "Proof not found");
  if (p.user_id !== me.id) {
    const owner = await db.getUserById(p.user_id);
    if (me.role !== "doctor" || owner?.doctor_id !== me.id) throw new HttpError(404, "Proof not found");
  }
  return json({ proof: p });
});
