import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Camera, CameraOff, Lock, Mic, PhoneOff, RefreshCw, Send, Square, Wind } from "lucide-react";
import { api } from "../../lib/api";
import { recordingProblemMessage, stopSpeaking, useListener, useSpeaker, type Recording } from "../../lib/voice";
import { useStressMonitor, type Axis, type StressResult } from "../../stress/useStressMonitor";
import { useAuth } from "../../app/AuthContext";
import { useToasts } from "../../app/Toasts";
import { Button } from "../../components/Button";
import { Pill } from "../../components/Pill";
import type { ProgressDelta, Scenario } from "../../lib/types";
import { countWords } from "../../lib/speech";

type Turn = { role: "user" | "assistant"; name?: string; content: string; durationMs?: number | null; posture?: number | null; voice?: number | null; repetitions?: number | null };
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
          <p className="page-sub">Rehearse real situations with AI participants who speak out loud. The coach scores two things: your posture (shoulders, open or closed hands, face visible) and your voice (pace, repeated words, tone). Your answer is sent automatically after 8 seconds of silence.</p>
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
type LastAnswer = { words: number; wpm: number | null; fillers: number; repetitions: number; hasExample: boolean; tooShort: boolean };

/** One score bar: 0-100, higher is better. */
function AxisMeter({ label, axis, below }: { label: string; axis: Axis | undefined; below: number }) {
  const v = axis?.score;
  const color = v == null ? "#ffffff55" : v < below ? "#f59e0b" : v < 70 ? "#9ccbff" : "#4ade80";
  return (
    <div className="axis">
      <div className="row row--between"><span>{label}</span><span>{v == null ? "—" : `${v}/100`}</span></div>
      <div className="bar"><div className="bar__fill" style={{ width: `${v ?? 0}%`, background: color }} /></div>
      {axis?.reasons.slice(0, 2).map((r) => <span key={r} className="axis__bad">• {r}</span>)}
      {axis?.positives.slice(0, 2).map((r) => <span key={r} className="axis__good">✓ {r}</span>)}
    </div>
  );
}

function Live({ scenario, topic, coach: coachInitial, onEnd }: {
  scenario: Scenario; topic?: string; coach: boolean;
  onEnd: (transcript: Turn[], stress: ReturnType<ReturnType<typeof useStressMonitor>["snapshot"]>) => void;
}) {
  const { user, config } = useAuth();
  const { toast } = useToasts();
  const { say, speaking } = useSpeaker();
  const [transcript, setTranscript] = useState<Turn[]>([]);
  const tRef = useRef<Turn[]>([]);
  const [speaker, setSpeaker] = useState<string | null>(null);
  const [caption, setCaption] = useState("");
  const [waiting, setWaiting] = useState(false);
  const [input, setInput] = useState("");
  const [camera, setCamera] = useState(coachInitial);
  const [calm, setCalm] = useState<StressResult | null>(null);
  const calmRef = useRef(false);
  const [lastAnswer, setLastAnswer] = useState<LastAnswer | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const below = config?.alertBelow ?? { posture: 45, voice: 45 };

  const push = (t: Turn) => { tRef.current = [...tRef.current, t]; setTranscript(tRef.current); };

  // the answer is sent automatically after a silence (8 s by default)
  const autoSend = useRef<(r: Recording) => void>(() => undefined);
  const mic = useListener(user?.language === "fr" ? "fr-FR" : "en-US", { onAutoStop: (r) => autoSend.current(r) });

  // camera
  useEffect(() => {
    if (!camera) return;
    let stopped = false;
    navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 } }).then((stream) => {
      if (stopped) return stream.getTracks().forEach((t) => t.stop());
      streamRef.current = stream;
      if (videoRef.current) { videoRef.current.srcObject = stream; videoRef.current.play().catch(() => null); }
    }).catch(() => { toast("Camera unavailable: the coach will follow your voice only."); setCamera(false); });
    return () => { stopped = true; streamRef.current?.getTracks().forEach((t) => t.stop()); streamRef.current = null; };
  }, [camera, toast]);

  /** Tension detected: stop talking (mic + AI), keep what was said, and start a guided breathing break. */
  const onAlert = useCallback(async (r: StressResult) => {
    if (calmRef.current) return;
    calmRef.current = true;
    setCalm(r);
    stopSpeaking();
    if (mic.listening) {
      const rec = await mic.stop();
      if (rec.text) setInput((x) => (x ? x + " " : "") + rec.text);
    }
    say(`Let's pause for a moment. ${r.tip ?? "Breathe in slowly for four, and out for six."}`, "hannah", 0.9);
  }, [mic, say]);
  const closeCalm = () => { calmRef.current = false; setCalm(null); stopSpeaking(); };
  const coach = useStressMonitor(videoRef, camera, onAlert, mic.signal);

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

  /** Send an answer; spoken answers carry their duration and posture/voice scores. */
  const answer = async (text: string, rec?: Recording) => {
    if (!text.trim() || calmRef.current) return;
    const scores = rec ? await coach.scoreAnswer(rec.voice) : { posture: coach.result?.posture.score ?? null, voice: null };
    push({ role: "user", content: text.trim(), durationMs: rec?.durationMs ?? null, posture: scores.posture, voice: scores.voice, repetitions: rec?.voice.repetitions ?? null });
    setInput("");
    await aiTurn(); // in a group, the AI participants take turns
  };

  const finishRecording = (rec: Recording) => {
    const text = (input ? input + " " : "") + rec.text;
    if (rec.text) { answer(text, rec); return; }
    const msg = recordingProblemMessage(rec);
    if (msg) toast(msg);
  };
  autoSend.current = (rec) => { if (!calmRef.current) finishRecording(rec); };

  const toggleMic = async () => {
    if (mic.listening) finishRecording(await mic.stop());
    else {
      stopSpeaking();
      try { await mic.start(); } catch (e) { toast((e as Error).message); }
    }
  };

  const end = () => { stopSpeaking(); if (mic.listening) mic.stop(); onEnd(tRef.current, coach.snapshot()); };
  const live = mic.listening ? mic.signal() : null;
  const silentLeft = mic.listening && mic.silentFor != null && mic.silentFor > 2000 ? Math.max(0, Math.ceil((mic.silenceMs - mic.silentFor) / 1000)) : null;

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
              {camera ? <video ref={videoRef} muted playsInline /> : <div className="vtile__avatar">{user?.display_name[0]}</div>}
              <div className="stress-meter">
                {coach.phase === "loading" && <span>Loading posture coach…</span>}
                {coach.phase === "calibrating" && <>
                  <span>Calibrating: sit naturally, face, shoulders and hands visible</span>
                  <div className="bar"><div className="bar__fill" style={{ width: `${coach.calibProgress * 100}%` }} /></div>
                </>}
                {(coach.phase === "tracking" || coach.phase === "voice-only") && <>
                  {coach.phase === "tracking" && <AxisMeter label="Posture" axis={coach.result?.posture} below={below.posture} />}
                  <AxisMeter label="Voice" axis={coach.result?.voice} below={below.voice} />
                  {coach.phase === "tracking" && coach.result && !coach.result.tracking.pose && <span style={{ fontWeight: 400 }}>Shoulders not visible: sit back a little</span>}
                </>}
                {coach.phase === "error" && <span style={{ fontWeight: 400 }}>{coach.error}</span>}
              </div>
              {mic.listening && (
                <div className="vtile__caption">
                  <div className="mic-level"><div style={{ width: `${Math.round(mic.level * 100)}%` }} /></div>
                  {mic.interim || (mic.heard ? "Listening…" : "Listening… start speaking when you're ready")}
                </div>
              )}
              {live && (
                <div className="speech-meter">
                  <span>{live.words} words</span>
                  {live.wpm && <span className={live.wpm > 165 ? "warn" : ""}>{live.wpm} words/min</span>}
                  {live.repetitions > 0 && <span className="warn">{live.repetitions} repeated</span>}
                  {live.pitchHz && <span>{live.pitchHz} Hz</span>}
                  {silentLeft != null && <span>Sending in {silentLeft}s…</span>}
                </div>
              )}
              <div className="vtile__name">You</div>
              {calm && <BreathingBreak result={calm} kept={!!input} onDone={closeCalm} />}
            </div>
          </div>
          {lastAnswer && !mic.listening && (
            <p className="muted" style={{ padding: "0 4px" }}>
              Last answer: {lastAnswer.words} words{lastAnswer.wpm ? ` · ${lastAnswer.wpm} words/min` : ""}{lastAnswer.repetitions ? ` · ${lastAnswer.repetitions} repeated words` : ""}{lastAnswer.fillers ? ` · ${lastAnswer.fillers} filler words` : ""}
              {lastAnswer.tooShort ? " · try adding a detail" : lastAnswer.hasExample ? " · good example" : ""}
            </p>
          )}
          <form className="sim__controls" onSubmit={(e) => { e.preventDefault(); answer(input); }}>
            <button type="button" className={`icon-btn ${mic.listening ? "icon-btn--rec" : ""}`} onClick={toggleMic} disabled={!mic.supported || waiting || !!calm} title={mic.listening ? "Send now (or stay silent 8 s)" : "Speak"}>
              {mic.listening ? <Square size={16} /> : <Mic size={18} />}
            </button>
            <input className="input" placeholder={waiting ? "Waiting for the others…" : mic.busy ? "Transcribing…" : mic.listening ? `Speak… sent automatically after ${Math.round(mic.silenceMs / 1000)} s of silence` : "Answer by voice, or type here"} value={input} onChange={(e) => setInput(e.target.value)} disabled={mic.listening || waiting || !!calm} />
            <button type="submit" className="icon-btn icon-btn--on" disabled={!input.trim() || waiting || !!calm} aria-label="Send"><Send size={16} /></button>
            <button type="button" className={`icon-btn ${camera ? "icon-btn--on" : ""}`} onClick={() => setCamera(!camera)} title="Posture coach (camera)">{camera ? <Camera size={18} /> : <CameraOff size={18} />}</button>
            {camera && <button type="button" className="icon-btn" onClick={coach.recalibrate} title="Recalibrate"><RefreshCw size={16} /></button>}
            <button type="button" className="icon-btn" onClick={() => onAlert({ posture: { score: null, reasons: [], positives: [] }, voice: { score: null, reasons: [], positives: [] }, alert: true, faceCovered: false, alertBelow: below, reasons: [], tip: "Breathe in slowly for four seconds, and out for six. You're doing well.", tracking: { face: true, pose: true, hands: true } })} title="Breathing break"><Wind size={18} /></button>
            <Button variant="danger" className="btn--sm" onClick={end}><PhoneOff size={16} /> End</Button>
          </form>
        </div>
        <div className="card" style={{ minHeight: 0 }}>
          <h2 className="card__title">Transcript</h2>
          <div className="chat__log" ref={logRef}>
            {transcript.map((t, i) => (
              <div key={i} className={`bubble ${t.role === "user" ? "bubble--me" : "bubble--them"}`} style={{ maxWidth: "92%" }}>
                <div className="bubble__meta">{t.role === "user" ? `You · ${countWords(t.content)} words${t.posture != null ? ` · posture ${t.posture}` : ""}${t.voice != null ? ` · voice ${t.voice}` : ""}` : t.name}</div>{t.content}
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
type Review = { question: string; answer: string; comment: string; words: number; wpm: number | null; posture: number | null; voice: number | null };
type Metrics = { answers: number; totalWords: number; avgWords: number; avgWpm: number | null; fillers: number; topFillers: string[]; repetitions: number; examples: number; questionsAsked: number };
type ResultData = { feedback: Feedback; composure: { posture: number | null; voice: number | null }; alerts?: number; note: string | null };

function Result({ data, onAgain, onNew }: { data: ResultData; onAgain: () => void; onNew: () => void }) {
  const f = data.feedback;
  const m = f.metrics;
  const rings: [string, number][] = [["Clarity", f.clarity], ["Structure", f.structure], ["Relevance", f.relevance]];
  const c = data.composure;
  return (
    <>
      <div className="page-head"><div className="page-head__text"><p className="eyebrow">Session feedback</p><h1 className="page-title">Nice work showing up.</h1><p className="page-sub">{f.summary}</p></div></div>
      {data.note && <div className="card card--soft"><p className="muted">{data.note}</p></div>}
      <div className="grid grid--3">
        {rings.map(([k, v]) => (
          <div key={k} className="card" style={{ alignItems: "center" }}>
            <div className="score-ring" style={{ ["--v" as string]: v * 10 }}><span>{v}</span></div>
            <p className="muted">{k} / 10</p>
          </div>
        ))}
      </div>
      <div className="grid grid--2">
        <div className="card" style={{ alignItems: "center" }}>
          <div className="score-ring" style={{ ["--v" as string]: c.posture ?? 0 }}><span>{c.posture ?? "—"}</span></div>
          <p className="muted" style={{ textAlign: "center" }}>Posture / 100: shoulders relaxed, open hands, face visible</p>
        </div>
        <div className="card" style={{ alignItems: "center" }}>
          <div className="score-ring" style={{ ["--v" as string]: c.voice ?? 0 }}><span>{c.voice ?? "—"}</span></div>
          <p className="muted" style={{ textAlign: "center" }}>Voice / 100: calm pace, no repeated words, steady tone{data.alerts ? ` · ${data.alerts} calm break${data.alerts > 1 ? "s" : ""}` : ""}</p>
        </div>
      </div>
      {m && (
        <div className="grid grid--4">
          <div className="card"><p className="muted">Words spoken</p><p className="stat">{m.totalWords}</p><p className="muted">~{m.avgWords} per answer</p></div>
          <div className="card"><p className="muted">Speaking pace</p><p className="stat">{m.avgWpm ?? "—"}</p><p className="muted">words/min (calm: 120-150)</p></div>
          <div className="card"><p className="muted">Repeated · filler words</p><p className="stat">{m.repetitions ?? 0} · {m.fillers}</p><p className="muted">{m.topFillers.length ? m.topFillers.join(", ") : "no fillers"}</p></div>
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
              <p className="muted">{a.words} words{a.wpm ? ` · ${a.wpm} words/min` : ""}{a.posture != null ? ` · posture ${a.posture}` : ""}{a.voice != null ? ` · voice ${a.voice}` : ""}</p>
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
    | { phase: "result"; last: { scenario: Scenario; topic?: string; coach: boolean }; data: ResultData }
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
        const r = await api<ResultData & { progress: ProgressDelta }>("/simulation/end", { body: { scenario: scenario.id, topic, transcript, stress } });
        progress(r.progress);
        setState({ phase: "result", last: { scenario, topic, coach }, data: r });
      } catch (e) { toast((e as Error).message); setState({ phase: "setup" }); }
    }} />
  );
}
