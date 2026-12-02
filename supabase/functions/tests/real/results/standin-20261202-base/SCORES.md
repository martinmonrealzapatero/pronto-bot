# Base recipes in the idea prompt, free stand-in (2 Dec 2026, 22:20 Rome)

Prompt as sendIdeas now builds it: up to 10 cookbook recipes picked in code (tools/recipes/base-cli.ts runs the real
_shared/base-recipes.ts), each with the numbers of the person's foods it uses and what's missing. Scored by Claude.
Three requests (T01, T20, M01) were not run: the session's safety check refused those stand-in launches.

| Request | Recipes listed | Ideas built on one | Meets the request |
|---|---|---|---|
| T02 Mexican | 2 | 2 of 6 | 6 of 6, all Mexican |
| T05 ready in 10 minutes | 10 | 1 of 6 | 6 of 6, all 5 to 10 min |
| T09 no pasta | 10 | 3 of 6 | 6 of 6, no pasta |
| T15 quick Thai with chicken | 5 | 3 of 6 | 6 of 6 (one uses pasta for rice, said plainly) |
| T18 Thai green curry | 6 | 0 of 6 | 6 of 6, Thai-style, says what's missing |
| T19 a salmon dinner | 10 | 2 of 6 | 6 of 6, says no salmon, prawns stand in |
| A01 Anything | 10 | 3 of 6 | 1 Italian of 6; 5 cuisines |

- 14 of 42 ideas built on a cookbook recipe; every base id used was one of those listed (code drops any other).
- Adapted honestly: missing foods left out or stood in for, said in the reason (Keema matar: passata for tinned tomatoes).
- Unit tests: tools/recipes/base.test.ts (32 pass), including allergy and diet filters on the 200 recipes.
