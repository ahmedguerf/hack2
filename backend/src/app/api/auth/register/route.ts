import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { signToken, selfUser } from "@/lib/auth";
import { body, HttpError, json, now, route, uid } from "@/lib/http";

/**
 * Doctor sign-up only. Patients don't register themselves: their doctor creates their account
 * (POST /api/doctor/patients) and gives them their email and password.
 */
type Body = { email: string; password: string; display_name: string; invite_code: string };

export const POST = route(async (req: Request) => {
  const b = await body<Body>(req);
  if (!env.doctorInviteCode || b.invite_code?.trim() !== env.doctorInviteCode) throw new HttpError(403, "Invalid professional invite code");
  const email = b.email?.trim().toLowerCase();
  if (!email || !/^\S+@\S+\.\S+$/.test(email)) throw new HttpError(400, "A valid email is required");
  if (!b.password || b.password.length < 8) throw new HttpError(400, "Password must be at least 8 characters");
  if (!b.display_name?.trim()) throw new HttpError(400, "Name is required");
  if (await db.getUserByEmail(email)) throw new HttpError(409, "An account already exists with this email");

  const user = await db.createUser({
    id: uid(), role: "doctor", doctor_id: null, assigned_level: 1, email, password_hash: await bcrypt.hash(b.password, 10),
    display_name: b.display_name.trim().slice(0, 60), interests: [], language: "en", availability: "", comm_prefs: [],
    xp: 0, level: 1, streak: 0, last_active_date: null, onboarding: {}, created_at: now(),
  });
  return json({ token: await signToken(user.id), user: selfUser(user) }, 201);
});
