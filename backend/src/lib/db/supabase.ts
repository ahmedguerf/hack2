import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { env } from "../env";
import type { Repo } from "../types";

/** Supabase (Postgres) store. Tables are defined in supabase/schema.sql. Server-side only (service role key). */
let client: SupabaseClient | null = null;
const sb = () => (client ??= createClient(env.supabaseUrl, env.supabaseKey, { auth: { persistSession: false } }));

function ok<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}
/** insert/update(...).select().single(): a row is guaranteed when there is no error. */
function row<T>(res: { data: T | null; error: { message: string } | null }): T {
  const d = ok(res);
  if (d === null) throw new Error("Row not found");
  return d;
}

export const supabaseRepo: Repo = {
  async createUser(u) { return row(await sb().from("users").insert(u).select().single()); },
  async getUserByEmail(email) { return ok(await sb().from("users").select().eq("email", email).maybeSingle()); },
  async getUserById(id) { return ok(await sb().from("users").select().eq("id", id).maybeSingle()); },
  async updateUser(id, patch) { return row(await sb().from("users").update(patch).eq("id", id).select().single()); },
  async listUsersByLevel(level) { return ok(await sb().from("users").select().eq("level", level).eq("role", "patient")) ?? []; },
  async listPatientsOfDoctor(doctorId) {
    return ok(await sb().from("users").select().eq("doctor_id", doctorId).order("created_at", { ascending: false })) ?? [];
  },

  async addCompletion(c) { ok(await sb().from("challenge_completions").insert(c)); },
  async listCompletions(userId) { return ok(await sb().from("challenge_completions").select().eq("user_id", userId)) ?? []; },

  async updateCompletion(id, patch) { ok(await sb().from("challenge_completions").update(patch).eq("id", id)); },
  async addProof(p) { ok(await sb().from("challenge_proofs").insert(p)); },
  async getProof(id) { return ok(await sb().from("challenge_proofs").select().eq("id", id).maybeSingle()); },
  async listProofs(userId, limit) { return ok(await sb().from("challenge_proofs").select().eq("user_id", userId).order("created_at", { ascending: false }).limit(limit)) ?? []; },
  async updateProof(id, patch) { ok(await sb().from("challenge_proofs").update(patch).eq("id", id)); },

  async addBadge(b) { ok(await sb().from("user_badges").insert(b)); },
  async listBadges(userId) { return ok(await sb().from("user_badges").select().eq("user_id", userId)) ?? []; },

  async addPracticeSession(s) { ok(await sb().from("practice_sessions").insert(s)); },
  async listPracticeSessions(userId) {
    return ok(await sb().from("practice_sessions").select().eq("user_id", userId).order("created_at", { ascending: false })) ?? [];
  },

  async addStressSession(s) { ok(await sb().from("stress_sessions").insert(s)); },
  async listStressSessions(userId) {
    return ok(await sb().from("stress_sessions").select().eq("user_id", userId).order("created_at", { ascending: false })) ?? [];
  },

  async createMatch(m) { return row(await sb().from("matches").insert(m).select().single()); },
  async getMatch(id) { return ok(await sb().from("matches").select().eq("id", id).maybeSingle()); },
  async listMatches(userId) {
    return ok(await sb().from("matches").select().or(`user_a.eq.${userId},user_b.eq.${userId}`)) ?? [];
  },
  async updateMatch(id, patch) { return row(await sb().from("matches").update(patch).eq("id", id).select().single()); },

  async addMessage(m) { ok(await sb().from("messages").insert(m)); },
  async listMessages(room, limit) {
    const rows = ok(await sb().from("messages").select().eq("room", room).order("created_at", { ascending: false }).limit(limit)) ?? [];
    return rows.reverse();
  },
  async createEvent(e) { return row(await sb().from("events").insert(e).select().single()); },
  async getEvent(id) { return ok(await sb().from("events").select().eq("id", id).maybeSingle()); },
  async listEvents(fromIso) { return ok(await sb().from("events").select().gte("starts_at", fromIso).order("starts_at", { ascending: true }).limit(200)) ?? []; },
  async deleteEvent(id) { ok(await sb().from("events").delete().eq("id", id)); },
  async addParticipant(p) { ok(await sb().from("event_participants").upsert(p, { onConflict: "event_id,user_id", ignoreDuplicates: true })); },
  async removeParticipant(eventId, userId) { ok(await sb().from("event_participants").delete().eq("event_id", eventId).eq("user_id", userId)); },
  async listParticipants(eventId) { return ok(await sb().from("event_participants").select().eq("event_id", eventId).order("created_at")) ?? []; },
  async listEventsOfUser(userId) { return (ok(await sb().from("event_participants").select("event_id").eq("user_id", userId)) ?? []).map((r: { event_id: string }) => r.event_id); },
  async addOuting(o) { ok(await sb().from("outings").insert(o)); },
  async listOutings(userId) { return ok(await sb().from("outings").select().eq("user_id", userId).order("created_at", { ascending: false })) ?? []; },

  async countMessagesByUser(userId, prefix) {
    const res = await sb().from("messages").select("id", { count: "exact", head: true }).eq("user_id", userId).like("room", `${prefix}%`);
    if (res.error) throw new Error(res.error.message);
    return res.count ?? 0;
  },
};
