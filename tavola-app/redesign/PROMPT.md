# Paste everything below this line into Claude Code

You are redesigning the Tavola web app (Expo SDK 58, expo-router, web export) in this repository.
The owner, Martin, is not a developer: explain in plain language what you did and why, work in small
steps, and after each step tell him how to check it himself.

## Read first
1. `CLAUDE.md` at the repository root: the rules that never bend (privacy, allergies, honesty).
2. `tavola-app/AGENTS.md`: Expo has changed, so check the SDK 58 docs before using any Expo or
   React Native API.
3. `tavola-app/redesign/DESIGN-BRIEF.md`: what Martin wants, and what the reference site does.
4. The current app: `tavola-app/src/app/` (index = Home, fridge, receipt = the + tab, chat, profile,
   `_layout.tsx` = tab bar and sign-in gate) and `tavola-app/src/lib/` (theme, ui, food, feed, api).
5. `docs/engagement-review.md` and `docs/principles.md`: why the streak, "Your week" and quiet mode
   work the way they do.
6. Open **https://www.fermata.ae/** in a browser, scroll to the bottom, and study the lower half: the
   bento cards with floating metric chips, the glowing globe, the "Ledger" sign-up block.

## Use these skills and plugins (they are installed)
- `/frontend-design`: run its two-pass process (design plan, then a review of that plan against
  the brief) before writing code. Show Martin the plan (colours, type, layout sketches in ASCII)
  and wait for his OK before building.
- `expo:expo-design-system`: put every colour, size, radius, glow and spacing in one token file
  (`src/lib/theme.ts`), with no hard-coded values in screens.
- `expo:expo-animation`: for the one deliberate motion moment per screen.
- `ui-ux-behaves:ui-ux` and its sub-skills: empty, loading and error states for every screen.
- `design:accessibility-review`: run it on every screen before you call a step done.
- `ui-ux-behaves:review` or `design:design-critique`: a final critique of the screenshots.

## The task
Redesign the look and feel of the whole app ("clean and crisp, but technological", inspired by the
reference's lower half), keeping every behaviour exactly as it is:
- Home: a bento grid (Use first, tonight's ideas, Your week with big honest numbers, the streak as
  a quiet chip, Add a receipt).
- Fridge: the shelf layout as an illuminated dark cabinet with frosted food tiles, ✕ to finish,
  the detail sheet and the Undo toast.
- Add (+): the receipt upload screen.
- Chat: a clean dark thread with glass message cards and pill buttons.
- Profile: streak, Going away, settings, Download my data, Leave.
- Sign-in screen and the tab bar (a frosted glass bar, with the + in the middle).
Inspired by the reference, never copied: no Fermata text, images or logos, and no third-party brand
logos. Every number shown must come from Pronto's real data.

## Rules
- Do not change `src/lib/api.ts`, how `src/lib/feed.ts` talks to the server, or anything under
  `supabase/`. If the design needs new data, stop and ask.
- Ask Martin before installing any package (`npx expo install <name>`, never npm/yarn directly).
  Likely candidates, if you need them: `expo-linear-gradient`, `expo-blur`, a Google font package.
  Prefer CSS-capable React Native Web styles where they work.
- Accessibility: real buttons with labels, visible keyboard focus, touch targets of 44 px or more,
  at least 4.5:1 contrast for text (recheck the urgency colours on the dark background), and nothing
  shown by colour alone. Respect "reduce motion".
- Plain English, short sentences in all on-screen text. Keep Pronto's tone: warm, never pushy.
- Work in small commits on the branch `principles-and-app`. Do not push and do not deploy until
  Martin says so.

## Check your work at each step
```bash
cd tavola-app
npx tsc --noEmit        # must be clean
npx expo lint           # must be clean
EXPO_OFFLINE=1 npx expo export -p web --output-dir /tmp/tavola-web   # must build
```
Then look at it: serve `/tmp/tavola-web` under a `/tavola/` path (the app uses baseUrl `/tavola`)
and take screenshots at 390×844 (a phone) and 1280×800 of every screen: Home, Fridge (with an open
detail sheet and the Undo toast), Add, Chat, Profile, and Sign-in. Critique them against the brief,
fix what's off, and show Martin the final screenshots.


## When Martin approves: publishing (only then)
The live test site is a separate public repository that holds only the built files.
```bash
cd tavola-app && rm -rf dist-prod && EXPO_NO_DOTENV=1 EXPO_OFFLINE=1 \
  EXPO_PUBLIC_SUPABASE_URL=https://icriegnfvpktzfllagnt.supabase.co \
  EXPO_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_tFp_RQFfXrXitVyGlKWuPQ_ZVsqXfJR \
  npx expo export -p web --output-dir dist-prod && cp dist-prod/index.html dist-prod/404.html && touch dist-prod/.nojekyll
```
Then copy `dist-prod/` into a clone of `github.com/martinmonrealzapatero/tavola` (keep its README.md),
commit and push to `main`. GitHub Pages serves it at https://martinmonrealzapatero.github.io/tavola/
within a minute. The key above is Supabase's publishable key, which is meant to be public.

## Finish with
A short summary for Martin: what changed on each screen, the screenshots, anything you were unsure
about, and what he should look at on his phone.
