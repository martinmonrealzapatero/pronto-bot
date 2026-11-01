// Database connection for every function.
// SUPABASE_DB_URL is provided by Supabase to Edge Functions automatically;
// it is never written in code. The Data API stays off: we talk to Postgres directly.
import postgres from "npm:postgres@3.4.5";

export const sql = postgres(Deno.env.get("SUPABASE_DB_URL") ?? "", {
  prepare: false, // works with Supabase's connection pooler
  max: 1,
  // Each running copy of a function keeps its own connection. Closing it
  // after a few idle seconds stops copies that are only waiting from using
  // up the database's 60 connection slots (seen in tests, 2 November).
  idle_timeout: 5,
});
