import { FaceLandmarker, FilesetResolver, HandLandmarker, PoseLandmarker } from "@mediapipe/tasks-vision";

/**
 * Extracts stress-related features from the webcam, entirely in the browser:
 *  - eyes  (blink, squint)            from face blendshapes
 *  - mouth (lip press / roll, jaw)    from face blendshapes
 *  - brow  (frown)                    from face blendshapes
 *  - shoulders (raised, uneven) and posture (head dropping) from pose landmarks
 *  - hands: open palm vs closed fist, and a hand covering the face (hand landmarks)
 *  - fidgeting (head motion)
 * Only these numbers are sent to the backend — never video frames.
 */
export interface StressSample {
  t: number; blink: number; squint: number; browDown: number; mouthPress: number; jawOpen: number;
  shoulderGap: number; shoulderTilt: number; headDrop: number; motion: number; face: boolean; pose: boolean;
  hands: number; handOpen: number | null; faceCovered: boolean;
}

const WASM = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.4.0/wasm";
const FACE_MODEL = "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";
const POSE_MODEL = "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";
const HAND_MODEL = "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";

type Models = { face: FaceLandmarker; pose: PoseLandmarker; hand: HandLandmarker };
let models: Promise<Models> | null = null;

async function create(delegate: "GPU" | "CPU") {
  const fileset = await FilesetResolver.forVisionTasks(WASM);
  const [face, pose, hand] = await Promise.all([
    FaceLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: FACE_MODEL, delegate }, runningMode: "VIDEO", numFaces: 1, outputFaceBlendshapes: true,
    }),
    PoseLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: POSE_MODEL, delegate }, runningMode: "VIDEO", numPoses: 1,
    }),
    HandLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: HAND_MODEL, delegate }, runningMode: "VIDEO", numHands: 2,
    }),
  ]);
  return { face, pose, hand };
}

export function loadModels() {
  models ??= create("GPU").catch(() => create("CPU"));
  models.catch(() => { models = null; });
  return models;
}

type P = { x: number; y: number; visibility?: number };
const dist = (a: P, b: P) => Math.hypot(a.x - b.x, a.y - b.y);

/** 0 = closed fist .. 1 = open palm: how far each fingertip is from the wrist compared with its knuckle. */
function openness(h: P[]) {
  const fingers: [number, number][] = [[8, 5], [12, 9], [16, 13], [20, 17]];
  const r = fingers.map(([tip, mcp]) => dist(h[tip], h[0]) / (dist(h[mcp], h[0]) || 1));
  const m = r.reduce((a, x) => a + x, 0) / r.length;
  return Math.max(0, Math.min(1, (m - 1.15) / (1.75 - 1.15)));
}
type Box = { x0: number; y0: number; x1: number; y1: number };

export class FeatureExtractor {
  private prevNose: P | null = null;
  private lastTs = -1;
  private lastFaceBox: Box | null = null;
  private lastFaceAt = 0;
  constructor(private face: FaceLandmarker, private pose: PoseLandmarker, private hand: HandLandmarker) {}

  sample(video: HTMLVideoElement): StressSample | null {
    if (video.readyState < 2 || !video.videoWidth) return null;
    let ts = performance.now();
    if (ts <= this.lastTs) ts = this.lastTs + 1;
    this.lastTs = ts;

    const f = this.face.detectForVideo(video, ts);
    const p = this.pose.detectForVideo(video, ts);
    const h = this.hand.detectForVideo(video, ts);
    const s: StressSample = {
      t: Date.now(), blink: 0, squint: 0, browDown: 0, mouthPress: 0, jawOpen: 0,
      shoulderGap: 0, shoulderTilt: 0, headDrop: 0, motion: 0, face: false, pose: false,
      hands: 0, handOpen: null, faceCovered: false,
    };

    const shapes = f.faceBlendshapes?.[0]?.categories;
    const lm = f.faceLandmarks?.[0];
    if (shapes && lm) {
      const b = Object.fromEntries(shapes.map((c) => [c.categoryName, c.score]));
      const avg = (...k: string[]) => k.reduce((a, x) => a + (b[x] ?? 0), 0) / k.length;
      s.face = true;
      s.blink = avg("eyeBlinkLeft", "eyeBlinkRight");
      s.squint = avg("eyeSquintLeft", "eyeSquintRight");
      s.browDown = avg("browDownLeft", "browDownRight");
      s.mouthPress = avg("mouthPressLeft", "mouthPressRight", "mouthRollLower", "mouthRollUpper");
      s.jawOpen = b.jawOpen ?? 0;
      const faceWidth = dist(lm[234], lm[454]) || 1;
      const nose = lm[1];
      s.motion = this.prevNose ? dist(nose, this.prevNose) / faceWidth : 0;
      this.prevNose = nose;
      const xs = lm.map((q) => q.x), ys = lm.map((q) => q.y);
      this.lastFaceBox = { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
      this.lastFaceAt = Date.now();
    } else {
      this.prevNose = null;
    }

    // hands: openness, and whether a hand is over the face (or where the face was a moment ago)
    const hands = (h.landmarks ?? []) as P[][];
    if (hands.length) {
      s.hands = hands.length;
      s.handOpen = hands.reduce((a, x) => a + openness(x), 0) / hands.length;
      const box = this.lastFaceBox && Date.now() - this.lastFaceAt < 3000 ? this.lastFaceBox : null;
      if (box) {
        const pad = 0.04;
        const inFace = (q: P) => q.x > box.x0 - pad && q.x < box.x1 + pad && q.y > box.y0 - pad && q.y < box.y1 + pad;
        // a hand covers the face when many of its points are inside the face box (face often stops being detected)
        s.faceCovered = hands.some((x) => x.filter(inFace).length >= 8) && (!s.face || hands.some((x) => x.filter(inFace).length >= 14));
      }
    }

    const pl = p.landmarks?.[0];
    if (pl && (pl[11].visibility ?? 0) > 0.5 && (pl[12].visibility ?? 0) > 0.5) {
      const sw = dist(pl[11], pl[12]) || 1;
      const shoulderY = (pl[11].y + pl[12].y) / 2;
      const earY = (pl[7].y + pl[8].y) / 2;
      s.pose = true;
      s.shoulderGap = (shoulderY - earY) / sw;
      s.shoulderTilt = Math.abs(pl[11].y - pl[12].y) / sw;
      s.headDrop = (shoulderY - pl[0].y) / sw;
    }
    return s;
  }
}
