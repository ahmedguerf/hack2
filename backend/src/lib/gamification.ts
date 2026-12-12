import { db } from "./db";
import { now, today, uid } from "./core";
import { isValidated, type ChallengeProof, type Level, type User } from "./types";
import { HttpError } from "./core";

export const LEVELS = [
  { level: 1 as Level, name: "Practice", minXp: 0, description: "Private practice with AI" },
  { level: 2 as Level, name: "Connect", minXp: 300, description: "Matching and 1:1 conversations" },
  { level: 3 as Level, name: "Community", minXp: 800, description: "Events and themed group activities" },
];

export function unlockedLevel(xp: number): Level {
  return [...LEVELS].reverse().find((l) => xp >= l.minXp)!.level;
}

/** Highest level a patient may switch to: the level their doctor assigned, or higher if earned with XP. */
export function userUnlockedLevel(u: Pick<User, "xp" | "assigned_level">): Level {
  return Math.max(u.assigned_level ?? 1, unlockedLevel(u.xp)) as Level;
}

/**
 * Events are emitted by the app ("chat_session", "meeting_session:job_interview", ...).
 * A challenge with `event` completes automatically the first time that event happens on a day it is offered.
 * A challenge with event null is completed manually by the user (e.g. reflections).
 */
export type Difficulty = "easy" | "medium" | "hard";
export const DIFFICULTY: Record<Level, Difficulty> = { 1: "easy", 2: "medium", 3: "hard" };

/**
 * Each challenge belongs to ONE level (`minLevel`, kept for compatibility) and so to one difficulty:
 * Level 1 = easy (private practice), Level 2 = medium (first contacts, outings), Level 3 = hard (groups, events,
 * demanding simulations). The daily draw only uses the patient's current level.
 */
export interface Challenge {
  id: string; title: string; description: string; xp: number; minLevel: Level; difficulty: Difficulty;
  event: string | null; category: "practice" | "calm" | "connect" | "community" | "reflect" | "outing";
}

type Def = Omit<Challenge, "minLevel" | "difficulty">;
const tier = (level: Level, defs: Def[]): Challenge[] => defs.map((d) => ({ ...d, minLevel: level, difficulty: DIFFICULTY[level] }));

export const CHALLENGES: Challenge[] = [
  // ---------- Level 1 · easy: private, low-pressure practice ----------
  ...tier(1, [
    { id: "warmup_chat", title: "Warm-up with Sage", description: "Exchange 3 messages with Sage, your AI guide.", xp: 20, event: "chat_session", category: "practice" },
    { id: "voice_chat", title: "Use your voice", description: "Send 3 voice replies to Sage instead of typing.", xp: 30, event: "chat_voice", category: "practice" },
    { id: "breathing", title: "Breathe it out", description: "Complete a guided breathing break (3 slow breaths).", xp: 20, event: "breathing_done", category: "calm" },
    { id: "save_chat", title: "Keep a memory", description: "Save a conversation with Sage so it remembers your progress.", xp: 25, event: "chat_saved", category: "practice" },
    { id: "reflection", title: "Small win", description: "Write down one thing you did well today.", xp: 20, event: null, category: "reflect" },
    { id: "smalltalk_sim", title: "Small talk", description: "Chat with someone new at a virtual meetup simulation.", xp: 40, event: "meeting_session:small_talk", category: "practice" },
    { id: "interview_sim", title: "Interview rehearsal", description: "Complete a job interview simulation.", xp: 50, event: "meeting_session:job_interview", category: "practice" },
    { id: "example_answer", title: "Show, don't tell", description: "Give a concrete example in a simulation.", xp: 40, event: "example_given", category: "practice" },
    { id: "calm_session", title: "Stay grounded", description: "Finish a simulation with good posture and voice (average 60/100 or more).", xp: 40, event: "calm_session", category: "calm" },
  ]),
  // ---------- Level 2 · medium: first real contacts, outings, harder simulations ----------
  ...tier(2, [
    { id: "community_hello", title: "Say hello", description: "Post a message in a community room.", xp: 50, event: "community_message", category: "community" },
    { id: "match_request", title: "Reach out", description: "Send or accept a match request.", xp: 50, event: "match_request", category: "connect" },
    { id: "match_message", title: "First words", description: "Send a message to one of your matches.", xp: 60, event: "dm_message", category: "connect" },
    { id: "share_outing", title: "Plan together", description: "Share an outing idea with one of your matches.", xp: 50, event: "outing_shared", category: "outing" },
    { id: "solo_outing", title: "Out in the world", description: "Go to an outing (cinema, exhibition, market...) and check in.", xp: 80, event: "outing_done", category: "outing" },
    { id: "presentation_sim", title: "One-minute pitch", description: "Present a topic you like in the presentation simulation.", xp: 70, event: "meeting_session:presentation", category: "practice" },
    { id: "debate_sim", title: "Share an opinion", description: "Defend a point of view in a friendly debate simulation.", xp: 70, event: "meeting_session:debate", category: "practice" },
    { id: "group_sim", title: "Group discussion", description: "Take part in a group discussion simulation.", xp: 70, event: "meeting_session:group_discussion", category: "practice" },
    { id: "calm_pace", title: "Steady pace", description: "Finish a simulation speaking at a calm pace (110-160 words/min).", xp: 60, event: "calm_pace", category: "calm" },
    { id: "outing_reflect", title: "What went well?", description: "Think of your last outing: write down one thing that went better than expected.", xp: 40, event: null, category: "reflect" },
  ]),
  // ---------- Level 3 · hard: groups, hosting, demanding performance ----------
  ...tier(3, [
    { id: "event_rsvp", title: "Count me in", description: "Join a community event.", xp: 100, event: "event_join", category: "community" },
    { id: "event_host", title: "Host it", description: "Create a community event others can join.", xp: 150, event: "event_create", category: "community" },
    { id: "event_chat", title: "Hi, group!", description: "Write in a community event's group chat.", xp: 80, event: "event_message", category: "community" },
    { id: "event_join", title: "Weekly event", description: "Join this week's community event room and say something.", xp: 100, event: "community_event_message", category: "community" },
    { id: "match_outing", title: "Better together", description: "Do an outing with a match and check in.", xp: 130, event: "outing_with_match", category: "outing" },
    { id: "group_outing", title: "Group outing", description: "Go to an outing with a group and check in.", xp: 150, event: "outing_group", category: "outing" },
    { id: "calm_master", title: "Calm and confident", description: "Finish a simulation with posture AND voice both at 75/100 or more.", xp: 120, event: "calm_session_strong", category: "calm" },
    { id: "steady_session", title: "No pause needed", description: "Give 5 or more answers in one simulation with the coach on, without needing a calm break.", xp: 120, event: "steady_session", category: "practice" },
  ]),
];

/** Base XP for activities, granted whether or not a challenge is attached. */
const ACTIVITY_XP: Record<string, number> = {
  chat_session: 10, "meeting_session": 20, calm_session: 10, community_message: 2, dm_message: 2, match_request: 5,
  outing_done: 30, event_join: 10, event_create: 20, event_message: 2, breathing_done: 3, chat_saved: 5,
};

export interface Badge { id: string; title: string; description: string; icon: string }
export const BADGES: Badge[] = [
  { id: "first_step", title: "First step", description: "Complete your first challenge.", icon: "footprints" },
  { id: "first_words", title: "First words", description: "Finish a conversation with Sage.", icon: "message-circle" },
  { id: "interview_ready", title: "Interview ready", description: "Complete 3 interview simulations.", icon: "briefcase" },
  { id: "on_stage", title: "On stage", description: "Complete 3 presentation simulations.", icon: "presentation" },
  { id: "calm_mind", title: "Calm mind", description: "Finish 3 simulations with good posture and voice (60/100 or more).", icon: "leaf" },
  { id: "streak_3", title: "3-day streak", description: "Be active 3 days in a row.", icon: "flame" },
  { id: "streak_7", title: "7-day streak", description: "Be active 7 days in a row.", icon: "flame" },
  { id: "level_2", title: "Ready to connect", description: "Unlock Level 2.", icon: "users" },
  { id: "level_3", title: "Community member", description: "Unlock Level 3.", icon: "heart" },
  { id: "first_match", title: "New connection", description: "Have a match accepted.", icon: "handshake" },
  { id: "community_voice", title: "Community voice", description: "Post 10 community messages.", icon: "megaphone" },
  { id: "brave_step", title: "Brave step", description: "Check in after your first real-world outing.", icon: "map-pin" },
  { id: "explorer", title: "Explorer", description: "Check in after 5 outings.", icon: "compass" },
  { id: "host", title: "Host", description: "Host a community event.", icon: "calendar" },
  { id: "team_player", title: "Team player", description: "Join 3 community events.", icon: "users-round" },
];

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** 4 daily challenges, deterministic per user + day, drawn from the user's own level (= difficulty) only. */
export function dailyChallenges(user: User, date = today()): Challenge[] {
  const eligible = CHALLENGES.filter((c) => c.minLevel === user.level);
  return [...eligible].sort((a, b) => hash(user.id + date + a.id) - hash(user.id + date + b.id)).slice(0, 4);
}

function nextStreak(user: User, date: string) {
  if (user.last_active_date === date) return user.streak;
  const y = new Date(date); y.setUTCDate(y.getUTCDate() - 1);
  return user.last_active_date === y.toISOString().slice(0, 10) ? user.streak + 1 : 1;
}

export interface ProgressDelta { xpGained: number; completed: Challenge[]; awaiting: Challenge[]; newBadges: Badge[]; user: User }

async function grant(user: User, xp: number) {
  const date = today();
  return db.updateUser(user.id, { xp: user.xp + xp, streak: nextStreak(user, date), last_active_date: date });
}

/**
 * Record app events: grants activity XP; a daily challenge matching the event becomes "awaiting_proof"
 * (its XP is granted when the patient sends the photo proof); then badges are evaluated.
 */
export async function recordEvents(userId: string, events: string[]): Promise<ProgressDelta> {
  let user = (await db.getUserById(userId))!;
  const date = today();
  const done = new Set((await db.listCompletions(userId)).filter((c) => c.date === date && c.status !== "rejected").map((c) => c.challenge_id));
  const awaiting: Challenge[] = [];
  let xp = 0;

  for (const ev of events) xp += ACTIVITY_XP[ev] ?? ACTIVITY_XP[ev.split(":")[0]] ?? 0;
  for (const c of dailyChallenges(user, date)) {
    if (!c.event || done.has(c.id) || !events.includes(c.event)) continue;
    await db.addCompletion({ id: uid(), user_id: userId, challenge_id: c.id, date, xp: c.xp, created_at: now(), status: "awaiting_proof", proof_id: null });
    awaiting.push(c);
  }
  if (xp > 0) user = await grant(user, xp);
  const newBadges = await evaluateBadges(user);
  return { xpGained: xp, completed: [], awaiting, newBadges, user };
}

const IMAGE_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const MAX_IMAGE = 1_400_000; // characters of base64 (~1 MB)

/** Validate a challenge with a photo proof: completes it, grants its XP. Manual challenges are validated directly. */
export async function submitProof(user: User, challengeId: string, image: string, note?: string | null): Promise<ProgressDelta & { proofId: string }> {
  if (typeof image !== "string" || !IMAGE_RE.test(image)) throw new HttpError(400, "Send a photo (JPEG, PNG or WebP)");
  if (image.length > MAX_IMAGE) throw new HttpError(413, "Photo too large (max ~1 MB)");
  const date = today();
  const c = dailyChallenges(user, date).find((x) => x.id === challengeId);
  if (!c) throw new HttpError(404, "This challenge isn't in your challenges today");
  const today_ = (await db.listCompletions(user.id)).filter((x) => x.date === date && x.challenge_id === c.id);
  if (today_.some(isValidated)) throw new HttpError(409, "Already validated today");
  let completion = today_.find((x) => x.status === "awaiting_proof");
  if (!completion) {
    if (c.event) throw new HttpError(400, "Do the challenge first: it becomes ready for a photo once the app sees it done");
    completion = { id: uid(), user_id: user.id, challenge_id: c.id, date, xp: c.xp, created_at: now(), status: "awaiting_proof", proof_id: null };
    await db.addCompletion(completion);
  }
  const proof: ChallengeProof = { id: uid(), user_id: user.id, challenge_id: c.id, completion_id: completion.id, date, image, note: note?.slice(0, 500) || null, status: "submitted", review_note: null, reviewed_at: null, created_at: now() };
  await db.addProof(proof);
  await db.updateCompletion(completion.id, { status: "completed", proof_id: proof.id });
  const updated = await grant(user, c.xp);
  return { xpGained: c.xp, completed: [c], awaiting: [], newBadges: await evaluateBadges(updated), user: updated, proofId: proof.id };
}

/** Doctor rejects a proof: the challenge is no longer validated and its XP is removed. */
export async function rejectProof(proof: ChallengeProof, reviewNote: string | null) {
  if (proof.status === "rejected") return;
  await db.updateProof(proof.id, { status: "rejected", review_note: reviewNote, reviewed_at: now() });
  const comp = (await db.listCompletions(proof.user_id)).find((c) => c.id === proof.completion_id);
  if (comp && isValidated(comp)) {
    await db.updateCompletion(comp.id, { status: "rejected" });
    const u = await db.getUserById(proof.user_id);
    if (u) await db.updateUser(u.id, { xp: Math.max(0, u.xp - comp.xp) });
  }
}

export async function evaluateBadges(user: User): Promise<Badge[]> {
  const [owned, completions, practice, stress, matches, communityCount, outings, joined, events] = await Promise.all([
    db.listBadges(user.id), db.listCompletions(user.id).then((cs) => cs.filter(isValidated)), db.listPracticeSessions(user.id),
    db.listStressSessions(user.id), db.listMatches(user.id), db.countMessagesByUser(user.id, "community:"),
    db.listOutings(user.id), db.listEventsOfUser(user.id), db.listEvents("1970-01-01T00:00:00Z"),
  ]);
  const has = new Set(owned.map((b) => b.badge_id));
  const count = (scenario: string) => practice.filter((p) => p.scenario === scenario).length;
  const unlocked = userUnlockedLevel(user);
  const rules: Record<string, boolean> = {
    first_step: completions.length >= 1,
    first_words: practice.some((p) => p.kind === "chat"),
    interview_ready: count("job_interview") >= 3,
    on_stage: count("presentation") >= 3,
    calm_mind: stress.filter((s) => (s.avg_posture != null || s.avg_voice != null) && s.avg_score >= 60).length >= 3,
    streak_3: user.streak >= 3,
    streak_7: user.streak >= 7,
    level_2: unlocked >= 2,
    level_3: unlocked >= 3,
    first_match: matches.some((m) => m.status === "accepted"),
    community_voice: communityCount >= 10,
    brave_step: outings.length >= 1,
    explorer: outings.length >= 5,
    host: events.some((e) => e.host_id === user.id),
    team_player: joined.length >= 3,
  };
  const earned = BADGES.filter((b) => rules[b.id] && !has.has(b.id));
  for (const b of earned) await db.addBadge({ id: uid(), user_id: user.id, badge_id: b.id, created_at: now() });
  return earned;
}
