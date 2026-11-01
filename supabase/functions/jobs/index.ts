// Background job, called by pg_cron every 15 minutes (see run.ts). It only
// does work that is already due, so an extra call is harmless.
import { runJobs } from "./run.ts";

Deno.serve(async () => {
  const done = await runJobs();
  if (!done) return new Response("error", { status: 500 });
  return new Response(JSON.stringify(done), { headers: { "content-type": "application/json" } });
});
