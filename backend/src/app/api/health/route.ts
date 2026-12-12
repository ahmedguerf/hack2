import { json } from "@/lib/http";
import { dbKind } from "@/lib/db";
export const GET = async () => json({ ok: true, db: dbKind() });
