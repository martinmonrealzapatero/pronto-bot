// The background job's work, every 15 minutes (index.ts, called by pg_cron),
// or for one test participant (the simulator). It only does work that is
// already due, so an extra call is harmless.
// - One nudge 24 hours after the form link if no form arrived (never in quiet hours).
// - Codes unused after 7 days: the participant row is deleted.
// - Receipt photo references are deleted after 48 hours; a failed reading is retried once.
// - Technical rows are purged.
import { sendFrom, USUAL, weekday } from "../_shared/mealtimes.ts";
import { stored } from "../_shared/stored.ts";
import { toldAbout } from "../_shared/cook-ask.ts";
import { appCleanup, processAuthDeletions } from "../_shared/app-channel.ts";
import { sql } from "../_shared/db.ts";
import { sendMessage } from "../_shared/telegram.ts";
import { logError } from "../_shared/log.ts";
import { logEvent } from "../_shared/events.ts";
import { formLink } from "../_shared/participants.ts";
import { T } from "../_shared/texts.ts";
import { giveUpReceipt, keepOneCopy, processReceipt } from "../_shared/receipt-flow.ts";
import { inQuietHours, localMinutes } from "../_shared/time.ts";
import { confirmCooked, sendIdeas } from "../_shared/meals.ts";
import { checkSpending, isPaused } from "../_shared/owner.ts";
import { lunchCheck } from "../_shared/lunch-check.ts";
import { dailyDecay } from "../_shared/stock.ts";
import { expiryAlert } from "../_shared/expiry.ts";
import { emptyListNudge, hasFoodToCook, quietState, sendSilenceCheck } from "../_shared/quiet.ts";
import { weeklySummary } from "../_shared/weekly.ts";
import { withoutPush, withPush } from "../_shared/app-channel.ts";
import { ASKS } from "../_shared/push-text.ts";
import { fixedPush } from "../_shared/push-text.ts";
import { feedbackDigest, fixRunSummary } from "../_shared/report.ts";
import { announceEmail, emailOn, emailRecipients, weeklyEmail } from "../_shared/weekly-email.ts";
import { cleanSentCopies } from "../_shared/mail-cleanup.ts";
import { streakWarning } from "../_shared/streak-warning.ts";
import { prepareNight } from "../_shared/night.ts";

const OWNER_ID = Deno.env.get("OWNER_TELEGRAM_ID") ?? "";


// Runs one person's task. A failure (for example someone who blocked the
// bot) is logged and skipped, so it never stops the job for everyone else.
async function each<R>(where: string, task: () => Promise<R>): Promise<R | null> {
  try {
    return await task();
  } catch (e) {
    logError(`jobs: ${where}`, e);
    return null;
  }
}

// only: run for one participant (the test simulator); no global clean-up then.
export async function runJobs(only: string | null = null) {
  const done = {
    nudged: 0, expired: 0, fileRefsCleared: 0, retried: 0, ideasSent: 0, assumedCooked: 0,
    silenceChecks: 0, streakWarnings: 0, weekliesSent: 0, emptyListNudges: 0, feedbackReplies: 0, emailsSent: 0, mailCopiesDeleted: 0,
    kitchenSnapshots: 0, nightLists: 0,
  };
  try {
    // While Pronto is paused, nothing goes out to participants; deletions
    // and clean-up still run.
    const paused = await isPaused();
    if (!only) await checkSpending();

    const due = await sql`
      select p.id, p.code, p.telegram_chat_id, coalesce(p.time_zone, 'Europe/Rome') as tz
      from participants p
      where p.status = 'code_issued' and p.telegram_chat_id < 7000000000000 -- app sign-ups have no Tally link to remind about
        and p.created_at < now() - interval '24 hours'
        and p.code_expires_at > now()
        and not exists (select 1 from events e where e.participant_id = p.id and e.event = 'nudge_sent')
        and (${only}::uuid is null or p.id = ${only})`;
    for (const p of paused ? [] : due) {
      if (inQuietHours(p.tz)) continue;
      // Tried once: if it fails (for example they blocked the bot), it isn't retried.
      await logEvent(p.id, "nudge_sent");
      if (await each("nudge", () => sendMessage(p.telegram_chat_id, T.nudge, [[{ text: T.openForm, url: formLink(p.code) }]]))) {
        done.nudged++;
      }
    }

    const expired = await sql`
      select id from participants where status = 'code_issued' and code_expires_at < now()
        and (${only}::uuid is null or id = ${only})`;
    for (const p of expired) {
      await logEvent(p.id, "code_expired");
      await sql`delete from participants where id = ${p.id}`;
      done.expired++;
    }

    // Receipt photo references: deleted 48 hours after the receipt arrived
    // (or earlier, when the person tapped "Looks right"). No image is ever stored.
    const cleared = await sql`
      update receipts set telegram_file_id = null
      where telegram_file_id is not null and file_ref_delete_at < now()
      returning id`;
    done.fileRefsCleared = cleared.length;

    // A label-photo request with no answer after 48 hours is marked ignored
    // and not asked again.
    await sql`
      update questions set ignored = true
      where kind = 'label_photo' and answered_at is null and not ignored
        and asked_at < now() - interval '48 hours'`;

    // A half photo with no second half after 15 minutes is read on its own.
    const lone: any[] = await sql`
      select cs.related_receipt_id as receipt_id, p.id, p.code, p.telegram_chat_id
      from conversation_state cs join participants p on p.id = cs.participant_id
      where cs.waiting_for in ('half', 'half_or_whole')
        and cs.expires_at < now() + interval '1 hour 45 minutes'
        and (${only}::uuid is null or p.id = ${only})`;
    for (const l of paused ? [] : lone) {
      await sql`delete from conversation_state where participant_id = ${l.id}`;
      if (await each("lone half", () => withPush(ASKS, () => processReceipt(l, l.receipt_id, { secondTry: true, loneHalf: true })))) done.retried++;
    }

    // The one retry below ended without a word (the server stopped it half-way): say it didn't work.
    const lost: any[] = await sql`
      select r.id as receipt_id, p.id, p.telegram_chat_id
      from receipts r join participants p on p.id = r.participant_id
      where r.status = 'received' and r.telegram_file_id is not null
        and not exists (select 1 from conversation_state cs where cs.related_receipt_id = r.id)
        and exists (
          select 1 from events e
          where e.participant_id = p.id and e.event = 'receipt_retry' and e.props->>'receipt' = r.id::text
            and e.at < now() - interval '10 minutes')
        and (${only}::uuid is null or p.id = ${only})`;
    for (const l of paused ? [] : lost) await each("receipt given up", () => withPush(ASKS, () => giveUpReceipt(l, l.receipt_id, "last_try")));

    // A receipt that couldn't be read because the AI service was down is
    // tried once more, between 10 minutes and 48 hours after it arrived.
    const stuck: any[] = await sql`
      select r.id as receipt_id, p.id, p.code, p.telegram_chat_id
      from receipts r join participants p on p.id = r.participant_id
      where r.status = 'received' and r.telegram_file_id is not null
        and r.received_at < now() - interval '10 minutes'
        and not exists (select 1 from conversation_state cs where cs.related_receipt_id = r.id)
        and not exists (
          select 1 from events e
          where e.participant_id = p.id and e.event = 'receipt_retry' and e.props->>'receipt' = r.id::text)
        and (${only}::uuid is null or p.id = ${only})`;
    for (const s of paused ? [] : stuck) {
      await logEvent(s.id, "receipt_retry", { receipt: s.receipt_id });
      if (await each("receipt retry", () => withPush(ASKS, () => processReceipt(s, s.receipt_id, { lastTry: true })))) done.retried++;
    }

    // A planned meal with no [Cooked] or [Back] after 12 hours counts as cooked, once the day it was
    // for is over: a dish picked tonight for tomorrow isn't eaten by the morning (27 Dec).
    const planned = await sql`
      select id, participant_id, slot, options, tapped_option, tapped_at,
        coalesce((select time_zone from participants p where p.id = participant_id), 'Europe/Rome') as tz,
        coalesce(meal_on, (tapped_at at time zone coalesce((select time_zone from participants p where p.id = participant_id), 'Europe/Rome'))::date)::text as day
      from suggestions
      where outcome = 'planned' and tapped_at < now() - interval '12 hours'
        and (meal_on is null or meal_on < (select (now() at time zone coalesce(p.time_zone, 'Europe/Rome'))::date from participants p where p.id = participant_id))
        and (${only}::uuid is null or participant_id = ${only})`;
    for (const m of planned) {
      // They already said in the chat what they made that day: no guess on top of it.
      if (await toldAbout(m.participant_id, m.tz, m as any).catch(() => false)) {
        await sql`update suggestions set outcome = 'other' where id = ${m.id} and outcome = 'planned'`;
        continue;
      }
      if (await each("assume cooked", () => confirmCooked(m.participant_id, m.id, true))) done.assumedCooked++;
    }

    // Example foods nobody cleared go after two days (example-kitchen.ts).
    await each("old examples", () => sql`delete from receipts where model_used = 'example' and received_at < now() - interval '2 days' and (${only}::uuid is null or participant_id = ${only})`);

    // A "Same receipt?" question unanswered for a day: keep the best copy.
    const unanswered = await sql`
      select id from receipts where status = 'needs_review' and received_at < now() - interval '24 hours'
        and (${only}::uuid is null or participant_id = ${only})`;
    for (const u of unanswered) await each("keep one copy", () => keepOneCopy(u.id));

    // Daily meal ideas, in each person's time zone, once per meal per day, never in quiet hours. Since
    // 1 Jan 2027 only on the days they have that meal at home, in time to cook it for when they eat
    // (mealtimes.ts). Without a time: dinner from 18:30 (Martin, 2 November) and lunch from 11:30.
    const people: any[] = await sql`
      select * from participants
      where status = 'approved' and meal_slots is not null and time_zone is not null
        and (${only}::uuid is null or id = ${only})`;
    for (const p of paused ? [] : people) {
      const now = localMinutes(p.time_zone);
      // "I'm away until Wednesday": no ideas, lunch question or warnings; the
      // breakfast rate still runs.
      const localToday = new Intl.DateTimeFormat("en-CA", { timeZone: p.time_zone }).format(new Date());
      const away = p.away_until && new Date(p.away_until).toISOString().slice(0, 10) >= localToday
        && (!p.away_from || new Date(p.away_from).toISOString().slice(0, 10) <= localToday);
      if (away) {
        await each("daily decay", () => dailyDecay(p.id, p.time_zone));
        continue;
      }
      const slots: ("lunch" | "dinner")[] = [];
      for (const meal of ["dinner", "lunch"] as const) {
        const from = sendFrom(meal, weekday(localToday), p.meal_slots, stored(p.assessment), p.weekday_cook_minutes);
        if (from !== null && now >= from && now < from + 60) slots.push(meal);
      }
      // What goes out in the evening whether or not they have dinner at home today.
      const evening = now >= USUAL.dinner && now < USUAL.dinner + 60;

      // Someone who hasn't tapped or written for days (quiet.ts): asked once,
      // at the evening send time, then left in peace until they come back.
      // No ideas, warnings or questions, and no AI calls, in the meantime.
      const quiet = (await each("quiet state", () => quietState(p))) ?? "active";
      if (quiet !== "active") {
        if (quiet === "ask" && evening && !inQuietHours(p.time_zone)) {
          if (await each("silence check", () => sendSilenceCheck(p).then(() => true))) done.silenceChecks++;
        }
        await each("daily decay", () => dailyDecay(p.id, p.time_zone));
        continue;
      }
      // Sunday evening: the week's summary.
      if (evening && !inQuietHours(p.time_zone)) {
        if (await each("weekly summary", () => weeklySummary(p))) done.weekliesSent++;
      }
      // Nothing on the list to cook from: say so once instead of going silent,
      // and skip the ideas (and their AI call) for today.
      if ((slots.length || evening) && !(await each("food check", () => hasFoodToCook(p.id, p.time_zone)).then((x) => x ?? true))) {
        if (evening && !inQuietHours(p.time_zone)) {
          if (await each("empty list", () => emptyListNudge(p))) done.emptyListNudges++;
        }
        slots.length = 0;
      }
      for (const slot of slots) {
        if (inQuietHours(p.time_zone)) continue;
        // Once per meal per day; if it fails, at most one more try.
        const [today] = await sql`
          select
            exists(select 1 from suggestions
                   where participant_id = ${p.id} and slot = ${slot}
                     and (sent_at at time zone ${p.time_zone})::date = (now() at time zone ${p.time_zone})::date)
              or exists(select 1 from events where participant_id = ${p.id} and event = 'ideas_nudge' and props->>'slot' = ${slot}
                and (at at time zone ${p.time_zone})::date = (now() at time zone ${p.time_zone})::date) as sent,
            (select count(*)::int from events
             where participant_id = ${p.id} and event = 'daily_attempt' and props->>'slot' = ${slot}
               and (at at time zone ${p.time_zone})::date = (now() at time zone ${p.time_zone})::date) as attempts`;
        if (today.sent || today.attempts >= 2) continue;
        await logEvent(p.id, "daily_attempt", { slot });
        if (await each("daily ideas", () => sendIdeas(p, slot, { scheduled: true }))) done.ideasSent++;
      }
      // 10:30: "Use today: …", only on days something goes off that day.
      if (!paused) await each("expiry alert", () => expiryAlert(p));
      // 20:00-21:00: the streak is at risk tonight (streak-warning.ts).
      if (!inQuietHours(p.time_zone) && await each("streak warning", () => streakWarning(p))) done.streakWarnings++;
      // Breakfast staples go down a little each day (stock.ts).
      await each("daily decay", () => dailyDecay(p.id, p.time_zone));
      // 15:00, dinner-only people: "Did you have lunch at home today?"
      // In the app this waits in the feed without a notification of its own.
      await each("lunch check", () => withoutPush(() => withPush(ASKS, () => lunchCheck(p))));
    }

    // From 22:30: tomorrow's dishes for everyone, from the cookbook (night.ts). Nothing is sent.
    done.nightLists = paused ? 0 : (await each("night lists", () => prepareNight(only))) ?? 0;

    // Weekly email (weekly-email.ts): Sunday 18:00-21:00 in each person's time
    // zone, once. Separate from the loop above so it also reaches people who
    // have gone quiet in the app (that's its point).
    // Martin's test of the evening ideas (settings.ideas_test): dinner ideas
    // now, with the notification, whatever the time; then cleared.
    if (!only) {
      const [t] = await sql`
        with old as (select ideas_test as pid from settings where ideas_test is not null for update)
        update settings set ideas_test = null from old returning old.pid`;
      if (t?.pid) {
        const [p]: any[] = await sql`select * from participants where id = ${t.pid} and status = 'approved'`;
        if (p && await each("ideas test", () => sendIdeas(p, "dinner"))) done.ideasSent++;
      }
    }
    if (!only) {
      const [t] = await sql`
        with old as (select weekly_email_test as pid from settings where weekly_email_test is not null for update)
        update settings set weekly_email_test = null from old returning old.pid`;
      if (t?.pid) {
        const [p]: any[] = await sql`select id, time_zone, status, auth_user_id from participants where id = ${t.pid}`;
        if (p && await each("weekly email test", () => weeklyEmail(p, new Date(), true))) done.emailsSent++;
      }
    }
    if (!paused && await emailOn()) {
      // First, once: the message in the app telling people about it (not in quiet hours).
      const toTell: any[] = await sql`
        select id, telegram_chat_id, weekly_email_stop_at, coalesce(time_zone, 'Europe/Rome') as tz from participants
        where status = 'approved' and auth_user_id is not null and weekly_email_stop_at is null
          and (${only}::uuid is null or id = ${only})
          and not exists (select 1 from events e where e.participant_id = participants.id and e.event = 'email_announced')`;
      for (const p of toTell) {
        if (!inQuietHours(p.tz)) await each("email news", () => announceEmail(p));
      }
      const opted: any[] = await emailRecipients(only);
      for (const p of opted) {
        if (await each("weekly email", () => weeklyEmail(p))) done.emailsSent++;
      }
    }

    // Follow-up on reports and ideas (Martin, 18 November): in the morning,
    // 10:00-12:00 in the person's time zone (10:00 is the end of quiet hours;
    // Martin, 17 Dec), once each. A notification only when something was
    // actually fixed or built; "couldn't reproduce" waits quietly in the app.
    const answered: any[] = await sql`
      select f.id, f.kind, f.status, f.what, f.fix_note, p.id as pid, p.telegram_chat_id,
             coalesce(p.time_zone, 'Europe/Rome') as tz
      from feedback f join participants p on p.id = f.participant_id
      where f.notified_at is null and f.handled_at is not null
        and f.status in ('fixed', 'built', 'not_reproduced') and p.status = 'approved'
        and (${only}::uuid is null or p.id = ${only})`;
    // One message per person, however many reports were answered (Martin, 15 Dec).
    const byPerson = new Map<string, any[]>();
    for (const f of paused ? [] : answered) {
      const m = localMinutes(f.tz);
      if (m < 10 * 60 || m >= 12 * 60) continue;
      byPerson.set(f.pid, [...(byPerson.get(f.pid) ?? []), f]);
    }
    for (const [pid, fs] of byPerson) {
      const text = feedbackDigest(fs);
      await sql`update feedback set notified_at = now() where id = any(${fs.map((f) => f.id)}::uuid[])`;
      const fixed = fs.filter((f) => f.status === "fixed" || f.status === "built");
      const send = () => sendMessage(fs[0].telegram_chat_id, text!);
      if (text && await each("feedback reply", () => fixed.length ? withPush(fixedPush(fixed), send) : withoutPush(send))) {
        await logEvent(pid, "feedback_reply_sent", { count: fs.length, statuses: fs.map((f) => f.status) } as any /* status words only */);
        done.feedbackReplies += fs.length;
      }
    }

    // Martin's morning summary of the 3am fix run (8:00-11:00 Rome), once.
    if (!only && OWNER_ID) {
      const m = localMinutes("Europe/Rome");
      if (m >= 8 * 60 && m < 11 * 60) {
        const night: any[] = await sql`
          select f.id, f.status, f.what, f.fix_note, p.code from feedback f join participants p on p.id = f.participant_id
          where f.handled_at is not null and f.owner_told_at is null order by f.handled_at`;
        if (night.length) {
          await sql`update feedback set owner_told_at = now() where id = any(${night.map((f) => f.id)})`;
          await each("fix run summary", () => sendMessage(Number(OWNER_ID), fixRunSummary(night)));
        }
      }
    }

    if (!only) {
      // 4:00 Rome, once a day (the job runs every 15 minutes): the pilot
      // Gmail's own copies of sign-in codes and weekly emails, older than a
      // day, are deleted for good (mail-cleanup.ts).
      const rome = localMinutes("Europe/Rome");
      if (rome >= 4 * 60 && rome < 4 * 60 + 15) {
        const r = await cleanSentCopies();
        if (r.ok) done.mailCopiesDeleted = r.deleted ?? 0;
        else logError("jobs: mail clean-up", new Error(r.error));
      }
      // Pilot measurement (18 Dec, the measurement plan): once a day, just after
      // midnight in Milan, counts of each consenting person's kitchen. Counts only.
      if (rome < 15) {
        const snaps: any[] = await sql`
          select p.id,
            count(i.id) filter (where i.status <> 'gone') as active,
            count(i.id) filter (where i.status <> 'gone' and i.shelf_life_source = 'pack_date') as confirmed,
            count(i.id) filter (where i.status <> 'gone' and coalesce(i.shelf_life_source, '') <> 'pack_date') as estimated,
            count(i.id) filter (where i.status <> 'gone' and (i.checked_at is null or i.checked_at < now() - interval '7 days')) as stale_unchecked,
            extract(day from now() - max(i.checked_at))::int as days_since_check
          from participants p left join items i on i.participant_id = p.id
          where p.analytics_consent is true and p.status = 'approved'
            and not exists (select 1 from events e where e.participant_id = p.id and e.event = 'kitchen_snapshot_taken' and e.at > now() - interval '20 hours')
          group by p.id`;
        for (const r of snaps) {
          await sql`insert into events (participant_id, event, props) values (${r.id}, 'kitchen_snapshot_taken', ${sql.json({
            v1: true, active: Number(r.active), confirmed: Number(r.confirmed), estimated: Number(r.estimated),
            stale_unchecked: Number(r.stale_unchecked), days_since_check: r.days_since_check ?? null })})`;
        }
        done.kitchenSnapshots = snaps.length;
      }
      // Reports and ideas: deleted after 30 days.
      await sql`delete from feedback where created_at < now() - interval '30 days'`;
      await sql`delete from processed_updates where received_at < now() - interval '7 days'`;
      await sql`delete from conversation_state where expires_at < now()`;
      // Pronto's own replies are kept 24 hours, for problem reports only.
      await sql`delete from pronto_replies where sent_at < now() - interval '24 hours'`;
      // App: feed after 7 days, uploads after 48 hours; sign-in accounts of people who left.
      await appCleanup();
      await processAuthDeletions();
    }
  } catch (e) {
    logError("jobs", e);
    return null;
  }
  return done;
}
