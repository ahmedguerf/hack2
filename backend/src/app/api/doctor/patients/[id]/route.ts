import bcrypt from "bcryptjs";
import { isValidated } from "@/lib/types";
import { db } from "@/lib/db";
import { patientForDoctor, requireDoctor, requirePatientOf } from "@/lib/auth";
import { body, HttpError, json, now, route } from "@/lib/http";
import { CHALLENGES, userUnlockedLevel } from "@/lib/gamification";
import { composureTrend } from "@/lib/composure";
import type { Clinical, Level, User } from "@/lib/types";

type Ctx = { params: Promise<{ id: string }> };

/** Patient detail for their doctor: profile, clinical data, progress, recent sessions. */
export const GET = route(async (req: Request, { params }: Ctx) => {
  const doctor = await requireDoctor(req);
  const p = await requirePatientOf(doctor, (await params).id);
  const [sessions, stress, badges, completions] = await Promise.all([
    db.listPracticeSessions(p.id), db.listStressSessions(p.id), db.listBadges(p.id), db.listCompletions(p.id).then((cs) => cs.filter(isValidated)),
  ]);
  return json({
    patient: patientForDoctor(p),
    unlockedLevel: userUnlockedLevel(p),
    stats: { challengesCompleted: completions.length, badges: badges.length, simulations: sessions.filter((s) => s.kind === "meeting").length },
    recentSessions: sessions.slice(0, 10).map(({ transcript: _t, ...s }) => s),
    composureTrend: composureTrend(stress),
    proofs: (await db.listProofs(p.id, 20)).map(({ image: _i, ...x }) => ({ ...x, challenge_title: CHALLENGES.find((c) => c.id === x.challenge_id)?.title ?? x.challenge_id })),
  });
});

type Body = { level?: number; clinical?: Clinical; password?: string; city?: string; country?: string; interests?: string[] };

/** Change the patient's level (after a follow-up), update clinical notes, or reset the password. */
export const PATCH = route(async (req: Request, { params }: Ctx) => {
  const doctor = await requireDoctor(req);
  const p = await requirePatientOf(doctor, (await params).id);
  const b = await body<Body>(req);
  const patch: Partial<User> = {};
  if (b.level !== undefined) {
    if (![1, 2, 3].includes(b.level)) throw new HttpError(400, "Level must be 1, 2 or 3");
    patch.assigned_level = b.level as Level;
    patch.level = b.level as Level;
  }
  if (b.city !== undefined) patch.city = b.city.trim().slice(0, 80) || null;
  if (b.country !== undefined) patch.country = b.country.trim().toUpperCase().slice(0, 2) || null;
  if (Array.isArray(b.interests)) patch.interests = b.interests.map(String).slice(0, 12);
  if (b.clinical) patch.onboarding = { ...p.onboarding, ...b.clinical, assessed_at: now() };
  if (b.password !== undefined) {
    if (b.password.length < 8) throw new HttpError(400, "Password must be at least 8 characters");
    patch.password_hash = await bcrypt.hash(b.password, 10);
  }
  return json({ patient: patientForDoctor(await db.updateUser(p.id, patch)) });
});
