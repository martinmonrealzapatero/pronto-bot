// Database connection for every function.
// SUPABASE_DB_URL is provided by Supabase to Edge Functions automatically;
// it is never written in code. The Data API stays off: we talk to Postgres directly.
import postgres from "npm:postgres@3.4.5";

export const sql = postgres(Deno.env.get("SUPABASE_DB_URL") ?? "", {
  prepare: false, // works with Supabase's connection pooler
  max: 1,
});
