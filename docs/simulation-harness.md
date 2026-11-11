# Simulation harness: testing Pronto without paying for the API

Written 11 November 2026 by Claude (project lead), approved approach: Martin.

## Why

Every test run so far called the real Anthropic API, both for Pronto's own answers
and for the simulated users and the judge. About $14.70 has gone on that, and the
last full run stopped early at the $5 monthly limit. The harness moves testing onto
Martin's own Claude subscription. The real API is used only for a small final check,
and only after Martin says yes.

## How Pronto talks to the model (what we must imitate)

Every model call goes through one function, `askJson` in `_shared/claude.ts`.
Each call is:

- **One turn, no memory.** A system prompt and one user message. No conversation history.
- **No tools.** No web, no files, no code. The model sees only what the message contains.
- **Structured output.** The API forces the answer to match a JSON schema, so it is always valid JSON of the right shape.
- **A model tier.** `small` = claude-haiku-5-5 (most calls), `main` = claude-sonnet-5-5 (receipts, meal ideas, free text, exclusions).
- **An effort level** (low or medium) and a **token limit** (300 to 16,000). Over the limit, Pronto gets nothing back.
- **Images and PDFs** (receipts, labels) as attachments.
- On Sonnet, a declined request is retried on a fallback model (rare).

## How a sub-agent on Martin's account differs, and what we do about each

| # | Difference | Effect on results | What the harness does |
|---|---|---|---|
| 1 | The sub-agent has its own built-in instructions on top of Pronto's prompt | It may be chattier, more careful, more "agent-like" | Pronto's prompt is passed word for word as the governing instructions; the sub-agent is told to answer only as that application's model would, in JSON |
| 2 | The sub-agent has tools (files, web, shell) | It could look things up the real model cannot | A dedicated agent type with only file reading (for receipt images); told to use nothing else; outputs that cite outside information are flagged |
| 3 | No forced JSON shape | It can return broken or wrong-shaped JSON, which the API never does | Every answer is checked against the exact schema in code. A bad shape is counted as a **harness problem**, never as a Pronto failure, and the call is retried once |
| 4 | Effort level cannot be set | A sub-agent may think harder than "low effort" Haiku | Small calls use the Haiku tier, main calls Sonnet. Pass rates from the harness are treated as an **upper bound**; the real-API check confirms them |
| 5 | Model version is an alias ("haiku", "sonnet"), not a pinned version | Small drift from the pinned API models | Recorded in every run; the final real-API sample measures the gap |
| 6 | Token limit not enforced | Over-long answers would succeed in the harness but fail live | Answer length is estimated in code; anything over the call's limit is treated as cut off (null), as the API would |
| 7 | Sub-agents may know they are in a test | "Evaluation awareness" can make answers better than in real use | The sub-agent is told it is serving as the application's model, not that it is being graded; graders are separate agents |
| 8 | Speed and rate limits differ | None on correctness | Ignored |

The roles that are *not* Pronto (the simulated participant, the test planner, the
judge) do not need to imitate the API, so they use the strongest sub-agent available.
That makes grading stricter than before, not weaker.

## Calibration

Before trusting the harness, a fixed sample of calls (prompt plus input) is run both
ways and compared:

1. Recorded real-API answers already in the repository (test logs from 2 and 3 November) against harness answers for the same inputs.
2. After Martin approves, a small paid sample (target: under $0.50) of the new prompts on the real API.

If harness and API disagree on more than about 1 in 10 decisions in an area, that
area's harness results are marked "unconfirmed" in the report.

## How it runs

- A private local copy of Pronto: a local Postgres with Pronto's exact schema (all 22 tables), and Pronto's real code run with Deno. It never touches the live project. Telegram is never called (the existing simulator already records messages instead of sending them).
- When `LLM_SIM_DIR` is set (only on the local copy, never on Supabase), `askJson` writes each request to a queue folder instead of calling the API, and waits for the answer.
- Claude (project lead) answers each queued request through the matching sub-agent and writes the answer back, after the checks above.
- Every simulated call is still logged in `llm_calls`, with cost 0 and estimated tokens, so cost estimates for the real pilot stay possible.

## Limits we accept

- The harness tells us whether the logic and the prompts behave; it cannot prove the exact live wording. The final real-API sample covers that.
- Receipt reading (seeing a photo) is the hardest to imitate faithfully. Receipt accuracy is checked on the real API sample, not only in the harness.
