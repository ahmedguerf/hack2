import { assertFeature } from "@/lib/access";
import { requireUser } from "@/lib/auth";
import { json, route } from "@/lib/http";
import { suggestions } from "@/lib/matching";

export const GET = route(async (req: Request) => {
  const me = await requireUser(req);
  assertFeature(me, "connect");
  return json({ suggestions: await suggestions(me) });
});
