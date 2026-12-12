import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { signToken, selfUser } from "@/lib/auth";
import { body, HttpError, json, route } from "@/lib/http";

export const POST = route(async (req: Request) => {
  const b = await body<{ email: string; password: string }>(req);
  const user = await db.getUserByEmail(b.email?.trim().toLowerCase() ?? "");
  if (!user || !(await bcrypt.compare(b.password ?? "", user.password_hash))) throw new HttpError(401, "Wrong email or password");
  return json({ token: await signToken(user.id), user: selfUser(user) });
});
