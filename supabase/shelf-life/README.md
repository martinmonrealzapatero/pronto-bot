# Shelf-life research (Italy only)

Round 1, received 21 Dec 2026: ChatGPT Pro deep research (brief: project doc pronto/expiry-research-brief.md), checked by Claude (review: project doc pronto/expiry-research-review.md). 663 rows, 137 foods, 269 sources, 197 category fallbacks. Run `python3 -I validate_handoff.py` here to re-check it.

**This table is for Italy only.** Product names, receipt words, time left at purchase in Italian shops and most of the guidance are Italian (80% of rows cite an Italian source; raw meat and fish follow Italy's CREA guidance). Before Tavola works in another country, this research has to be redone for that country: its products and receipt words, its date-label rules, its national guidance, its shops, and its room temperatures.

How the app uses it: `tools/shelf/build.py` turns shelf_life.csv into `supabase/functions/_shared/shelf-table.ts`; the rules are in `shelf-match.ts` (Martin's decisions of 21 Dec). Check the rules with `node --experimental-strip-types tools/shelf/check.ts`.
