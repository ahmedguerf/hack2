import { HttpError } from "./core";
import type { Level, User } from "./types";

/**
 * What each level opens (enforced on the server):
 *  - Level 1 (Practice): Sage, simulations, challenges. Community, Connect, Outings and Events are locked.
 *  - Level 2 (Connect): + community rooms, matching & messages, outings.
 *  - Level 3 (Community): everything, including community events.
 */
export const FEATURE_LEVEL = { community: 2, connect: 2, outings: 2, events: 3 } as const;
export type Feature = keyof typeof FEATURE_LEVEL;
const NAMES: Record<Feature, string> = { community: "Community rooms", connect: "Matching and messages", outings: "Outings", events: "Community events" };

export const canUse = (u: Pick<User, "level" | "role">, f: Feature) => (u.role ?? "patient") === "patient" && u.level >= FEATURE_LEVEL[f];

export function assertFeature(u: User, f: Feature) {
  if (u.role === "doctor") throw new HttpError(403, `${NAMES[f]} are for patients`);
  if (u.level < FEATURE_LEVEL[f]) throw new HttpError(403, `${NAMES[f]} open at Level ${FEATURE_LEVEL[f]}. Keep practising: you'll get there at your own pace.`);
}

/** Who can match / message whom: Level 2 and Level 3 patients can connect with each other. */
export const PEER_LEVELS: Level[] = [2, 3];
export const canPeer = (a: Level, b: Level) => PEER_LEVELS.includes(a) && PEER_LEVELS.includes(b);

/** Community rooms: Level 2 sees the Level 2 rooms; Level 3 sees Level 2 and Level 3 rooms. */
export const canEnterRoom = (userLevel: Level, roomLevel: Level) => userLevel >= FEATURE_LEVEL.community && roomLevel >= FEATURE_LEVEL.community && roomLevel <= userLevel;
