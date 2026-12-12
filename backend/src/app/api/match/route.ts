import { canPeer } from "@/lib/access";
import { db } from "@/lib/db";
import { requireUser, publicUser } from "@/lib/auth";
import { json, route } from "@/lib/http";
import { compatibility } from "@/lib/matching";

/** My matches (pending + accepted), with the other person's public profile. */
export const GET = route(async (req: Request) => {
  const me = await requireUser(req);
  const matches = (await db.listMatches(me.id)).filter((m) => m.status !== "declined");
  const out = [];
  for (const m of matches) {
    const other = await db.getUserById(m.user_a === me.id ? m.user_b : m.user_a);
    if (!other) continue;
    out.push({
      ...m, incoming: m.user_b === me.id, other: publicUser(other),
      shared: compatibility(me, other).shared,
      canChat: m.status === "accepted" && canPeer(me.level, other.level),
    });
  }
  return json({ matches: out });
});
