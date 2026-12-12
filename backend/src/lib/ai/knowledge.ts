/**
 * RAG knowledge base for Sage and the simulations: short, practical notes on communication skills and
 * calming techniques (psycho-education, not therapy). Retrieved with BM25 over the user's recent messages
 * and injected into the prompt, so answers are grounded in concrete techniques instead of generic chat.
 * To extend it, add entries here (or load them from a table/JSON later: retrieval only needs id/title/tags/text).
 */
export interface KnowledgeDoc { id: string; title: string; tags: string[]; text: string; ask?: string }

export const KNOWLEDGE: KnowledgeDoc[] = [
  {
    id: "breathing-4-6", title: "Slow breathing (4-6)", tags: ["breathe", "breathing", "panic", "nervous", "anxious", "calm", "stress", "heart", "racing", "relax"],
    text: "Breathe in through the nose for 4 seconds and out through the mouth for 6 seconds, for 3 to 5 rounds. A longer exhale slows the heart rate and is discreet enough to use before or during a conversation.",
    ask: "Do you want to try three slow breaths together right now, in for four and out for six?",
  },
  {
    id: "grounding-54321", title: "5-4-3-2-1 grounding", tags: ["overwhelmed", "panic", "anxious", "spiral", "focus", "present", "freeze", "blank"],
    text: "Name 5 things you can see, 4 you can feel, 3 you can hear, 2 you can smell and 1 you can taste. It moves attention from worried thoughts back to the present moment.",
    ask: "Want to try it? Tell me three things you can see around you right now.",
  },
  {
    id: "small-talk-ford", title: "Small talk with FORD", tags: ["small", "talk", "conversation", "meet", "new", "people", "start", "topics", "say", "chat", "party", "stranger"],
    text: "When you don't know what to say, use FORD: Family, Occupation (work or studies), Recreation (hobbies) and Dreams (plans). Ask one open question, listen, then share a small detail about yourself on the same theme.",
    ask: "Which of those feels easiest for you: work or studies, hobbies, or plans for the weekend?",
  },
  {
    id: "open-questions", title: "Open questions keep conversations going", tags: ["question", "questions", "conversation", "awkward", "silence", "keep", "going", "dry", "talk"],
    text: "Closed questions get yes or no; open questions start with what, how or why: 'What got you into that?', 'How was it?'. Follow up on a word the other person used: it shows you're listening and gives you the next question for free.",
    ask: "Try turning 'Do you like music?' into an open question. How would you say it?",
  },
  {
    id: "active-listening", title: "Active listening", tags: ["listen", "listening", "reply", "respond", "conversation", "friends", "connect"],
    text: "Reflect back what you heard ('So you moved here last year?'), name the feeling ('That sounds exciting'), then ask one follow-up. You don't need clever lines: people remember feeling heard.",
    ask: "Want to try? Tell me something about your week and I'll show you what reflecting back sounds like.",
  },
  {
    id: "awkward-silence", title: "Handling silences", tags: ["silence", "awkward", "pause", "blank", "nothing", "say", "quiet", "stuck"],
    text: "Short silences feel longer to you than to the other person. Use a bridge: comment on the setting, come back to an earlier topic ('You mentioned hiking...'), or simply ask 'What about you?'. Pausing to think before answering is normal and looks thoughtful.",
    ask: "When do silences feel the most uncomfortable for you?",
  },
  {
    id: "star-method", title: "Job interview answers: STAR", tags: ["job", "interview", "work", "hiring", "recruiter", "example", "strength", "weakness", "experience", "employer"],
    text: "Structure answers with STAR: Situation (context in one sentence), Task (your goal), Action (what you did, using 'I'), Result (outcome, ideally with a number or what you learned). Aim for 60 to 90 seconds per answer.",
    ask: "Want to practise one? Tell me about a time you solved a problem, and we'll shape it with STAR.",
  },
  {
    id: "interview-nerves", title: "Interview nerves", tags: ["interview", "nervous", "job", "anxious", "scared", "fear", "prepare"],
    text: "Prepare three stories you can reuse (a challenge, a team success, something you learned). Arrive early, breathe out slowly before entering, and remember the interviewer wants you to do well. It's fine to say 'Let me think for a second'.",
    ask: "Which interview question are you most worried they'll ask?",
  },
  {
    id: "presentation-structure", title: "Presentation structure", tags: ["presentation", "present", "talk", "speech", "public", "speaking", "class", "audience", "slides"],
    text: "Use a simple shape: a hook (question or short story), the main message in one sentence, 2 or 3 key points each with an example, then a conclusion that repeats the message. Rehearse the first 30 seconds the most: a strong start calms the rest.",
    ask: "What would your main message be, in one sentence?",
  },
  {
    id: "public-speaking-body", title: "Body signals when speaking", tags: ["shaking", "voice", "trembling", "blush", "blushing", "sweat", "hands", "heart", "presentation", "public"],
    text: "A shaky voice or red face is much less visible to others than it feels (the spotlight effect). Plant both feet, hold something light, slow down and pause between sentences: slowing down lowers the voice and steadies it.",
    ask: "Which body signal bothers you the most when you speak: your voice, your hands, or blushing?",
  },
  {
    id: "speaking-pace", title: "Speaking pace", tags: ["fast", "rush", "speed", "pace", "words", "stutter", "slow", "mumble", "talk"],
    text: "Nervous speakers often go above 170 words per minute. Aim for 120 to 150: finish a sentence, pause one breath, then continue. Pauses replace filler words like 'um' and 'like' and make you sound confident.",
    ask: "Want to try? Say one sentence about yourself slowly, with a pause before the last word.",
  },
  {
    id: "filler-words", title: "Filler words", tags: ["um", "uh", "like", "filler", "words", "hesitate", "stammer"],
    text: "Filler words are normal; the fix is not to stop them but to replace them with a silent pause. Notice one filler, pause, and continue. Fewer fillers come naturally when you slow down.",
    ask: "Do you notice which filler word you use most?",
  },
  {
    id: "group-discussion", title: "Speaking up in a group", tags: ["group", "meeting", "discussion", "team", "class", "join", "interrupt", "speak", "up", "opinion"],
    text: "Speak in the first few minutes: the longer you wait, the harder it gets. Bridge from someone else ('Building on what Sam said...'), keep it to one or two sentences, and asking a question counts as participating.",
    ask: "What's one sentence you could say early in the next meeting or class?",
  },
  {
    id: "disagree-politely", title: "Disagreeing respectfully", tags: ["disagree", "debate", "argue", "opinion", "conflict", "position", "counter"],
    text: "Acknowledge, then add: 'I see your point about X, and I see it a bit differently because Y.' Give a reason and an example. Disagreeing with an idea is not rejecting the person.",
    ask: "Is there a recent moment where you disagreed but didn't say it?",
  },
  {
    id: "sharing-opinions", title: "Sharing an opinion", tags: ["opinion", "think", "view", "share", "express", "music", "sports", "technology", "culture", "education"],
    text: "Use 'I think... because... for example...'. A small, honest opinion with one reason is enough. Ending with a question ('What do you think?') turns it into a conversation instead of a test.",
    ask: "Give it a try: what's one opinion you have about a topic you like?",
  },
  {
    id: "fear-of-judgment", title: "Fear of being judged", tags: ["judge", "judged", "judgment", "embarrass", "stupid", "think", "laugh", "rejected", "afraid", "fear", "weird"],
    text: "Anxiety predicts that others notice and judge every mistake; in reality people are mostly focused on themselves. Ask: what's the evidence, what's the most likely outcome, and what would I tell a friend in my place?",
    ask: "What's the thought that comes up most when you worry about being judged?",
  },
  {
    id: "rumination", title: "Replaying conversations afterwards", tags: ["replay", "after", "overthink", "overthinking", "mistake", "said", "regret", "night", "ruminate"],
    text: "Replaying a conversation looking for mistakes keeps anxiety going. Write down one thing that went okay, one thing to try next time, then close the topic. Most people forget small awkward moments within minutes.",
    ask: "What's one thing that went okay in your last conversation?",
  },
  {
    id: "exposure-ladder", title: "Small steps (exposure ladder)", tags: ["avoid", "avoiding", "step", "steps", "start", "goal", "progress", "practice", "ladder", "comfort", "zone"],
    text: "List social situations from easiest to hardest (say hi to a neighbour, ask a question in class, join a group chat...). Practise the easiest one several times until it feels lighter, then move up one step. Repetition, not intensity, builds confidence.",
    ask: "What would be the easiest step on your list this week?",
  },
  {
    id: "self-compassion", title: "Being kind to yourself", tags: ["bad", "failed", "fail", "awkward", "hate", "myself", "worthless", "disappointed", "sad", "lonely", "alone"],
    text: "Talk to yourself like you'd talk to a friend who tried something hard. Effort counts: showing up and trying is the skill you're building, even when it doesn't go perfectly.",
    ask: "What would you say to a friend who had the same day?",
  },
  {
    id: "loneliness", title: "Loneliness and finding people", tags: ["lonely", "alone", "isolated", "friends", "nobody", "connect", "community", "meet"],
    text: "Connection grows from repeated low-pressure contact: the same class, club, game server or community room every week. Shared activities make talking easier than face-to-face small talk.",
    ask: "Is there an interest of yours where a regular group could exist, online or nearby?",
  },
  {
    id: "texting-first", title: "Sending the first message", tags: ["text", "message", "first", "dm", "chat", "online", "reply", "match"],
    text: "Mention something specific you share ('I saw you like hiking too, any favourite trail?'). Keep it short and end with an easy question. No reply is usually about their time, not about you.",
    ask: "Who would you like to message, and what do you have in common?",
  },
  {
    id: "phone-calls", title: "Phone calls", tags: ["phone", "call", "calling", "voice", "appointment"],
    text: "Write the goal of the call and your first sentence before dialling. It's fine to read from notes. Start with 'Hi, I'm calling about...' and it's okay to ask the other person to repeat.",
    ask: "What's a call you've been putting off?",
  },
  {
    id: "sleep-before-event", title: "Before a stressful event", tags: ["tomorrow", "before", "event", "tonight", "sleep", "worry", "upcoming", "exam"],
    text: "Prepare once (notes, plan, outfit), then stop rehearsing. Do something calming the evening before, and in the morning focus on one simple intention like 'speak slowly' instead of 'be perfect'.",
    ask: "What's one simple intention you could keep for that moment?",
  },
  {
    id: "crisis", title: "When it's more than nervousness", tags: ["suicide", "kill", "die", "harm", "hurt", "crisis", "emergency", "hopeless"],
    text: "If someone feels unsafe or thinks about self-harm, the priority is immediate human help: local emergency number, a crisis line, their doctor, or someone they trust. Sage is not a substitute for professional care.",
    ask: "Is there someone you trust that you could contact right now?",
  },
];

/* ---------------- BM25 retrieval ---------------- */

const STOP = new Set("a an the and or but if to of in on at for with about from by is am are was were be been it its this that i me my you your we our they them he she do does did have has had not no so very just really can could would should will what how why when where who which there here than then too also".split(" "));

/** Lowercase, keep words, light stemming (plural/-ing/-ed) so "presentations" matches "presentation". */
export function tokenize(text: string): string[] {
  return (text.toLowerCase().match(/[a-zà-ÿ']+/g) ?? [])
    .map((w) => w.replace(/'s$/, ""))
    .filter((w) => w.length > 1 && !STOP.has(w))
    .map((w) => w.replace(/(ingly|ly|ing|ed|es|s|e)$/, (m) => (w.length - m.length >= 4 ? "" : m)))
    .map((w) => (w === "practis" ? "practic" : w));
}

const DOCS = KNOWLEDGE.map((d) => ({ doc: d, tokens: [...tokenize(d.title + " " + d.text), ...tokenize(d.tags.join(" ")), ...tokenize(d.tags.join(" "))] }));
const AVG_LEN = DOCS.reduce((a, d) => a + d.tokens.length, 0) / DOCS.length;
const DF = new Map<string, number>();
for (const d of DOCS) for (const t of new Set(d.tokens)) DF.set(t, (DF.get(t) ?? 0) + 1);

/** Top-k notes for a query (k1 = 1.4, b = 0.75). `context` (earlier messages) counts 30%. Returns [] when nothing is relevant. */
export function retrieve(query: string, k = 3, minScore = 1.2, context = ""): { doc: KnowledgeDoc; score: number }[] {
  const q = [...new Set(tokenize(query))];
  if (!q.length) return [];
  const ctx = context ? retrieveScores(context) : null;
  return retrieveScores(query).map((r, i) => ({ doc: r.doc, score: r.score + (ctx ? 0.3 * ctx[i].score : 0) }))
    .filter((r) => r.score >= minScore).sort((a, b) => b.score - a.score).slice(0, k);
}

function retrieveScores(query: string) {
  const q = [...new Set(tokenize(query))];
  const N = DOCS.length;
  return DOCS.map(({ doc, tokens }) => {
    let score = 0;
    for (const term of q) {
      const tf = tokens.filter((t) => t === term).length;
      if (!tf) continue;
      const df = DF.get(term) ?? 0;
      const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
      score += idf * ((tf * 2.4) / (tf + 1.4 * (1 - 0.75 + (0.75 * tokens.length) / AVG_LEN)));
    }
    return { doc, score };
  });
}
