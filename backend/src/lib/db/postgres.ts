import pg from "pg";
import { env } from "../env";
import type { Repo } from "../types";

/**
 * Direct Postgres store (Supabase database, connected with DATABASE_URL). Server-side only:
 * the connection uses the database password, so row level security does not apply.
 * Tables are defined in supabase/schema.sql.
 */

// Return dates as plain strings, like the JSON store: date -> "YYYY-MM-DD", timestamptz -> ISO string.
pg.types.setTypeParser(1082, (v: string) => v);
pg.types.setTypeParser(1184, (v: string) => new Date(v).toISOString());
pg.types.setTypeParser(1114, (v: string) => new Date(v + "Z").toISOString());

const g = globalThis as unknown as { __pgPool?: pg.Pool };
const pool = () =>
  (g.__pgPool ??= new pg.Pool({
    connectionString: env.databaseUrl,
    ssl: env.databaseUrl.includes("localhost") ? undefined : { rejectUnauthorized: false },
    max: 5,
  }));

/** Columns stored as jsonb: serialised explicitly (pg would turn a JS array into a Postgres array). */
const JSONB = new Set(["onboarding", "transcript", "feedback", "baseline", "timeline", "source"]);
const val = (k: string, v: unknown) => (JSONB.has(k) && v !== null && v !== undefined ? JSON.stringify(v) : v);
/** Only identifiers made of letters, digits and underscores are used as column names. */
const col = (k: string) => {
  if (!/^[a-z_][a-z0-9_]*$/.test(k)) throw new Error(`Bad column ${k}`);
  return `"${k}"`;
};

async function q<T>(sql: string, params: unknown[] = []): Promise<T[]> {
  return (await pool().query(sql, params)).rows as T[];
}

async function insert<T>(table: string, obj: object): Promise<T> {
  const entries = Object.entries(obj).filter(([, v]) => v !== undefined);
  const cols = entries.map(([k]) => col(k)).join(", ");
  const ph = entries.map((_, i) => `$${i + 1}`).join(", ");
  const rows = await q<T>(`insert into ${table} (${cols}) values (${ph}) returning *`, entries.map(([k, v]) => val(k, v)));
  return rows[0];
}

async function update<T>(table: string, id: string, patch: object): Promise<T> {
  const entries = Object.entries(patch).filter(([k, v]) => v !== undefined && k !== "id");
  if (!entries.length) {
    const cur = await q<T>(`select * from ${table} where id = $1`, [id]);
    if (!cur[0]) throw new Error("Row not found");
    return cur[0];
  }
  const set = entries.map(([k], i) => `${col(k)} = $${i + 2}`).join(", ");
  const rows = await q<T>(`update ${table} set ${set} where id = $1 returning *`, [id, ...entries.map(([k, v]) => val(k, v))]);
  if (!rows[0]) throw new Error("Row not found");
  return rows[0];
}

const one = <T>(rows: T[]) => rows[0] ?? null;

export const postgresRepo: Repo = {
  createUser: (u) => insert("users", u),
  async getUserByEmail(email) { return one(await q("select * from users where email = $1", [email])); },
  async getUserById(id) { return one(await q("select * from users where id = $1", [id])); },
  updateUser: (id, patch) => update("users", id, patch),
  listUsersByLevel: (level) => q("select * from users where level = $1 and role = 'patient'", [level]),
  listPatientsOfDoctor: (doctorId) => q("select * from users where doctor_id = $1 order by created_at desc", [doctorId]),

  async addCompletion(c) { await insert("challenge_completions", c); },
  listCompletions: (userId) => q("select * from challenge_completions where user_id = $1", [userId]),
  async updateCompletion(id, patch) { await update("challenge_completions", id, patch); },
  async addProof(p) { await insert("challenge_proofs", p); },
  async getProof(id) { return one(await q("select * from challenge_proofs where id = $1", [id])); },
  listProofs: (userId, limit) => q("select * from challenge_proofs where user_id = $1 order by created_at desc limit $2", [userId, limit]),
  async updateProof(id, patch) { await update("challenge_proofs", id, patch); },

  async addBadge(b) { await insert("user_badges", b); },
  listBadges: (userId) => q("select * from user_badges where user_id = $1", [userId]),

  async addPracticeSession(s) { await insert("practice_sessions", s); },
  listPracticeSessions: (userId) => q("select * from practice_sessions where user_id = $1 order by created_at desc", [userId]),

  async addStressSession(s) { await insert("stress_sessions", s); },
  listStressSessions: (userId) => q("select * from stress_sessions where user_id = $1 order by created_at desc", [userId]),

  createMatch: (m) => insert("matches", m),
  async getMatch(id) { return one(await q("select * from matches where id = $1", [id])); },
  listMatches: (userId) => q("select * from matches where user_a = $1 or user_b = $1", [userId]),
  updateMatch: (id, patch) => update("matches", id, patch),

  async addMessage(m) { await insert("messages", m); },
  async listMessages(room, limit) {
    const rows = await q<any>("select * from messages where room = $1 order by created_at desc limit $2", [room, limit]);
    return rows.reverse();
  },
  async countMessagesByUser(userId, prefix) {
    const rows = await q<{ n: string }>("select count(*) as n from messages where user_id = $1 and room like $2", [userId, `${prefix}%`]);
    return Number(rows[0]?.n ?? 0);
  },

  createEvent: (e) => insert("events", e),
  async getEvent(id) { return one(await q("select * from events where id = $1", [id])); },
  listEvents: (fromIso) => q("select * from events where starts_at >= $1 order by starts_at asc limit 200", [fromIso]),
  async deleteEvent(id) { await q("delete from events where id = $1", [id]); },
  async addParticipant(p) { await q("insert into event_participants (event_id, user_id, display_name, created_at) values ($1,$2,$3,$4) on conflict do nothing", [p.event_id, p.user_id, p.display_name, p.created_at]); },
  async removeParticipant(eventId, userId) { await q("delete from event_participants where event_id = $1 and user_id = $2", [eventId, userId]); },
  listParticipants: (eventId) => q("select * from event_participants where event_id = $1 order by created_at", [eventId]),
  async listEventsOfUser(userId) { return (await q<{ event_id: string }>("select event_id from event_participants where user_id = $1", [userId])).map((r) => r.event_id); },

  async addOuting(o) { await insert("outings", o); },
  listOutings: (userId) => q("select * from outings where user_id = $1 order by created_at desc", [userId]),
};
