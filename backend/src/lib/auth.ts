import { SignJWT, jwtVerify } from "jose";
import { env } from "./env";
import { db } from "./db";
import { HttpError } from "./core";
import type { User, PublicUser } from "./types";

const key = () => new TextEncoder().encode(env.jwtSecret);

export async function signToken(userId: string) {
  return new SignJWT({}).setProtectedHeader({ alg: "HS256" }).setSubject(userId).setIssuedAt().setExpirationTime("7d").sign(key());
}

export async function verifyToken(token: string): Promise<string | null> {
  try {
    const { payload } = await jwtVerify(token, key());
    return payload.sub ?? null;
  } catch {
    return null;
  }
}

export async function userFromToken(token: string | undefined | null): Promise<User | null> {
  if (!token) return null;
  const id = await verifyToken(token);
  return id ? db.getUserById(id) : null;
}

export async function requireUser(req: Request): Promise<User> {
  const header = req.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  const user = await userFromToken(token);
  if (!user) throw new HttpError(401, "Not signed in");
  return user;
}

export function publicUser(u: User): PublicUser {
  const { password_hash: _p, email: _e, onboarding: _o, doctor_id: _d, city: _c, country: _k, ...rest } = u;
  return rest;
}

/** What the signed-in user sees about themselves (clinical notes stay with the doctor). */
export function selfUser(u: User) {
  const { password_hash: _p, onboarding: _o, ...rest } = u;
  return { ...rest, role: u.role ?? "patient" };
}

/** What a doctor sees about one of their patients. */
export function patientForDoctor(u: User) {
  const { password_hash: _p, ...rest } = u;
  return rest;
}

export async function requireDoctor(req: Request): Promise<User> {
  const user = await requireUser(req);
  if (user.role !== "doctor") throw new HttpError(403, "Doctors only");
  return user;
}

export async function requirePatientOf(doctor: User, patientId: string): Promise<User> {
  const p = await db.getUserById(patientId);
  if (!p || p.doctor_id !== doctor.id) throw new HttpError(404, "Patient not found");
  return p;
}
