// Records which dish photo is missing, so one can be found or made (Martin, 26 Dec 2026).
// Only what the picture must show, never the dish's name or whose dish it was; one count a day.
import { dishPhotos, exact, photoNeed, type PhotoIdea, type PhotoNeed, type PhotoRecipe } from "./dish-photo.ts";

// Dishes with no fitting photo in the whole gallery (not just none left after the others took theirs),
// or with one that leaves out a food the name promises.
export function gapsOf(ideas: PhotoIdea[], photos: (string | null)[], book: PhotoRecipe[]): PhotoNeed[] {
  if (!book.length) return [];
  const out = new Map<string, PhotoNeed>();
  ideas.forEach((idea, i) => {
    if (photos[i] && exact(idea, photos[i]!)) return;
    const got = dishPhotos([idea], book, undefined, true)[0]; // not the closest one (near): that is only shown until the right one exists
    if (got && exact(idea, got)) return; // an honest but plainer photo is shown, and a better one still asked for
    const need = photoNeed(idea);
    if (need) out.set(need.key, need);
  });
  return [...out.values()];
}

// deno-lint-ignore no-explicit-any
export async function recordGaps(sql: any, gaps: PhotoNeed[]): Promise<void> {
  for (const g of gaps) {
    await sql`insert into photo_gaps (key, form, shape, sauce, see) values (${g.key}, ${g.form}, ${g.shape}, ${g.sauce}, ${g.see})
      on conflict (key) do update set days = photo_gaps.days + 1, last_seen = current_date where photo_gaps.last_seen < current_date`;
  }
}
