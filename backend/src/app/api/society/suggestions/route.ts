import { requireUser } from "@/lib/auth";
import { assertFeature } from "@/lib/access";
import { json, route } from "@/lib/http";
import { suggestionsFor } from "@/lib/society";

/** Real-world outing suggestions for the signed-in patient (films in cinemas, events, activity ideas). */
export const GET = route(async (req: Request) => {
  const me = await requireUser(req);
  assertFeature(me, "outings");
  return json(await suggestionsFor(me));
});
