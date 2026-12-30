// Background job, called by pg_cron every 15 minutes (see run.ts). It only
// does work that is already due, so an extra call is harmless.
import { runJobs } from "./run.ts";
import { prepareNight, scoreIdeas } from "../_shared/night.ts";
import { checkMail } from "../_shared/mail.ts";
import { cleanSentCopies } from "../_shared/mail-cleanup.ts";

Deno.serve(async (req) => {
  // {"check":"mail"}: signs in to the pilot's Gmail and out again, sending
  // nothing, to check the app password (Martin, 18 November). Only ok/not ok.
  const body = await req.json().catch(() => ({}));
  if (body?.check === "mail") return new Response(JSON.stringify(await checkMail()), { headers: { "content-type": "application/json" } });
  // {"check":"mail_cleanup"}: runs the daily clean-up of the pilot Gmail's own
  // old copies now (harmless to repeat). Only ok/not ok and how many.
  if (body?.check === "mail_cleanup") return new Response(JSON.stringify(await cleanSentCopies()), { headers: { "content-type": "application/json" } });
  // {"night":"prepare"} and {"night":"score"}: asked by the night run (tools/night/PLAYBOOK.md). Only work
  // that is due (lists after 22:30 and once a night, ideas not scored yet), no AI, and only counts come back.
  if (body?.night === "prepare") return new Response(JSON.stringify({ lists: await prepareNight() }), { headers: { "content-type": "application/json" } });
  if (body?.night === "score") return new Response(JSON.stringify(await scoreIdeas()), { headers: { "content-type": "application/json" } });
  const done = await runJobs();
  if (!done) return new Response("error", { status: 500 });
  return new Response(JSON.stringify(done), { headers: { "content-type": "application/json" } });
});
