import { NextResponse } from "next/server";

import { HttpError } from "./core";
export { HttpError, uid, now, today } from "./core";

export const json = (data: unknown, status = 200) => NextResponse.json(data, { status });

/** Wraps a route handler: turns thrown HttpErrors (and unexpected errors) into JSON responses. */
export function route<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await fn(...args);
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message }, e.status);
      console.error(e);
      return json({ error: "Internal server error" }, 500);
    }
  };
}

export async function body<T = Record<string, unknown>>(req: Request): Promise<T> {
  try { return (await req.json()) as T; } catch { throw new HttpError(400, "Invalid JSON body"); }
}

