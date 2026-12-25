// When someone adds a food to avoid, ideas and recipes with it leave their chat: they are kept
// 7 days and could still be cooked from. Only Pronto's ideas and recipes, never their own words
// or a receipt.
import { sql } from "./db.ts";
import { feed, quiet, sendBack } from "./app-channel.ts";
import { blocklist, isBlocked } from "./safety.ts";
import { T } from "./texts.ts";

export async function hideAvoidedIdeas(pid: string) {
  const avoid = await blocklist(pid);
  if (!avoid.length) return;
  const rows = await sql`select id from app_messages where participant_id = ${pid} and not quiet`;
  const all = rows.length ? await feed(pid, rows.map((r) => Number(r.id))) : [];
  // The fixed last line ("use-by dates") is not a food.
  const ids = all.filter((m) => m.text.includes(T.ideasDisclaimer) && isBlocked(m.text.replace(T.ideasDisclaimer, "").replace(/<[^>]+>/g, " "), avoid)).map((m) => m.id);
  await quiet(pid, ids);
  sendBack(ids); // an open chat drops them at once
}
