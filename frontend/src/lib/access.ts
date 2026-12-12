/** Mirrors backend/src/lib/access.ts: which level opens which feature (the server enforces it). */
export const FEATURE_LEVEL = { community: 2, connect: 2, outings: 2, events: 3 } as const;
export type Feature = keyof typeof FEATURE_LEVEL;
export const canUse = (level: number | undefined, f: Feature) => (level ?? 1) >= FEATURE_LEVEL[f];
