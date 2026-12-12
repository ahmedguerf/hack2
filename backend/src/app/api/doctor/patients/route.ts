import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { patientForDoctor, requireDoctor } from "@/lib/auth";
import { body, HttpError, json, now, route, uid } from "@/lib/http";
import type { Clinical, Level } from "@/lib/types";

/** The doctor's patients, with a progress summary. */
export const GET = route(async (req: Request) => {
  const doctor = await requireDoctor(req);
  const patients = await db.listPatientsOfDoctor(doctor.id);
  const rows = await Promise.all(patients.map(async (p) => {
    const [sessions, stress] = await Promise.all([db.listPracticeSessions(p.id), db.listStressSessions(p.id)]);
    return {
      ...patientForDoctor(p),
      stats: {
        simulations: sessions.filter((s) => s.kind === "meeting").length,
        avgStress: stress.length ? Math.round(stress.reduce((a, s) => a + s.avg_score, 0) / stress.length) : null,
      },
    };
  }));
  return json({ patients: rows });
});

type Body = {
  display_name: string; email: string; password: string;
  language?: string; interests?: string[]; availability?: string; comm_prefs?: string[];
  city?: string; country?: string;
  level: number; clinical?: Clinical;
};

/** Create a patient account after examination. The doctor then hands the email + password to the patient. */
export const POST = route(async (req: Request) => {
  const doctor = await requireDoctor(req);
  const b = await body<Body>(req);
  const email = b.email?.trim().toLowerCase();
  if (!b.display_name?.trim()) throw new HttpError(400, "Patient name (or pseudonym) is required");
  if (!email || !/^\S+@\S+\.\S+$/.test(email)) throw new HttpError(400, "A valid email is required");
  if (!b.password || b.password.length < 8) throw new HttpError(400, "Password must be at least 8 characters");
  if (![1, 2, 3].includes(b.level)) throw new HttpError(400, "Level must be 1, 2 or 3");
  if (await db.getUserByEmail(email)) throw new HttpError(409, "An account already exists with this email");

  const level = b.level as Level;
  const patient = await db.createUser({
    id: uid(), role: "patient", doctor_id: doctor.id, assigned_level: level, level,
    email, password_hash: await bcrypt.hash(b.password, 10),
    display_name: b.display_name.trim().slice(0, 40),
    interests: (b.interests ?? []).slice(0, 12), language: b.language ?? "en",
    availability: b.availability ?? "evenings", comm_prefs: b.comm_prefs?.length ? b.comm_prefs : ["text"],
    city: b.city?.trim().slice(0, 80) || null, country: b.country?.trim().toUpperCase().slice(0, 2) || null,
    xp: 0, streak: 0, last_active_date: null,
    onboarding: { ...(b.clinical ?? {}), assessed_at: now() }, created_at: now(),
  });
  return json({ patient: patientForDoctor(patient) }, 201);
});
