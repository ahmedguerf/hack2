import { usePostgres, useSupabase } from "../env";
import { jsonRepo } from "./json";
import { postgresRepo } from "./postgres";
import { supabaseRepo } from "./supabase";
import type { Repo } from "../types";

/** DATABASE_URL -> Postgres (Supabase database); SUPABASE_URL + secret key -> supabase-js; otherwise data/db.json. */
export const dbKind = (): "postgres" | "supabase" | "json" => (usePostgres() ? "postgres" : useSupabase() ? "supabase" : "json");
export const db: Repo = { postgres: postgresRepo, supabase: supabaseRepo, json: jsonRepo }[dbKind()];
