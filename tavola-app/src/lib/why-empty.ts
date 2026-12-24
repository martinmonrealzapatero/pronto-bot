// Why an ask on Home brought no new dishes, in Pronto's own words (the reason used to land unseen
// in the chat). No imports, so the server tests can check it too.
type Msg = { text: string };
type Found = { id: string; options: unknown[] } | null;

export function whyEmpty(before: Found, after: Found, feed: Msg[] | undefined): string | null {
  // New dishes: another suggestion, or two more next to the notification's dish.
  if (after && (after.id !== before?.id || after.options.length !== before?.options.length)) return null;
  const last = feed?.length ? feed[feed.length - 1].text : "";
  const plain = last.replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").trim();
  return plain || "No new ideas this time.";
}
