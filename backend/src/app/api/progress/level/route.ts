import { db } from "@/lib/db";
import { requireUser, selfUser } from "@/lib/auth";
import { body, HttpError, json, route } from "@/lib/http";
import { userUnlockedLevel } from "@/lib/gamification";
import type { Level } from "@/lib/types";

/** Progression is voluntary: the user chooses to move to any level they have unlocked (or back down). */
export const POST = route(async (req: Request) => {
  const me = await requireUser(req);
  const { level } = await body<{ level: number }>(req);
  if (![1, 2, 3].includes(level)) throw new HttpError(400, "Level must be 1, 2 or 3");
  if (level > userUnlockedLevel(me)) throw new HttpError(403, "This level isn't unlocked yet");
  return json({ user: selfUser(await db.updateUser(me.id, { level: level as Level })) });
});
