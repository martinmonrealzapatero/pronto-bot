# Pronto, the bot for Project Tavola

A Telegram bot for a small pilot of up to 15 adults. People send receipts, Claude reads them into a fridge list, and the bot suggests meals from what they have.

## Read these first (in /docs)
build-brief.md, data-model.md, scripts.md, privacy-notice.md, master-plan.md.
The build brief says what to build and in what order. The privacy notice is a promise to real people, so the code must match it.

## Rules that never bend
- No message text is stored. Free-text requests are logged as a category only.
- Allergies, diet and foods disliked are encrypted before saving, with the key held only in secrets.
- Deleting a participant removes everything about them.
- Never put secrets in the repository, logs, error messages or this chat. Secrets live only in Supabase's secrets settings.
- The allergen and diet filter runs in code, never only in the prompt.
- Use the test bot and the "Tavola test" Anthropic workspace only. Never touch the live bot.
- Never give medical advice. Never serve raw beef tartare unless the pack says it is suitable.
- If something would change what the privacy notice promises, stop and ask.

## How to work with me
I am not a developer. Explain in plain language what you did and why. Work in small steps. After each step, tell me how to check it myself. Ask before installing anything, deleting anything, or running anything that cannot be undone. Keep the cost of Claude calls low: code before model, a smaller model for simple jobs, and log every call.

## Keeping Martin's Claude subscription usage low (Martin, 18 Nov 2026)
Same quality, less waste. Claude follows these every session:
- Read only what the task needs: search first (grep), then read the lines found. Never re-read a file already read in the session.
- Batch work: finish a group of related fixes, then run the checks, deploy and publish once, not after every change.
- Test in the cheapest way that proves it: a unit test or one targeted check first; the local app rig and screenshots only for screen changes, one look per screen.
- No helpers (subagents), test panels or simulations unless Martin says go, and say the rough size first.
- Update the to-do doc (docs/plans/martin-todo.md and the project copy) once, at the end of a work block, not after each item.
- Replies short: what changed, how to check, what's needed from Martin. No recaps.
- When a step needs Martin (a password, a permission, a decision), ask at once and park that item instead of building around it.
- Ask Martin to start a new chat when a conversation gets long; the to-do doc is the handover.