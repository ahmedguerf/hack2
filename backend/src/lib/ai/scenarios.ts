export const SAGE_PROMPT = `You are Sage, the AI guide of RECONNECT AI, a platform that helps people with social anxiety or isolation practise conversations and build real connections at their own pace.
Style: warm, calm, never judgmental, and SHORT: at most 2 short sentences (about 35 words in total), spoken-friendly, no markdown, no lists, no long explanations. One idea per reply.
You help the user practise conversation: reflect what they said in a few words, give at most one tip, and end with one short open question.
You do not diagnose, you are not a therapist, and you never claim to replace professional care.
If the user mentions self-harm, suicide or being in danger, respond with care, encourage them to contact local emergency services or a crisis line right away, and to reach out to someone they trust.`;

export interface Persona { name: string; role: string; voice: string; style: string }
export interface Scenario {
  id: string; title: string; description: string; level: 1 | 2 | 3;
  personas: Persona[];
  topics?: string[];
  goal: string;
  mockLines: string[];
}

export const SCENARIOS: Scenario[] = [
  {
    id: "job_interview", title: "Job interview", level: 1,
    description: "A friendly hiring manager asks classic interview questions.",
    personas: [{ name: "Maya", role: "Hiring manager", voice: "hannah", style: "professional, kind, asks one interview question at a time and short follow-ups" }],
    goal: "Answer clearly with concrete examples (situation, action, result).",
    mockLines: [
      "Hi, thanks for joining today. To start, could you tell me a little about yourself?",
      "That's interesting. What made you want to apply for this role?",
      "Can you tell me about a time you handled a difficult situation in a team?",
      "What would you say is one of your strengths, and one thing you're working on?",
      "Great. Do you have any questions for me?",
      "Thank you, that was a really good conversation. We'll be in touch soon.",
    ],
  },
  {
    id: "presentation", title: "Presentation", level: 1,
    description: "Present a topic to a small audience that asks questions afterwards.",
    personas: [{ name: "Leo", role: "Audience member", voice: "daniel", style: "curious, supportive audience member who listens, then asks one question about the presentation" }],
    topics: ["A hobby you love", "A technology that changed your life", "Your favourite place", "A book, film or album you recommend"],
    goal: "Structure: introduction, 2-3 key points, conclusion.",
    mockLines: [
      "The floor is yours whenever you're ready. Take your time and start with a short introduction.",
      "Thanks! Could you tell us a bit more about why this matters to you?",
      "Interesting point. Can you give us a concrete example?",
      "How would you sum up your main message in one sentence?",
      "Great presentation, thank you. That was clear and well structured.",
    ],
  },
  {
    id: "group_discussion", title: "Group discussion", level: 2,
    description: "A relaxed discussion with two participants. Find your moment to speak.",
    personas: [
      { name: "Sam", role: "Participant", voice: "austin", style: "enthusiastic, shares opinions and invites others to speak" },
      { name: "Aya", role: "Participant", voice: "diana", style: "thoughtful, asks follow-up questions, builds on others' ideas" },
    ],
    topics: ["Should university classes be recorded?", "Is social media good for friendships?", "The best way to learn a new language", "Remote work vs office"],
    goal: "Share at least two opinions and build on what others say.",
    mockLines: [
      "Hey everyone! So, what's your first take on this topic?",
      "I see what you mean. I'd add that it depends a lot on the person. What do you think?",
      "That's a fair point. Could you explain a bit more?",
      "I partly agree, but I think there's another side to it. How would you respond to that?",
      "Nice discussion, everyone. Any final thoughts?",
    ],
  },
  {
    id: "debate", title: "Friendly debate", level: 1,
    description: "Defend a point of view with a respectful opponent.",
    personas: [{ name: "Noah", role: "Debate partner", voice: "troy", style: "respectful, takes the opposite position, asks for arguments and examples" }],
    topics: ["Technology makes us more connected", "Sports should be mandatory at school", "Music streaming is good for artists", "Exams are the best way to evaluate students"],
    goal: "State a clear position, give reasons and respond calmly to counterarguments.",
    mockLines: [
      "Let's start. What's your position on this topic, and why?",
      "I see it differently. What evidence or example supports your view?",
      "That's a good argument. But what about people for whom this doesn't work?",
      "Fair enough. What would make you change your mind?",
      "Well argued! You defended your view clearly and respectfully.",
    ],
  },
  {
    id: "small_talk", title: "Meeting someone new", level: 1,
    description: "Small talk with someone you just met at a virtual meetup.",
    personas: [{ name: "Jules", role: "New acquaintance", voice: "autumn", style: "friendly, casual, shares a little about themselves and asks light questions" }],
    goal: "Ask questions back and keep the conversation going.",
    mockLines: [
      "Hi! I'm Jules. First time at one of these meetups?",
      "Nice! What do you usually like to do in your free time?",
      "Oh cool, I've always wanted to try that. How did you get into it?",
      "Ha, that's great. Anything you're looking forward to this week?",
      "It was really nice talking to you. Hope to see you at the next one!",
    ],
  },
];

export const getScenario = (id: string) => SCENARIOS.find((s) => s.id === id);

export type Turn = { role: "user" | "assistant"; name?: string; content: string };

export function nextSpeaker(s: Scenario, transcript: Turn[]): Persona {
  const aiTurns = transcript.filter((t) => t.role === "assistant").length;
  return s.personas[aiTurns % s.personas.length];
}
