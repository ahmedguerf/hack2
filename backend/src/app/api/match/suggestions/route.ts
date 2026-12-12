import { requireUser } from "@/lib/auth";
import { HttpError, json, route } from "@/lib/http";
import { suggestions } from "@/lib/matching";

export const GET = route(async (req: Request) => {
  const me = await requireUser(req);
  if (me.level < 2) throw new HttpError(403, "Matching opens at Level 2 (Connect). Keep practising — you'll get there at your own pace.");
  return json({ suggestions: await suggestions(me) });
});
