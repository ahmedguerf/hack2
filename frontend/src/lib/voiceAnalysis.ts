/**
 * Live voice measures from the microphone (Web Audio API, nothing is uploaded for this):
 *  - voice activity (speaking / silent) with an adaptive noise floor, used for auto-send after a silence,
 *  - pitch (fundamental frequency, YIN algorithm), to spot a very low / very high or tense voice,
 *  - the person's usual pitch, learned from their first seconds of speech in the session,
 *  - the real speaking time (first word -> last word), so the pace isn't diluted by silences.
 */
type Frame = { t: number; db: number; pitch: number | null; speech: boolean };

let sessionPitchBaseline: number | null = null;   // shared by all answers of the page session
const baselinePitches: number[] = [];

const median = (a: number[]) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };

/**
 * YIN pitch detector (de Cheveigné & Kawahara 2002) on a 2x-downsampled frame, 70-400 Hz.
 * Much less prone to octave errors than a raw autocorrelation peak. Returns null for unvoiced frames.
 */
export function detectPitch(raw: Float32Array, sampleRate: number): number | null {
  // downsample by 2 (average pairs): pitch lives far below the new Nyquist, and it's 4x cheaper
  const n = raw.length >> 1;
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = (raw[2 * i] + raw[2 * i + 1]) / 2;
  const sr = sampleRate / 2;
  const tauMin = Math.floor(sr / 400), tauMax = Math.min(Math.floor(sr / 70), n >> 1);
  const w = n - tauMax;
  const d = new Float32Array(tauMax + 1);
  for (let tau = 1; tau <= tauMax; tau++) {
    let s = 0;
    for (let i = 0; i < w; i++) { const diff = x[i] - x[i + tau]; s += diff * diff; }
    d[tau] = s;
  }
  // cumulative mean normalised difference
  let run = 0;
  const cmnd = new Float32Array(tauMax + 1);
  cmnd[0] = 1;
  for (let tau = 1; tau <= tauMax; tau++) { run += d[tau]; cmnd[tau] = run ? (d[tau] * tau) / run : 1; }
  // first dip under the threshold, then walk down to its local minimum
  let tau = -1;
  for (let t = tauMin; t <= tauMax; t++) {
    if (cmnd[t] < 0.15) { while (t + 1 <= tauMax && cmnd[t + 1] < cmnd[t]) t++; tau = t; break; }
  }
  if (tau < 0) {
    // noisy room: accept the deepest dip if it is still clearly periodic
    let min = 1;
    for (let t = tauMin; t <= tauMax; t++) min = Math.min(min, cmnd[t]);
    if (min > 0.35) return null; // no clear periodicity: breath, noise, unvoiced consonant
    // the FIRST local minimum close to the best one = the true period (later ones are octaves below)
    for (let t = Math.max(tauMin, 1); t < tauMax; t++) {
      if (cmnd[t] <= min + 0.06 && cmnd[t] <= cmnd[t - 1] && cmnd[t] <= cmnd[t + 1]) { tau = t; break; }
    }
    if (tau < 0) return null;
  }
  // parabolic interpolation for sub-sample precision
  const a = cmnd[tau - 1] ?? cmnd[tau], b = cmnd[tau], c = cmnd[tau + 1] ?? cmnd[tau];
  const den = a + c - 2 * b;
  const shift = den ? (a - c) / (2 * den) : 0;
  const f = sr / (tau + Math.max(-1, Math.min(1, shift)));
  return f >= 70 && f <= 400 ? f : null;
}

export class VoiceAnalyser {
  private ctx: AudioContext;
  private analyser: AnalyserNode;
  private buf: Float32Array<ArrayBuffer>;
  private timer: number;
  private frames: Frame[] = [];
  private noiseFloor: number | null = null;
  private speechRun = 0;             // consecutive speech frames
  private speechMsTotal = 0;
  private lastTick = Date.now();
  spokeAt: number | null = null;     // start of the first real speech (>= ~250 ms of voice)
  lastVoiceAt: number | null = null; // last speech frame

  constructor(stream: MediaStream) {
    this.ctx = new AudioContext();
    // created after an await (getUserMedia): browsers may start it suspended, which yields pure silence
    this.ctx.resume().catch(() => null);
    const src = this.ctx.createMediaStreamSource(stream);
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    src.connect(this.analyser);
    this.buf = new Float32Array(new ArrayBuffer(this.analyser.fftSize * 4));
    this.timer = window.setInterval(() => this.tick(), 50);
  }

  private tick() {
    if (this.ctx.state === "suspended") { this.ctx.resume().catch(() => null); return; }
    this.analyser.getFloatTimeDomainData(this.buf);
    let sum = 0;
    for (let i = 0; i < this.buf.length; i++) sum += this.buf[i] * this.buf[i];
    const db = 20 * Math.log10(Math.sqrt(sum / this.buf.length) + 1e-8);
    const t = Date.now();
    const dt = Math.min(200, t - this.lastTick);
    this.lastTick = t;

    // adaptive noise floor: drops instantly to quieter levels, creeps up slowly (≈ +1 dB/s)
    // so speaking right away, or a noisier room later on, doesn't break detection
    if (this.noiseFloor == null || db < this.noiseFloor) this.noiseFloor = db;
    else this.noiseFloor += 0.05;
    const threshold = Math.max(-58, Math.min(-35, this.noiseFloor + 12));

    const loud = db > threshold;
    const pitch = loud ? detectPitch(this.buf, this.ctx.sampleRate) : null;
    // speech = loud AND voiced (periodic), or clearly loud (consonants, whispering): ignores clicks and fans
    const speech = loud && (pitch != null || db > threshold + 8);
    this.speechRun = speech ? this.speechRun + 1 : 0;
    if (speech) {
      this.speechMsTotal += dt;
      this.lastVoiceAt = t;
      if (!this.spokeAt && this.speechMsTotal >= 250) this.spokeAt = t - this.speechMsTotal;
    }
    if (pitch && sessionPitchBaseline == null && this.speechRun >= 2) {
      baselinePitches.push(pitch);
      if (baselinePitches.length >= 60) sessionPitchBaseline = median(baselinePitches); // ~3 s of voiced speech
    }
    this.frames.push({ t, db, pitch, speech });
    if (this.frames.length > 4000) this.frames.splice(0, 1000);
  }

  /** Summary of the last `ms` milliseconds (or the whole recording). */
  stats(ms?: number) {
    const from = ms ? Date.now() - ms : 0;
    const f = this.frames.filter((x) => x.t >= from && x.speech);
    const pitches = f.map((x) => x.pitch).filter((x): x is number => x != null);
    return {
      pitchHz: pitches.length >= 5 ? Math.round(median(pitches)!) : null,
      pitchBaselineHz: sessionPitchBaseline ? Math.round(sessionPitchBaseline) : null,
      volumeDb: f.length >= 5 ? Math.round(f.reduce((a, x) => a + x.db, 0) / f.length) : null,
    };
  }

  /** Time actually spent talking: from the first word to the last (pauses between words included). */
  speakingMs() { return this.spokeAt && this.lastVoiceAt ? Math.max(0, this.lastVoiceAt - this.spokeAt) : 0; }

  /** Silence since the last speech (null before the person has spoken). */
  silentForMs() { return this.spokeAt && this.lastVoiceAt ? Date.now() - this.lastVoiceAt : null; }

  /** Current level relative to the noise floor, 0..1 (for a mic level indicator). */
  level() {
    const last = this.frames[this.frames.length - 1];
    if (!last || this.noiseFloor == null) return 0;
    return Math.max(0, Math.min(1, (last.db - this.noiseFloor) / 35));
  }

  close() { clearInterval(this.timer); this.ctx.close().catch(() => null); }
}
