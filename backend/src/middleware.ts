import { NextResponse, type NextRequest } from "next/server";

/** CORS for the React frontend when it calls the API directly (not through the Vite proxy). */
export function middleware(req: NextRequest) {
  const origin = process.env.FRONTEND_ORIGIN ?? "http://localhost:5173";
  const headers = {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET,POST,PATCH,DELETE,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
  };
  if (req.method === "OPTIONS") return new NextResponse(null, { status: 204, headers });
  const res = NextResponse.next();
  for (const [k, v] of Object.entries(headers)) res.headers.set(k, v);
  return res;
}
export const config = { matcher: "/api/:path*" };
