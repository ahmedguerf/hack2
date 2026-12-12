import { useCallback, useEffect, useRef, useState } from "react";
import { request } from "./api";
import { useAuth } from "../app/AuthContext";
import { VoiceAnalyser } from "./voiceAnalysis";
import { voiceSignal, type VoiceSignal } from "./speech";

/* ---------------- Text-to-speech ---------------- */
// Backend TTS (Groq Orpheus) when configured; otherwise the browser's speechSynthesis.
let currentAudio: HTMLAudioElement | null = null;

const BROWSER_VOICE_HINT: Record<string, RegExp> = {
  hannah: /female|samantha|zira|jenny|aria|google us english/i, diana: /female|zira|susan|hazel/i, autumn: /female|libby|sonia/i,
  daniel: /male|david|daniel|guy|google uk english male/i, austin: /male|mark|guy/i, troy: /male|david|ryan/i,
};

function browserSpeak(text: string, voice?: string, rate = 1): Promise<void> {
  return new Promise((resolve) => {
    if (!("speechSynthesis" in window)) return resolve();
    const u = new SpeechSynthesisUtterance(text);
    const voices = speechSynthesis.getVoices().filter((v) => v.lang.startsWith("en"));
    const hint = voice ? BROWSER_VOICE_HINT[voice] : undefined;
    u.voice = (hint && voices.find((v) => hint.test(v.name))) || voices[0] || null;
    u.rate = rate;
    u.onend = () => resolve();
    u.onerror = () => resolve();
    speechSynthesis.speak(u);
  });
}

export function stopSpeaking() {
  currentAudio?.pause(); currentAudio = null;
  if ("speechSynthesis" in window) speechSynthesis.cancel();
}

export async function speak(text: string, opts: { voice?: string; useServer?: boolean; rate?: number } = {}): Promise<void> {
  stopSpeaking();
  if (opts.useServer) {
    try {
      const res = await request("/ai/tts", { body: { text, voice: opts.voice } });
      if (res.status === 200) {
        const url = URL.createObjectURL(await res.blob());
        const audio = new Audio(url);
        currentAudio = audio;
        await new Promise<void>((resolve) => {
          audio.onended = audio.onerror = () => { URL.revokeObjectURL(url); resolve(); };
          audio.play().catch(() => resolve());
        });
        return;
      }
    } catch { /* fall back to the browser */ }
  }
  await browserSpeak(text, opts.voice, opts.rate);
}

export function useSpeaker() {
  const { config } = useAuth();
  const [speaking, setSpeaking] = useState(false);
  const say = useCallback(async (text: string, voice?: string, rate?: number) => {
    setSpeaking(true);
    try { await speak(text, { voice, rate, useServer: config?.tts === "groq" }); } finally { setSpeaking(false); }
  }, [config?.tts]);
  useEffect(() => () => stopSpeaking(), []);
  return { say, speaking, stop: () => { stopSpeaking(); setSpeaking(false); } };
}

/* ---------------- Speech-to-text ---------------- */
// Backend STT (Groq Whisper) when configured: record with MediaRecorder and upload.
// Otherwise: the browser's Web Speech API (Chrome / Edge).
// In both cases the mic is also analysed live (VoiceAnalyser): voice measures + auto-send after a silence.
type SR = any;
const SpeechRecognitionImpl: SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

/**
 * `problem` explains an empty text:
 *  - "idle": stop() was called when nothing was recording (e.g. a click right as auto-send fired): ignore it
 *  - "too_short": almost no audio was recorded
 *  - "no_speech": the audio held no recognisable words
 *  - "server": the transcription service couldn't be reached
 */
export type RecordingProblem = "idle" | "too_short" | "no_speech" | "server";
export interface Recording { text: string; durationMs: number; voice: VoiceSignal; problem?: RecordingProblem }

/** A message for the user when a recording produced no text (null = say nothing). */
export function recordingProblemMessage(r: Recording): string | null {
  switch (r.problem) {
    case "idle": return null;
    case "too_short": return "The recording was too short. Hold on a little longer, or check that your microphone works.";
    case "server": return "Couldn't reach the transcription service (is the backend running?). Try again in a moment, or type your message.";
    default: return r.voice.speaking ? "I heard you but couldn't make out the words. Try speaking a bit closer to the microphone." : "I didn't hear anything. Check your microphone, or type your message.";
  }
}

export function useListener(lang = "en-US", opts: { onAutoStop?: (r: Recording) => void } = {}) {
  const { config } = useAuth();
  const server = config?.stt === "groq";
  const silenceMs = config?.autoSendSilenceMs ?? 8000;
  const supported = server ? !!navigator.mediaDevices?.getUserMedia && "MediaRecorder" in window : !!SpeechRecognitionImpl;
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [busy, setBusy] = useState(false);
  const [silentFor, setSilentFor] = useState<number | null>(null);
  const [level, setLevel] = useState(0);
  const [heard, setHeard] = useState(false);
  const live = useRef<{ stop: () => void } | null>(null);
  const rec = useRef<{ stop: () => Promise<{ text: string; problem?: RecordingProblem }> } | null>(null);
  const analyser = useRef<VoiceAnalyser | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const startedAt = useRef<number | null>(null);
  const interimRef = useRef("");
  const onAuto = useRef(opts.onAutoStop);
  onAuto.current = opts.onAutoStop;

  const stopLive = () => { live.current?.stop(); live.current = null; };

  /** Browser speech recognition that keeps running until stopped (Chrome ends it by itself after a pause). */
  const browserRecognition = (onText: (finalText: string, interim: string) => void) => {
    const r = new SpeechRecognitionImpl();
    r.lang = lang; r.continuous = true; r.interimResults = true;
    let finalText = "";
    let stopped = false;
    r.onresult = (e: any) => {
      let partial = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) finalText += e.results[i][0].transcript + " ";
        else partial += e.results[i][0].transcript;
      }
      onText(finalText, partial);
    };
    let ended: (() => void) | null = null;
    r.onend = () => { if (stopped) ended?.(); else try { r.start(); } catch { /* already running */ } };
    r.onerror = (e: any) => { if (e?.error === "not-allowed" || e?.error === "service-not-allowed") { stopped = true; ended?.(); } };
    r.start();
    return {
      text: () => finalText.trim(),
      stop: () => new Promise<void>((resolve) => { stopped = true; ended = resolve; try { r.stop(); } catch { resolve(); } window.setTimeout(resolve, 1500); }),
    };
  };

  const cleanup = () => {
    analyser.current?.close(); analyser.current = null;
    stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null;
  };

  const stop = useCallback(async (): Promise<Recording> => {
    const r = rec.current;
    if (!r) return { text: "", durationMs: 0, voice: voiceSignal("", 0, null), problem: "idle" as const };
    rec.current = null;
    const a = analyser.current;
    const audio = a?.stats() ?? null;
    const speakingMs = a?.speakingMs() ?? 0;
    startedAt.current = null;
    setListening(false); setSilentFor(null); setLevel(0); setHeard(false);
    const liveText = interimRef.current;
    stopLive();
    const out = await r.stop();
    let text = out.text;
    let problem: RecordingProblem | undefined = text ? undefined : out.problem ?? "no_speech";
    if (!text && liveText) { text = liveText; problem = undefined; } // transcription failed: keep the live transcript
    cleanup();
    setInterim(""); interimRef.current = "";
    return { text, durationMs: speakingMs, voice: voiceSignal(text, speakingMs, audio), problem };
  }, []);

  const start = useCallback(async () => {
    if (rec.current) return;
    setInterim(""); interimRef.current = "";
    const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    stream.current = s;
    analyser.current = new VoiceAnalyser(s);
    if (server) {
      const mr = new MediaRecorder(s);
      const chunks: Blob[] = [];
      mr.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      mr.start();
      // live captions + live pace/repetitions while Whisper records (Chrome / Edge); Whisper gives the final text
      if (SpeechRecognitionImpl) {
        try {
          const sr = browserRecognition((f, p) => { interimRef.current = (f + p).trim(); setInterim(interimRef.current); });
          live.current = { stop: () => { sr.stop(); } };
        } catch { /* captions are optional */ }
      }
      rec.current = {
        stop: () => new Promise((resolve) => {
          mr.onstop = async () => {
            const blob = new Blob(chunks, { type: mr.mimeType || "audio/webm" });
            if (blob.size < 2000) return resolve({ text: "", problem: "too_short" });
            const form = new FormData();
            form.append("audio", blob, "speech.webm");
            form.append("language", lang.slice(0, 2));
            setBusy(true);
            // one retry: a backend restart or a network blip shouldn't lose what the person said
            for (let attempt = 0; attempt < 2; attempt++) {
              try {
                const res = await request("/ai/stt", { form });
                if (res.ok) { const text = String((await res.json()).text ?? "").trim(); setBusy(false); return resolve(text ? { text } : { text: "", problem: "no_speech" }); }
              } catch { /* retry */ }
              if (attempt === 0) await new Promise((w) => setTimeout(w, 1200));
            }
            setBusy(false);
            resolve({ text: "", problem: "server" });
          };
          if (mr.state === "inactive") mr.onstop?.(new Event("stop")); else mr.stop();
        }),
      };
    } else {
      if (!SpeechRecognitionImpl) { cleanup(); throw new Error("Speech recognition isn't supported in this browser. Try Chrome or Edge, or type instead."); }
      const sr = browserRecognition((f, p) => { interimRef.current = (f + p).trim(); setInterim(interimRef.current); });
      // the last words may still be "interim" when we stop: keep them if they never became final
      rec.current = { stop: async () => { const before = interimRef.current; await sr.stop(); const text = sr.text() || before; return text ? { text } : { text: "", problem: "no_speech" as const }; } };
    }
    startedAt.current = Date.now();
    setListening(true);
  }, [server, lang]);

  // auto-send: once the person has spoken, a silence of `silenceMs` ends the recording
  useEffect(() => {
    if (!listening) return;
    const id = window.setInterval(async () => {
      const a = analyser.current;
      const silent = a?.silentForMs() ?? null;
      setSilentFor(silent);
      setLevel(a?.level() ?? 0);
      setHeard(!!a?.spokeAt);
      if (a?.spokeAt && silent != null && silent >= silenceMs && rec.current) {
        const r = await stop();
        onAuto.current?.(r);
      }
    }, 250);
    return () => clearInterval(id);
  }, [listening, silenceMs, stop]);

  useEffect(() => () => { rec.current?.stop().catch(() => null); rec.current = null; stopLive(); cleanup(); }, []);

  /** Live voice signal (for the composure coach while speaking). */
  const signal = useCallback((): VoiceSignal | null => {
    const a = analyser.current;
    if (!startedAt.current || !a || !a.spokeAt) return null; // nothing said yet: nothing to score
    return voiceSignal(interimRef.current, a.speakingMs(), a.stats(4000));
  }, []);

  return { start, stop, signal, listening, interim, busy, supported, silentFor, silenceMs, level, heard, mode: server ? "groq" : "browser" };
}
