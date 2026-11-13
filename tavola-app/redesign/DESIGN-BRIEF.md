# Tavola redesign: design brief

Written 13 November 2026 for the Claude Code session that will redesign the app.
Read this together with `PROMPT.md` (the task) and the project's `CLAUDE.md` (the rules).

## What Martin wants

"Clean and crisp, but technological." The reference is **https://www.fermata.ae/**,
especially its lower half: the bento grid of feature cards with floating data chips
("+50% Conversion Uplift" hovering over a cluster of logos), the glowing network
globe, and the "Fermata Ledger" sign-up block at the bottom. Open the site yourself
and study it before designing; scroll all the way down.

Take the *feel*, never the content: no Fermata text, logos, images, layout copied
one-to-one, and no third-party logos (Meta, TikTok, Google). Tavola must look like
its own product.

## What the reference does (measured on the live site, 13 Nov 2026)

- **Ground:** pure black `#000` page, with near-black raised cards (`#121212`, `#222222`).
- **Text:** white, with secondary text at about 70% and 50% white (`rgba(255,255,255,.7)` and `.5`),
  and a warm grey `#8E8C87` for small print.
- **Glass:** thin white borders and fills at 15% and 24% opacity; a frosted, see-through nav bar.
- **Type pairing:** a clean geometric sans (Montserrat) for body and UI, and an elegant
  high-contrast serif (Cormorant Upright) for section titles and big numbers ("$ 3M+", "50+").
- **Glow:** a deep plum-to-crimson radial glow behind the sign-up block and a red neon ring;
  red light-trails across a night-time globe.
- **Small "technical" touches:** pill badges with a tiny ✦ mark above section titles
  ("✦ Fermata Ledger", "✦ Strategic Edge"); thin-line icons in a single accent colour at the
  top of each card; floating metric chips layered over imagery; a round glass button with ↗.
- **Rhythm:** centred section intros (badge, big title, one muted line), then a 2-column bento
  grid of rounded cards (about 20 to 24 px radius) mixing text-only cards with image cards.

## Translating it to Tavola (a proposal; refine it, don't copy it)

The subject is a kitchen, not a marketing agency. The "technological" layer should come from
Pronto's real data: dates, counts, freshness, food saved. Every glowing number must be true.

- **Mood:** "the fridge at night". A dark, cool cabinet lit from inside: near-black ground,
  frosted-glass panels, and one cold accent light. Proposed accent: a cool mint/ice glow (it reads as
  "fresh" and "fridge"); urgency colours (use today / soon / fine / frozen) stay separate and
  must keep at least 4.5:1 contrast on the dark ground.
- **Type:** keep the pairing idea (a crisp sans for UI, a refined serif or a striking display face
  for big numbers and titles). Montserrat and Cormorant are Fermata's choice; pick Tavola's own pair
  and say why. Body text stays large and readable (17 px or more); this app is used in a kitchen.
- **Home as a bento grid:** "Use first" hero card; tonight's ideas card; "Your week" card whose
  numbers are set big in the display face ("12 meals", "€34 of food finished"); the streak as a
  quiet chip ("5 days in a row"); a glowing "Add a receipt" call to action.
- **Floating data chips:** small glass chips over the fridge, e.g. "2 use today" or "3 days left",
  echoing Fermata's "+50%" chip, but made from real numbers.
- **Fridge screen:** the existing shelf metaphor (freezer on top, shelves, drawer, door, counter,
  cupboard) rebuilt as an illuminated dark cabinet: glass shelves with a faint edge-light, food squares
  as frosted tiles, urgency shown with a thin glow ring or a coloured edge, plus the ✕ and the detail
  sheet that exist today.
- **Chat:** a clean dark thread; Pronto's messages on glass cards; buttons as glass pills.
- **Section badges:** "✦ Tonight", "✦ Your fridge", "✦ Your week".
- **Motion:** one considered moment per screen, not effects everywhere: for example the fridge light
  "switching on" when the Fridge tab opens, and a chip that counts up once. Respect "reduce motion".

## Things that must not change

- Every behaviour and every server call in `src/lib/api.ts` and `src/lib/feed.ts`; the server is
  not part of this task.
- Accessibility: real buttons with labels, visible keyboard focus, touch targets of at least 44 px,
  4.5:1 text contrast, nothing conveyed by colour alone.
- Honesty: no fake numbers, no invented urgency, no streak pressure (see `docs/engagement-review.md`).
