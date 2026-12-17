// Database connection for every function.
// SUPABASE_DB_URL is provided by Supabase to Edge Functions automatically;
// it is never written in code. The Data API stays off: we talk to Postgres directly.
import postgres from "npm:postgres@3.4.5";

export const sql = postgres(Deno.env.get("SUPABASE_DB_URL") ?? "", {
  prepare: false, // works with Supabase's connection pooler
  // Up to 3 at once, so a screen's lookups run side by side (17 Dec: Home took
  // about 8 seconds with one). About 15 people, a few copies each: far below the 60 slots.
  max: 3,
  // Each running copy of a function keeps its own connection. Closing it
  // after a few idle seconds stops copies that are only waiting from using
  // up the database's 60 connection slots (seen in tests, 2 November).
  idle_timeout: 5,
});

// A second, separate connection only for per-person locks (handler.ts), so
// waiting for a lock never blocks the queries of the message being handled.
export const lockSql = postgres(Deno.env.get("SUPABASE_DB_URL") ?? "", { prepare: false, max: 1, idle_timeout: 5 });
