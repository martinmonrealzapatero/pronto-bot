// Background job, called by pg_cron every 15 minutes (see run.ts). It only
// does work that is already due, so an extra call is harmless.
import { runJobs } from "./run.ts";
import { checkMail } from "../_shared/mail.ts";

Deno.serve(async (req) => {
  // {"check":"mail"}: signs in to the pilot's Gmail and out again, sending
  // nothing, to check the app password (Martin, 18 November). Only ok/not ok.
  const body = await req.json().catch(() => ({}));
  if (body?.check === "mail") return new Response(JSON.stringify(await checkMail()), { headers: { "content-type": "application/json" } });
  const done = await runJobs();
  if (!done) return new Response("error", { status: 500 });
  return new Response(JSON.stringify(done), { headers: { "content-type": "application/json" } });
});
