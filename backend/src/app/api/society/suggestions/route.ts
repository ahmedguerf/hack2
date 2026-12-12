import { requireUser } from "@/lib/auth";
import { HttpError, json, route } from "@/lib/http";
import { suggestionsFor } from "@/lib/society";

/** Real-world outing suggestions for the signed-in patient (films in cinemas, events, activity ideas). */
export const GET = route(async (req: Request) => {
  const me = await requireUser(req);
  if (me.role === "doctor") throw new HttpError(403, "For patients");
  return json(await suggestionsFor(me));
});
