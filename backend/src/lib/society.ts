import { env, isRealKey } from "./env";
import { today } from "./core";
import { complete, parseJson } from "./ai/llm";
import type { Level, User } from "./types";

/**
 * "Outings": bridges from the app to real social life, matched to the patient's interests.
 *  - Films now in cinemas (TMDB, free key) for people who like movies,
 *  - Live events near them (Ticketmaster Discovery, free key) by interest,
 *  - Activity ideas (always available) with a search link, so nothing is invented.
 * Each suggestion comes with a "social step" adapted to the level (graded exposure):
 *   L1 go alone (low pressure) -> L2 go with a match -> L3 propose it to the community as a group event.
 * The AI only ranks the given items and writes the "why" + step; it never invents listings.
 */

export interface Suggestion {
  id: string;
  kind: "movie" | "event" | "idea";
  title: string;
  subtitle: string;            // genre, venue, date...
  description: string;
  interest: string | null;
  date: string | null;         // YYYY-MM-DD when known
  image: string | null;
  url: string | null;          // listing or search link
  why: string;                 // why it fits this person
  step: string;                // social step for their level
}

/* ---------------- sources ---------------- */

const TMDB_GENRES: Record<number, string> = {
  28: "Action", 12: "Adventure", 16: "Animation", 35: "Comedy", 80: "Crime", 99: "Documentary", 18: "Drama", 10751: "Family",
  14: "Fantasy", 36: "History", 27: "Horror", 10402: "Music", 9648: "Mystery", 10749: "Romance", 878: "Science fiction", 53: "Thriller", 10752: "War", 37: "Western",
};
/** Interests that make a film more relevant (genre ids). */
const INTEREST_GENRES: Record<string, number[]> = {
  Movies: [], Music: [10402], Science: [878, 99], Technology: [878], Anime: [16], Art: [99, 36, 18], Travel: [12, 99], Nature: [99, 12],
  Sports: [28, 99], Gaming: [28, 878, 14], Books: [18, 36], History: [36],
};

async function getJson(url: string, timeoutMs = 6000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(url, { signal: ctrl.signal });
    if (!r.ok) throw new Error(`${r.status}`);
    return await r.json();
  } finally { clearTimeout(t); }
}

async function moviesNowPlaying(country: string, interests: string[]): Promise<Omit<Suggestion, "why" | "step">[]> {
  if (!isRealKey(env.tmdbKey)) return [];
  const region = country ? `&region=${encodeURIComponent(country)}` : "";
  const data = await getJson(`https://api.themoviedb.org/3/movie/now_playing?api_key=${env.tmdbKey}&language=en-US&page=1${region}`);
  const liked = new Set(interests.flatMap((i) => INTEREST_GENRES[i] ?? []));
  type M = { id: number; title: string; overview: string; release_date: string; poster_path: string | null; genre_ids: number[]; vote_average: number; popularity: number };
  return (data.results as M[])
    .filter((m) => m.overview)
    .sort((a, b) => (b.genre_ids.filter((g) => liked.has(g)).length - a.genre_ids.filter((g) => liked.has(g)).length) || b.popularity - a.popularity)
    .slice(0, 6)
    .map((m) => ({
      id: `movie:${m.id}`, kind: "movie" as const, title: m.title,
      subtitle: [m.genre_ids.map((g) => TMDB_GENRES[g]).filter(Boolean).slice(0, 2).join(", "), m.vote_average ? `★ ${m.vote_average.toFixed(1)}` : ""].filter(Boolean).join(" · "),
      description: m.overview.length > 220 ? m.overview.slice(0, 220) + "…" : m.overview,
      interest: "Movies", date: m.release_date || null,
      image: m.poster_path ? `https://image.tmdb.org/t/p/w342${m.poster_path}` : null,
      url: `https://www.themoviedb.org/movie/${m.id}`,
    }));
}

const TM_CLASS: Record<string, string> = { Music: "music", Sports: "sports", Art: "arts", Movies: "film", Books: "literary", Gaming: "gaming", Technology: "technology", Science: "science", Fitness: "fitness", Anime: "anime" };

async function liveEvents(city: string, country: string, interests: string[]): Promise<Omit<Suggestion, "why" | "step">[]> {
  if (!isRealKey(env.ticketmasterKey) || (!city && !country)) return [];
  const out: Omit<Suggestion, "why" | "step">[] = [];
  for (const interest of interests.filter((i) => TM_CLASS[i]).slice(0, 3)) {
    const params = new URLSearchParams({ apikey: env.ticketmasterKey, size: "4", sort: "date,asc", startDateTime: new Date().toISOString().slice(0, 19) + "Z" });
    if (city) params.set("city", city);
    if (country) params.set("countryCode", country);
    params.set(["music", "sports", "arts", "film"].includes(TM_CLASS[interest]) ? "classificationName" : "keyword", TM_CLASS[interest]);
    try {
      const data = await getJson(`https://app.ticketmaster.com/discovery/v2/events.json?${params}`);
      type E = { id: string; name: string; url: string; dates?: { start?: { localDate?: string; localTime?: string } }; images?: { url: string; width: number }[]; _embedded?: { venues?: { name?: string; city?: { name?: string } }[] }; classifications?: { genre?: { name?: string } }[] };
      for (const e of (data._embedded?.events ?? []) as E[]) {
        const v = e._embedded?.venues?.[0];
        out.push({
          id: `event:${e.id}`, kind: "event", title: e.name,
          subtitle: [e.dates?.start?.localDate, e.dates?.start?.localTime?.slice(0, 5), v?.name, v?.city?.name].filter(Boolean).join(" · "),
          description: e.classifications?.[0]?.genre?.name && e.classifications[0].genre.name !== "Undefined" ? `${e.classifications[0].genre.name} event` : `${interest} event`,
          interest, date: e.dates?.start?.localDate ?? null,
          image: e.images?.sort((a, b) => a.width - b.width).find((i) => i.width >= 300)?.url ?? null, url: e.url,
        });
      }
    } catch (err) { console.error("[ticketmaster]", (err as Error).message); }
  }
  return out;
}

/** Real-world activity types per interest, from low to higher social intensity. Search links point to real listings. */
const IDEAS: Record<string, { title: string; q: string; intensity: 1 | 2 | 3 }[]> = {
  Movies: [{ title: "A film at the cinema", q: "cinema showtimes", intensity: 1 }, { title: "A ciné-club screening with a discussion", q: "ciné club", intensity: 3 }],
  Music: [{ title: "A small live concert", q: "live music concert this week", intensity: 2 }, { title: "An open mic night", q: "open mic", intensity: 3 }],
  Sports: [{ title: "Watch a local match", q: "local match tickets", intensity: 1 }, { title: "A beginner-friendly running club", q: "running club beginners", intensity: 3 }],
  Gaming: [{ title: "A board game café", q: "board game cafe", intensity: 2 }, { title: "A gaming tournament or LAN", q: "gaming tournament", intensity: 3 }],
  Books: [{ title: "A library visit or book signing", q: "book signing library event", intensity: 1 }, { title: "A book club", q: "book club", intensity: 3 }],
  Art: [{ title: "A museum or gallery exhibition", q: "art exhibition", intensity: 1 }, { title: "A drawing or painting workshop", q: "art workshop beginners", intensity: 2 }],
  Technology: [{ title: "A tech talk or meetup", q: "tech meetup", intensity: 2 }, { title: "A hackathon", q: "hackathon", intensity: 3 }],
  Science: [{ title: "A science museum or planetarium", q: "science museum planetarium", intensity: 1 }, { title: "A public science talk", q: "science conference public talk", intensity: 2 }],
  Cooking: [{ title: "A food market", q: "food market", intensity: 1 }, { title: "A cooking class", q: "cooking class", intensity: 2 }],
  Languages: [{ title: "A language exchange café", q: "language exchange", intensity: 3 }],
  Nature: [{ title: "A park or botanical garden walk", q: "botanical garden park", intensity: 1 }, { title: "A group hike", q: "group hike", intensity: 3 }],
  Photography: [{ title: "A photography exhibition", q: "photography exhibition", intensity: 1 }, { title: "A photo walk", q: "photo walk group", intensity: 3 }],
  Fitness: [{ title: "A beginner yoga class", q: "beginner yoga class", intensity: 2 }, { title: "A climbing gym intro session", q: "climbing gym", intensity: 2 }],
  Anime: [{ title: "A manga shop or anime screening", q: "anime screening manga", intensity: 1 }, { title: "An anime or comic convention", q: "anime convention", intensity: 3 }],
  Volunteering: [{ title: "A one-day volunteering mission", q: "volunteering one day", intensity: 2 }, { title: "Join a local association", q: "association volunteers", intensity: 3 }],
  Travel: [{ title: "A guided walking tour of your city", q: "guided walking tour", intensity: 2 }],
};

function ideas(city: string, interests: string[], level: Level): Omit<Suggestion, "why" | "step">[] {
  const where = city ? ` ${city}` : " near me";
  const list = (interests.length ? interests : ["Movies", "Nature", "Art"]).flatMap((i) => (IDEAS[i] ?? []).map((x) => ({ ...x, interest: i })));
  return list
    .sort((a, b) => Math.abs(a.intensity - level) - Math.abs(b.intensity - level))
    .slice(0, 6)
    .map((x) => ({
      id: `idea:${x.interest}:${x.q}`, kind: "idea" as const, title: x.title, subtitle: `${x.interest} · idea`,
      description: x.intensity === 1 ? "Low-pressure: you can enjoy it alone, among people." : x.intensity === 2 ? "Some interaction, with a shared activity to talk about." : "Social: meeting people around a shared interest.",
      interest: x.interest, date: null, image: null,
      url: `https://www.google.com/search?q=${encodeURIComponent(x.q + where)}`,
    }));
}

/* ---------------- personalisation ---------------- */

const STEP: Record<Level, (t: string) => string> = {
  1: (t) => `Go on your own: it's okay to just enjoy "${t}" among people, no need to talk to anyone. Afterwards, check in and tell Sage how it went.`,
  2: (t) => `Invite one of your matches to "${t}": a shared activity gives you something easy to talk about.`,
  3: (t) => `Propose "${t}" to the community as a small group event: you set the date, others join.`,
};

const cache = new Map<string, Suggestion[]>();

export async function suggestionsFor(u: User): Promise<{ suggestions: Suggestion[]; sources: { movies: boolean; events: boolean }; city: string | null }> {
  const city = (u.city || env.defaultCity || "").trim();
  const country = (u.country || env.defaultCountry || "").trim().toUpperCase();
  const key = `${u.id}:${today()}:${u.level}:${u.interests.join(",")}:${city}:${country}`;
  const sources = { movies: isRealKey(env.tmdbKey), events: isRealKey(env.ticketmasterKey) && !!(city || country) };
  if (cache.has(key)) return { suggestions: cache.get(key)!, sources, city: city || null };

  const likesMovies = u.interests.includes("Movies");
  const [movies, events] = await Promise.all([
    moviesNowPlaying(country, u.interests).catch((e) => { console.error("[tmdb]", e.message); return []; }),
    liveEvents(city, country, u.interests).catch(() => []),
  ]);
  const pool = [...(likesMovies ? movies.slice(0, 4) : movies.slice(0, 2)), ...events.slice(0, 6), ...ideas(city, u.interests, u.level)];

  // AI: rank and explain, using only the given items
  const fallback = pool.slice(0, 8).map((p) => ({
    id: p.id,
    why: p.interest && u.interests.includes(p.interest) ? `You like ${p.interest.toLowerCase()}.` : p.kind === "movie" ? "Now in cinemas: an easy topic to talk about with anyone." : "A relaxed way to be around people.",
  }));
  const ranked = parseJson<{ items?: { id: string; why: string }[] }>(await complete([
    { role: "system", content: "You recommend real-world outings for someone gradually rebuilding social confidence. Use ONLY the given items (by id). Reply with JSON only." },
    { role: "user", content: `Person: interests ${JSON.stringify(u.interests)}, level ${u.level} (1 = prefers low-pressure, 3 = ready for groups).\nItems: ${JSON.stringify(pool.map(({ id, kind, title, subtitle, interest }) => ({ id, kind, title, subtitle, interest })))}\nPick the 6 best (match interests, mix types, suit their level). Return {"items":[{"id": "...", "why": "one short, warm sentence to the person (\"you\"), under 15 words, linking it to their interests; never mention levels or anxiety"}]}` },
  ], { json: true, temperature: 0.4, maxTokens: 500, mock: () => JSON.stringify({ items: fallback }) }), { items: fallback });

  const byId = new Map(pool.map((p) => [p.id, p]));
  const chosen = (ranked.items ?? []).filter((r) => byId.has(r.id));
  const final = (chosen.length >= 3 ? chosen : fallback).slice(0, 6).map((r) => {
    const p = byId.get(r.id)!;
    return { ...p, why: r.why, step: STEP[u.level](p.title) };
  });
  if (cache.size > 300) cache.clear();
  cache.set(key, final);
  return { suggestions: final, sources, city: city || null };
}
