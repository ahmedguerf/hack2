import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Camera, CameraOff, Lock, Mic, PhoneOff, RefreshCw, Send, Square, Wind } from "lucide-react";
import { api } from "../../lib/api";
import { stopSpeaking, useListener, useSpeaker } from "../../lib/voice";
import { useStressMonitor, type StressResult } from "../../stress/useStressMonitor";
import { useAuth } from "../../app/AuthContext";
import { useToasts } from "../../app/Toasts";
import { Button } from "../../components/Button";
import { Pill } from "../../components/Pill";
import type { ProgressDelta, Scenario } from "../../lib/types";
import { countWords, speechSignal, type SpeechSignal } from "../../lib/speech";

type Turn = { role: "user" | "assistant"; name?: string; content: string; durationMs?: number | null; stress?: number | null };
type Feedback = { clarity: number; structure: number; relevance: number; summary: string; strengths: string[]; suggestions: string[]; metrics?: Metrics; answers?: Review[] };

/* ---------------- setup ---------------- */
function Setup({ onStart }: { onStart: (s: Scenario, topic: string | undefined, coach: boolean) => void }) {
  const { config, user } = useAuth();
  const [params] = useSearchParams();
  const scenarios = config?.scenarios ?? [];
  const [sel, setSel] = useState<string>(params.get("scenario") ?? "job_interview");
  const [topic, setTopic] = useState<string>(params.get("topic") ?? "");
  const [coach, setCoach] = useState(true);
  const s = scenarios.find((x) => x.id === sel);
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current && params.get("topic")) { firstRender.current = false; return; } // keep the coach's topic
    firstRender.current = false;
    setTopic(s?.topics?.[0] ?? "");
  }, [s]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <div className="page-head">
        <div className="page-head__text">
          <p className="eyebrow">AI practice · simulations</p>
          <h1 className="page-title">Meeting simulation</h1>
          <p className="page-sub">Rehearse real situations with AI participants who speak out loud. The optional calm coach watches for signs of tension (eyes, mouth, shoulders, posture) and invites you to relax.</p>
        </div>
      </div>
      <div className="grid grid--3">
        {scenarios.map((x) => {
          const locked = x.level > (user?.level ?? 1);
          return (
            <button key={x.id} className={`card scenario ${sel === x.id ? "scenario--on" : ""}`} disabled={locked} onClick={() => setSel(x.id)} style={locked ? { opacity: 0.55, cursor: "not-allowed" } : undefined}>
              <div className="row row--between"><Pill tone="mist">{x.personas.map((p) => p.name).join(" & ")}</Pill>{locked && <Pill tone="mist"><Lock size={12} /> Level {x.level}</Pill>}</div>
              <h2 className="card__title">{x.title}</h2>
              <p className="muted">{x.description}</p>
              <p className="muted"><b>Goal:</b> {x.goal}</p>
            </button>
          );
        })}
      </div>
      {s && (
        <div className="card">
          <div className="grid grid--2">
            {s.topics ? (
              <label className="label">Topic
                <select className="select" value={topic} onChange={(e) => setTopic(e.target.value)}>
                  {topic && !s.topics.includes(topic) && <option key="coach">{topic}</option>}
                  {s.topics.map((t) => <option key={t}>{t}</option>)}
                </select>
              </label>
            ) : <div />}
            <label className="row" style={{ cursor: "pointer" }}>
              <input type="checkbox" checked={coach} onChange={(e) => setCoach(e.target.checked)} />
              <span><b>Calm coach (camera)</b><br /><span className="muted">Video is analysed on your device; only numeric indicators are sent and saved. You can turn it off anytime.</span></span>
            </label>
          </div>
          <div className="row"><Button onClick={() => onStart(s, s.topics ? topic : undefined, coach)}>Start simulation</Button></div>
        </div>
      )}
    </>
  );
}

/* ---------------- live meeting ---------------- */
type LastAnswer = { words: number; wpm: number | null; fillers: number; hasExample: boolean; tooShort: boolean };
const SPEECH_ALERT_WPM = 185; // without camera, pace alone can trigger a calm break

function Live({ scenario, topic, coach: coachInitial, onEnd }: {
  scenario: Scenario; topic?: string; coach: boolean;
  onEnd: (transcript: Turn[], stress: ReturnType<ReturnType<typeof useStressMonitor>["snapshot"]>) => void;
}) {
  const { user, config } = useAuth();
  const { toast } = useToasts();
  const { say, speaking } = useSpeaker();
  const mic = useListener(user?.language === "fr" ? "fr-FR" : "en-US");
  const [transcript, setTranscript] = useState<Turn[]>([]);
  const tRef = useRef<Turn[]>([]);
  const [speaker, setSpeaker] = useState<string | null>(null);
  const [caption, setCaption] = useState("");
  const [waiting, setWaiting] = useState(false);
  const [input, setInput] = useState("");
  const [coach, setCoach] = useState(coachInitial);
  const [calm, setCalm] = useState<StressResult | null>(null);
  const calmRef = useRef(false);
  const [lastAnswer, setLastAnswer] = useState<LastAnswer | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const logRef = useRef<HTMLDivElement>(null);
  // live speech measures (words, pace, fillers) while the mic is open
  const micStart = useRef<number | null>(null);
  const speechRef = useRef<SpeechSignal | null>(null);
  const [live, setLive] = useState<SpeechSignal | null>(null);
  const lastSpeechAlert = useRef(0);

  const push = (t: Turn) => { tRef.current = [...tRef.current, t]; setTranscript(tRef.current); };

  // camera
  useEffect(() => {
    if (!coach) return;
    let stopped = false;
    navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 } }).then((stream) => {
      if (stopped) return stream.getTracks().forEach((t) => t.stop());
      streamRef.current = stream;
      if (videoRef.current) { videoRef.current.srcObject = stream; videoRef.current.play().catch(() => null); }
    }).catch(() => { toast("Camera unavailable: continuing with voice-only calm coach."); setCoach(false); });
    return () => { stopped = true; streamRef.current?.getTracks().forEach((t) => t.stop()); streamRef.current = null; };
  }, [coach, toast]);

  /** Stress detected: stop talking (mic + AI), keep what was said, and start a guided breathing break. */
  const onAlert = useCallback(async (r: StressResult) => {
    if (calmRef.current) return;
    calmRef.current = true;
    setCalm(r);
    stopSpeaking();
    if (mic.listening) {
      const text = await mic.stop();
      micStart.current = null; speechRef.current = null; setLive(null);
      if (text) setInput((x) => (x ? x + " " : "") + text);
    }
    say(`Let's pause for a moment. ${r.tip ?? "Breathe in slowly for four, and out for six."}`, "hannah", 0.9);
  }, [mic, say]);
  const closeCalm = () => { calmRef.current = false; setCalm(null); stopSpeaking(); };
  const stress = useStressMonitor(videoRef, coach, onAlert, speechRef);

  // update live speech measures every 500 ms while speaking; voice-only alert when the camera is off
  useEffect(() => {
    if (!mic.listening) { speechRef.current = null; setLive(null); return; }
    const id = window.setInterval(() => {
      const sig = speechSignal(mic.interim, micStart.current);
      speechRef.current = sig; setLive(sig);
      if (!coach && sig.wpm && sig.wpm >= SPEECH_ALERT_WPM && sig.words >= 15 && Date.now() - lastSpeechAlert.current > 25000) {
        lastSpeechAlert.current = Date.now();
        onAlert({ score: 0, alert: true, threshold: 0, reasons: [`You're speaking fast (${sig.wpm} words/min)`], tip: "You're speaking quickly. Breathe in for four, out for six, then finish your sentence slowly.", tracking: { face: false, pose: false } });
      }
    }, 500);
    return () => clearInterval(id);
  }, [mic.listening, mic.interim, coach, onAlert]);

  const aiTurn = useCallback(async () => {
    setWaiting(true);
    try {
      const r = await api<{ speaker: string; voice: string; text: string; lastAnswer: LastAnswer | null }>("/simulation/turn", { body: { scenario: scenario.id, topic, transcript: tRef.current } });
      if (r.lastAnswer) setLastAnswer(r.lastAnswer);
      push({ role: "assistant", name: r.speaker, content: r.text });
      setSpeaker(r.speaker); setCaption(r.text); setWaiting(false);
      if (!calmRef.current) await say(r.text, r.voice);
    } catch (e) { toast((e as Error).message); }
    finally { setWaiting(false); setSpeaker(null); }
  }, [scenario.id, topic, say, toast]);

  useEffect(() => { aiTurn(); return () => stopSpeaking(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { logRef.current?.scrollTo({ top: logRef.current.scrollHeight }); }, [transcript]);

  const answer = async (text: string, durationMs: number | null = null) => {
    if (!text.trim() || calmRef.current) return;
    push({ role: "user", content: text.trim(), durationMs, stress: stress.result?.score ?? null });
    setInput("");
    await aiTurn(); // in a group, the AI participants take turns
  };

  const toggleMic = async () => {
    if (mic.listening) {
      const started = micStart.current;
      micStart.current = null;
      const text = await mic.stop();
      const durationMs = started ? Date.now() - started : null;
      if (text) answer((input ? input + " " : "") + text, durationMs); else toast("I didn't catch that. Try again or type.");
    } else {
      stopSpeaking();
      try { await mic.start(); micStart.current = Date.now(); } catch (e) { toast((e as Error).message); }
    }
  };

  const end = () => { stopSpeaking(); if (mic.listening) mic.stop(); onEnd(tRef.current, stress.snapshot()); };
  const score = stress.result?.score ?? 0;
  const color = score >= (stress.result?.threshold ?? 60) ? "#f59e0b" : score > 35 ? "#9ccbff" : "#4ade80";

  return (
    <>
      <div className="page-head">
        <div className="page-head__text">
          <p className="eyebrow">{scenario.title}{topic ? ` · ${topic}` : ""}</p>
          <h1 className="page-title">Live simulation</h1>
        </div>
        <Pill tone="mist">Goal: {scenario.goal}</Pill>
      </div>
      {config?.llm === "mock" && <DemoBanner />}
      <div className="sim">
        <div className="sim__stage">
          <div className="sim__tiles">
            {scenario.personas.map((p) => (
              <div key={p.name} className={`vtile ${speaker === p.name ? "vtile--speaking" : ""}`}>
                <div className="vtile__avatar">{p.name[0]}</div>
                {speaker === p.name && caption && <div className="vtile__caption">{caption}</div>}
                <div className="vtile__name">{p.name} · {p.role}{speaker === p.name && speaking ? " · speaking" : ""}</div>
              </div>
            ))}
            <div className={`vtile ${mic.listening ? "vtile--speaking" : ""}`}>
              {coach ? <video ref={videoRef} muted playsInline /> : <div className="vtile__avatar">{user?.display_name[0]}</div>}
              {coach && (
                <div className="stress-meter">
                  {stress.phase === "loading" && <span>Loading calm coach…</span>}
                  {stress.phase === "calibrating" && <>
                    <span>Calibrating: sit naturally, face and shoulders visible</span>
                    <div className="bar"><div className="bar__fill" style={{ width: `${stress.calibProgress * 100}%` }} /></div>
                  </>}
                  {stress.phase === "tracking" && <>
                    <span>Tension {score}/100</span>
                    <div className="bar"><div className="bar__fill" style={{ width: `${score}%`, background: color }} /></div>
                    {!stress.result?.tracking.face && <span style={{ fontWeight: 400 }}>Face not visible</span>}
                    {stress.result && stress.result.tracking.face && !stress.result.tracking.pose && <span style={{ fontWeight: 400 }}>Shoulders not visible: sit back a little</span>}
                    {stress.result?.reasons.map((r) => <span key={r} style={{ fontWeight: 400 }}>• {r}</span>)}
                  </>}
                  {stress.phase === "error" && <span style={{ fontWeight: 400 }}>{stress.error}</span>}
                </div>
              )}
              {mic.listening && <div className="vtile__caption">{mic.interim || "Listening…"}</div>}
              {live && (
                <div className="speech-meter">
                  <span>{live.words} words</span>
                  {live.wpm && <span className={live.wpm > 170 ? "warn" : ""}>{live.wpm} words/min</span>}
                  {live.fillers > 0 && <span className={live.fillers >= 3 ? "warn" : ""}>{live.fillers} filler{live.fillers > 1 ? "s" : ""}</span>}
                </div>
              )}
              <div className="vtile__name">You</div>
              {calm && <BreathingBreak result={calm} kept={!!input} onDone={closeCalm} />}
            </div>
          </div>
          {lastAnswer && !mic.listening && (
            <p className="muted" style={{ padding: "0 4px" }}>
              Last answer: {lastAnswer.words} words{lastAnswer.wpm ? ` · ${lastAnswer.wpm} words/min` : ""}{lastAnswer.fillers ? ` · ${lastAnswer.fillers} filler words` : ""}
              {lastAnswer.tooShort ? " · try adding a detail" : lastAnswer.hasExample ? " · good example" : ""}
            </p>
          )}
          <form className="sim__controls" onSubmit={(e) => { e.preventDefault(); answer(input); }}>
            <button type="button" className={`icon-btn ${mic.listening ? "icon-btn--rec" : ""}`} onClick={toggleMic} disabled={!mic.supported || waiting || !!calm} title="Speak">
              {mic.listening ? <Square size={16} /> : <Mic size={18} />}
            </button>
            <input className="input" placeholder={waiting ? "Waiting for the others…" : mic.busy ? "Transcribing…" : "Answer by voice, or type here"} value={input} onChange={(e) => setInput(e.target.value)} disabled={mic.listening || waiting || !!calm} />
            <button type="submit" className="icon-btn icon-btn--on" disabled={!input.trim() || waiting || !!calm} aria-label="Send"><Send size={16} /></button>
            <button type="button" className={`icon-btn ${coach ? "icon-btn--on" : ""}`} onClick={() => setCoach(!coach)} title="Calm coach (camera)">{coach ? <Camera size={18} /> : <CameraOff size={18} />}</button>
            {coach && <button type="button" className="icon-btn" onClick={stress.recalibrate} title="Recalibrate"><RefreshCw size={16} /></button>}
            <button type="button" className="icon-btn" onClick={() => onAlert({ score: 0, alert: true, threshold: 0, reasons: [], tip: "Breathe in slowly for four seconds, and out for six. You're doing well.", tracking: { face: true, pose: true } })} title="Breathing break"><Wind size={18} /></button>
            <Button variant="danger" className="btn--sm" onClick={end}><PhoneOff size={16} /> End</Button>
          </form>
        </div>
        <div className="card" style={{ minHeight: 0 }}>
          <h2 className="card__title">Transcript</h2>
          <div className="chat__log" ref={logRef}>
            {transcript.map((t, i) => (
              <div key={i} className={`bubble ${t.role === "user" ? "bubble--me" : "bubble--them"}`} style={{ maxWidth: "92%" }}>
                <div className="bubble__meta">{t.role === "user" ? `You · ${countWords(t.content)} words${t.stress != null ? ` · tension ${t.stress}` : ""}` : t.name}</div>{t.content}
              </div>
            ))}
            {waiting && <p className="muted">…</p>}
          </div>
        </div>
      </div>
    </>
  );
}

/** Guided breathing: 3 cycles of 4 s in / 6 s out. The patient can continue at any time. */
function BreathingBreak({ result, kept, onDone }: { result: StressResult; kept: boolean; onDone: () => void }) {
  const [t, setT] = useState(0);
  useEffect(() => { const id = window.setInterval(() => setT((x) => x + 1), 1000); return () => clearInterval(id); }, []);
  const cycle = Math.floor(t / 10), inCycle = t % 10;
  const done = cycle >= 3;
  const { progress } = useToasts();
  useEffect(() => {
    if (done) api<{ progress: ProgressDelta }>("/progress/event", { body: { event: "breathing_done" } }).then((r) => progress(r.progress)).catch(() => null);
  }, [done, progress]);
  const inhale = inCycle < 4;
  return (
    <div className="calm">
      <div className={`calm__circle ${done ? "" : inhale ? "calm__circle--in" : "calm__circle--out"}`} key={done ? "done" : `${cycle}-${inhale}`} />
      <p className="calm__title">{done ? "Well done. How do you feel?" : inhale ? `Breathe in… ${4 - inCycle}` : `Breathe out… ${10 - inCycle}`}</p>
      {!done && <p className="calm__tip">Breath {cycle + 1} of 3</p>}
      <p className="calm__tip">{result.tip}</p>
      {result.reasons.length > 0 && <p className="calm__tip" style={{ fontSize: 13 }}>Noticed: {result.reasons.join(" · ")}</p>}
      {kept && <p className="calm__tip" style={{ fontSize: 13 }}>Your words so far are kept in the answer box.</p>}
      <Button variant={done ? "primary" : "secondary"} onClick={onDone}>{done ? "Continue" : "I feel calmer, continue"}</Button>
    </div>
  );
}

function DemoBanner() {
  return (
    <div className="card card--soft" style={{ padding: "10px 16px" }}>
      <p className="muted"><strong>Demo mode:</strong> no AI key is configured, so replies come from the built-in engine (it reacts to your answers but is limited). Add a free <code>GROQ_API_KEY</code> in <code>backend/.env</code> for real AI conversations.</p>
    </div>
  );
}

/* ---------------- feedback ---------------- */
type Review = { question: string; answer: string; comment: string; words: number; wpm: number | null; stress: number | null };
type Metrics = { answers: number; totalWords: number; avgWords: number; avgWpm: number | null; fillers: number; topFillers: string[]; examples: number; questionsAsked: number };

function Result({ data, onAgain, onNew }: { data: { feedback: Feedback; avgStress: number | null; peakStress?: number | null; alerts?: number; note: string | null }; onAgain: () => void; onNew: () => void }) {
  const { config } = useAuth();
  const f = data.feedback;
  const m = f.metrics;
  const rings: [string, number][] = [["Clarity", f.clarity], ["Structure", f.structure], ["Relevance", f.relevance]];
  return (
    <>
      <div className="page-head"><div className="page-head__text"><p className="eyebrow">Session feedback</p><h1 className="page-title">Nice work showing up.</h1><p className="page-sub">{f.summary}</p></div></div>
      {data.note && <div className="card card--soft"><p className="muted">{data.note}</p></div>}
      <div className="grid grid--4">
        {rings.map(([k, v]) => (
          <div key={k} className="card" style={{ alignItems: "center" }}>
            <div className="score-ring" style={{ ["--v" as string]: v * 10 }}><span>{v}</span></div>
            <p className="muted">{k} / 10</p>
          </div>
        ))}
        <div className="card" style={{ alignItems: "center" }}>
          <p className="stat">{data.avgStress ?? "—"}</p>
          <p className="muted" style={{ textAlign: "center" }}>Average tension{data.peakStress != null ? ` · peak ${data.peakStress}` : ""}{data.alerts ? ` · ${data.alerts} calm break${data.alerts > 1 ? "s" : ""}` : ""}
            {data.avgStress != null && (data.avgStress < (config?.stressThreshold ?? 60) ? " · you stayed grounded" : " · it's okay, it gets easier")}</p>
        </div>
      </div>
      {m && (
        <div className="grid grid--4">
          <div className="card"><p className="muted">Words spoken</p><p className="stat">{m.totalWords}</p><p className="muted">~{m.avgWords} per answer</p></div>
          <div className="card"><p className="muted">Speaking pace</p><p className="stat">{m.avgWpm ?? "—"}</p><p className="muted">words/min (calm: 120-150)</p></div>
          <div className="card"><p className="muted">Filler words</p><p className="stat">{m.fillers}</p><p className="muted">{m.topFillers.length ? m.topFillers.join(", ") : "none detected"}</p></div>
          <div className="card"><p className="muted">Examples · questions</p><p className="stat">{m.examples} · {m.questionsAsked}</p><p className="muted">concrete examples · questions asked back</p></div>
        </div>
      )}
      <div className="grid grid--2">
        <div className="card"><h2 className="card__title">What went well</h2>{f.strengths?.map((s, i) => <p key={i} className="muted">✓ {s}</p>)}</div>
        <div className="card"><h2 className="card__title">To try next time</h2>{f.suggestions?.map((s, i) => <p key={i} className="muted">→ {s}</p>)}</div>
      </div>
      {!!f.answers?.length && (
        <div className="card">
          <h2 className="card__title">Answer by answer</h2>
          {f.answers.map((a, i) => (
            <div key={i} className="review">
              {a.question && <p className="muted">Q: {a.question}</p>}
              <p>“{a.answer}”</p>
              <p className="muted">{a.words} words{a.wpm ? ` · ${a.wpm} words/min` : ""}{a.stress != null ? ` · tension ${a.stress}` : ""}</p>
              <p>→ {a.comment}</p>
            </div>
          ))}
        </div>
      )}
      <div className="row"><Button onClick={onAgain}>Practise again</Button><Button variant="secondary" onClick={onNew}>Choose another scenario</Button></div>
    </>
  );
}

export default function Simulation() {
  const { toast, progress } = useToasts();
  const [state, setState] = useState<
    | { phase: "setup" }
    | { phase: "live"; scenario: Scenario; topic?: string; coach: boolean; key: number }
    | { phase: "saving" }
    | { phase: "result"; last: { scenario: Scenario; topic?: string; coach: boolean }; data: { feedback: Feedback; avgStress: number | null; peakStress?: number | null; alerts?: number; note: string | null } }
  >({ phase: "setup" });

  if (state.phase === "setup") return <Setup onStart={(scenario, topic, coach) => setState({ phase: "live", scenario, topic, coach, key: Date.now() })} />;
  if (state.phase === "saving") return <div className="card"><p className="muted">Analysing your session and preparing feedback…</p></div>;
  if (state.phase === "result")
    return <Result data={state.data} onAgain={() => setState({ phase: "live", ...state.last, key: Date.now() })} onNew={() => setState({ phase: "setup" })} />;

  const { scenario, topic, coach } = state;
  return (
    <Live key={state.key} scenario={scenario} topic={topic} coach={coach} onEnd={async (transcript, stress) => {
      setState({ phase: "saving" });
      try {
        const r = await api<{ feedback: Feedback; avgStress: number | null; peakStress: number | null; alerts: number; note: string | null; progress: ProgressDelta }>("/simulation/end", { body: { scenario: scenario.id, topic, transcript, stress } });
        progress(r.progress);
        setState({ phase: "result", last: { scenario, topic, coach }, data: r });
      } catch (e) { toast((e as Error).message); setState({ phase: "setup" }); }
    }} />
  );
}
