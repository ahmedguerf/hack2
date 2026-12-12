import { db } from "@/lib/db";
import { requireUser, selfUser } from "@/lib/auth";
import { body, json, route } from "@/lib/http";
import type { User } from "@/lib/types";

export const GET = route(async (req: Request) => json({ user: selfUser(await requireUser(req)) }));

const EDITABLE = ["display_name", "interests", "language", "availability", "comm_prefs"] as const;
export const PATCH = route(async (req: Request) => {
  const me = await requireUser(req);
  const b = await body<Partial<User>>(req);
  const patch: Partial<User> = {};
  for (const k of EDITABLE) if (b[k] !== undefined) (patch as Record<string, unknown>)[k] = b[k];
  return json({ user: selfUser(await db.updateUser(me.id, patch)) });
});
