import { db } from "../db";
import { complete, parseJson, type ChatMessage } from "./llm";
import { KNOWLEDGE, retrieve, tokenize, type KnowledgeDoc } from "./knowledge";
import { SAGE_PROMPT } from "./scenarios";
import type { PracticeSession, User } from "../types";

/**
 * Sage = LLM + context:
 *  - RAG: the most relevant notes from the knowledge base for the current conversation,
 *  - memory: summaries of the user's previous saved conversations,
 *  - practice context: last simulation feedback and stress, profile (interests, level, language).
 * Without an LLM key, `localReply` answers from the same context (retrieval + reflection), never from a fixed script.
 */

export type Msg = { role: "user" | "assistant"; content: string };
export interface ChatSummary { summary: string; topics: string[]; next_goal: string | null }

const LANG: Record<string, string> = { en: "English", fr: "French", ar: "Arabic", es: "Spanish", de: "German" };

export interface SageContext { notes: KnowledgeDoc[]; system: string; memory: ChatSummary[] }

export async function buildContext(me: User, history: Msg[]): Promise<SageContext> {
  const users = history.filter((m) => m.role === "user").map((m) => m.content);
  // retrieval query: the last message weighs most, the previous ones add context
  const notes = retrieve(users.at(-1) ?? "", 3, 1.2, users.slice(-3, -1).join(" ")).map((r) => r.doc);

  const sessions = await db.listPracticeSessions(me.id);
  const memory = sessions.filter((s) => s.kind === "chat" && (s.feedback as Partial<ChatSummary> | null)?.summary)
    .slice(0, 3).map((s) => s.feedback as unknown as ChatSummary);
  const lastSim = sessions.find((s) => s.kind === "meeting");
  const simFb = lastSim?.feedback as { summary?: string; suggestions?: string[]; composure?: { posture: number | null; voice: number | null } } | null;

  const lines = [
    SAGE_PROMPT,
    "",
    "## About the user",
    `Name: ${me.display_name}. Platform level: ${me.level} (1 = private AI practice only; 2 = also community rooms, 1:1 connections and real-world outings; 3 = also community group events). Only suggest features open at their level. Interests: ${me.interests.join(", ") || "not set"}. Streak: ${me.streak} day(s).`,
    `Reply in ${LANG[me.language] ?? "the user's language"} unless the user writes in another language.`,
  ];
  if (memory.length) {
    lines.push("", "## Memory of previous conversations (most recent first)");
    memory.forEach((m, i) => lines.push(`${i + 1}. ${m.summary}${m.next_goal ? ` Goal they set: ${m.next_goal}` : ""}`));
  }
  if (lastSim && simFb?.summary) {
    lines.push("", "## Last practice simulation", `${lastSim.scenario.replace("_", " ")} on ${lastSim.created_at.slice(0, 10)}: ${simFb.summary}` +
      (simFb.suggestions?.length ? ` Suggested to work on: ${simFb.suggestions.join("; ")}.` : "") +
      (simFb?.composure?.posture != null || simFb?.composure?.voice != null ? ` Composure (0-100, higher = better): posture ${simFb?.composure?.posture ?? "—"}, voice ${simFb?.composure?.voice ?? "—"}.` : ""));
  }
  if (notes.length) {
    lines.push("", "## Reference notes (use them when relevant; paraphrase naturally, never list them or mention 'notes')");
    notes.forEach((n) => lines.push(`- ${n.title}: ${n.text}`));
  }
  lines.push("", "## How to answer",
    "- Keep it brief: 1 short sentence reacting to what the user just said (their own words), optionally 1 short tip, then ONE short question. Never more than 2-3 sentences.",
    "- When the user wants to practise a situation, role-play it with them: play the other person and stay in character for a few turns, then give one short tip.",
    "- Use the memory to follow up on past goals naturally (\"Last time you wanted to...\"). Never invent facts about the user.");
  return { notes, memory, system: lines.join("\n") };
}

/* ---------------- local engine (no LLM key) ---------------- */

const pick = <T,>(arr: T[], seed: number) => arr[Math.abs(seed) % arr.length];
const firstSentences = (t: string, n = 2) => (t.match(/[^.!?]+[.!?]+/g) ?? [t]).slice(0, n).map((x) => x.trim()).join(" ");
const clip = (s: string, n = 60) => (s.length > n ? s.slice(0, n).replace(/\s+\S*$/, "") + "…" : s);

function reflect(text: string): string | null {
  const t = text.trim().replace(/[.!]+$/, "");
  let m;
  if ((m = t.match(/\bi(?:'m| am) (?:so |really |very |a bit |quite )?(nervous|anxious|scared|afraid|worried|stressed|shy|tired|sad|lonely|happy|excited|ok|okay|fine|good)\b(?: (?:about|of|for|with|before) (.+))?/i)))
    return m[2] ? `Feeling ${m[1].toLowerCase()} about ${clip(m[2])} makes sense.` : `Thanks for telling me you feel ${m[1].toLowerCase()}.`;
  if ((m = t.match(/\bi feel (?:like )?(.+)/i))) return `It sounds like you feel ${clip(m[1])}.`;
  if ((m = t.match(/\bi(?:'d| would) like to (.+)|\bi want to (.+)|\bhelp me (.+)/i))) return `You'd like to ${clip(m[1] ?? m[2] ?? m[3])}. That's a good goal.`;
  if ((m = t.match(/\bi (?:have|got) (?:a |an )?(.+?) (?:tomorrow|today|next week|soon|on \w+)/i))) return `So you have ${clip(m[1])} coming up.`;
  if ((m = t.match(/\bi (?:can'?t|cannot|don'?t know how to) (.+)/i))) return `Finding it hard to ${clip(m[1])} is really common, and it can be practised.`;
  if (/\b(no|nothing|idk|i don'?t know|not sure|whatever)\b/i.test(t) && t.split(/\s+/).length <= 5) return "That's okay, we can take it slowly.";
  return null;
}

export function localReply(me: User, history: Msg[], ctx: SageContext): string {
  const userMsgs = history.filter((m) => m.role === "user");
  const last = userMsgs.at(-1)?.content ?? "";
  const seed = userMsgs.length + last.length;
  const said = history.filter((m) => m.role === "assistant").map((m) => m.content).join(" ");

  if (/suicid|kill myself|self.?harm|hurt myself|end my life|want to die/i.test(last))
    return "I'm really glad you told me. You deserve support right now: please contact your local emergency number or a crisis line, and reach out to your doctor or someone you trust. I'm here to keep talking with you too.";

  // greeting / very first message without a topic
  if (/^(hi|hello|hey|salut|bonjour|good (morning|evening|afternoon))\b/i.test(last) && tokenize(last).length <= 2) {
    const goal = ctx.memory[0]?.next_goal;
    return goal ? `Hi ${me.display_name}, good to see you again. Last time you wanted to ${goal.replace(/^to /, "").replace(/\.$/, "")}. How did that go?`
      : `Hi ${me.display_name}! What kind of conversation would you like to practise today: small talk, an interview, a presentation, or something else?`;
  }

  // avoid repeating the note used in the previous answer
  const note = ctx.notes.find((n) => !said.includes(firstSentences(n.text, 1))) ?? null;
  const parts: string[] = [];
  parts.push(reflect(last) ?? pick(["I hear you.", "Thanks for sharing that.", "Okay, let's look at that together."], seed));
  if (note) {
    parts.push(firstSentences(note.text, 1));
    parts.push(note.ask ?? pick(["How does that sound to you?", "Would you like to try it now?", "Which part feels hardest for you?"], seed));
  } else {
    const words = tokenize(last).filter((w) => w.length > 3);
    const interest = me.interests[seed % Math.max(1, me.interests.length)];
    if (words.length) parts.push(`Tell me a bit more about ${clip(last.match(new RegExp(`\\b${words[0]}\\w*`, "i"))?.[0] ?? words[0], 30)}: what happens, and how do you usually react?`);
    else if (interest) parts.push(`We could practise with something you enjoy. What's one thing you'd tell a new friend about ${interest.toLowerCase()}?`);
    else parts.push("What's a situation this week where you'd like to feel more comfortable talking?");
  }
  return parts.join(" ");
}

/* ---------------- memory: summary of a saved conversation ---------------- */

export async function summarise(me: User, messages: Msg[]): Promise<ChatSummary> {
  const userText = messages.filter((m) => m.role === "user").map((m) => m.content).join(" ");
  const topics = retrieve(userText, 3, 1).map((r) => r.doc.title);
  const goalLine = messages.filter((m) => m.role === "user").map((m) => m.content).find((c) => /\b(want to|would like to|i'?d like to|goal|try to|going to)\b/i.test(c));
  const fallback: ChatSummary = {
    summary: `${me.display_name} talked about ${topics.length ? topics.join(", ").toLowerCase() : clip(userText, 80) || "how they feel"} (${messages.filter((m) => m.role === "user").length} messages).`,
    topics,
    next_goal: goalLine ? clip(goalLine.replace(/^.*?\b(want to|would like to|i'?d like to|try to|going to)\b/i, "").trim(), 80) : null,
  };
  const transcript = messages.slice(-30).map((m) => `${m.role === "user" ? "User" : "Sage"}: ${m.content}`).join("\n");
  const r = parseJson<ChatSummary>(await complete([
    { role: "system", content: "You write short memory notes for a supportive conversation-practice coach. Facts only, no diagnosis. Reply with JSON only." },
    { role: "user", content: `Conversation:\n${transcript}\n\nReturn {"summary": "1-2 sentences in the third person about what the user talked about and practised", "topics": ["2-4 short topics"], "next_goal": "the goal the user set for themselves, or null"}` },
  ], { json: true, temperature: 0.2, maxTokens: 250, mock: () => JSON.stringify(fallback) }), fallback);
  return r.summary ? { summary: r.summary, topics: Array.isArray(r.topics) ? r.topics : [], next_goal: r.next_goal ?? null } : fallback;
}

export async function sageReply(me: User, history: Msg[]) {
  const ctx = await buildContext(me, history);
  const msgs: ChatMessage[] = [{ role: "system", content: ctx.system }, ...history];
  const reply = await complete(msgs, { mock: () => localReply(me, history, ctx), maxTokens: 120, temperature: 0.7 });
  return { reply, sources: ctx.notes.map((n) => n.title) };
}

export const chatSummary = (s: PracticeSession) => (s.feedback as unknown as ChatSummary | null) ?? null;
export { KNOWLEDGE };
