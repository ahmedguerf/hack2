import { FaceLandmarker, FilesetResolver, PoseLandmarker } from "@mediapipe/tasks-vision";

/**
 * Extracts stress-related features from the webcam, entirely in the browser:
 *  - eyes  (blink, squint)            from face blendshapes
 *  - mouth (lip press / roll, jaw)    from face blendshapes
 *  - brow  (frown)                    from face blendshapes
 *  - shoulders (raised, uneven) and posture (head dropping) from pose landmarks
 *  - fidgeting (head motion)
 * Only these numbers are sent to the backend — never video frames.
 */
export interface StressSample {
  t: number; blink: number; squint: number; browDown: number; mouthPress: number; jawOpen: number;
  shoulderGap: number; shoulderTilt: number; headDrop: number; motion: number; face: boolean; pose: boolean;
}

const WASM = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.4.0/wasm";
const FACE_MODEL = "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";
const POSE_MODEL = "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";

let models: Promise<{ face: FaceLandmarker; pose: PoseLandmarker }> | null = null;

async function create(delegate: "GPU" | "CPU") {
  const fileset = await FilesetResolver.forVisionTasks(WASM);
  const [face, pose] = await Promise.all([
    FaceLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: FACE_MODEL, delegate }, runningMode: "VIDEO", numFaces: 1, outputFaceBlendshapes: true,
    }),
    PoseLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: POSE_MODEL, delegate }, runningMode: "VIDEO", numPoses: 1,
    }),
  ]);
  return { face, pose };
}

export function loadModels() {
  models ??= create("GPU").catch(() => create("CPU"));
  models.catch(() => { models = null; });
  return models;
}

type P = { x: number; y: number; visibility?: number };
const dist = (a: P, b: P) => Math.hypot(a.x - b.x, a.y - b.y);

export class FeatureExtractor {
  private prevNose: P | null = null;
  private lastTs = -1;
  constructor(private face: FaceLandmarker, private pose: PoseLandmarker) {}

  sample(video: HTMLVideoElement): StressSample | null {
    if (video.readyState < 2 || !video.videoWidth) return null;
    let ts = performance.now();
    if (ts <= this.lastTs) ts = this.lastTs + 1;
    this.lastTs = ts;

    const f = this.face.detectForVideo(video, ts);
    const p = this.pose.detectForVideo(video, ts);
    const s: StressSample = {
      t: Date.now(), blink: 0, squint: 0, browDown: 0, mouthPress: 0, jawOpen: 0,
      shoulderGap: 0, shoulderTilt: 0, headDrop: 0, motion: 0, face: false, pose: false,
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
    } else {
      this.prevNose = null;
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
