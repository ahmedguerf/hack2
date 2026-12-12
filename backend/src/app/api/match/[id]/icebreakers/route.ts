import { requireUser } from "@/lib/auth";
import { json, route } from "@/lib/http";
import { assertCanDm } from "@/lib/realtime";
import { icebreakers } from "@/lib/ai/agents";

/** Icebreaker agent: first-message ideas for an accepted match (same level rules as the chat). */
export const GET = route(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const me = await requireUser(req);
  const { other } = await assertCanDm(me, (await params).id);
  return json({ openers: await icebreakers(me, other) });
});
