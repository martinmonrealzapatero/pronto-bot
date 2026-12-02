// Runs the real scoring (supabase/functions/_shared/scoring.ts) on candidates from the test harness.
// stdin: {"cands": Candidate[], "ctx": Context, "show": 3}; stdout: {"picked": [...], "dropped": [...]}.
import { choose, DEFAULT_SCORING } from "../../supabase/functions/_shared/scoring.ts";
let raw = "";
process.stdin.on("data", (d) => (raw += d));
process.stdin.on("end", () => {
  const { cands, ctx, show } = JSON.parse(raw);
  process.stdout.write(JSON.stringify(choose(cands, ctx, show ?? 3, DEFAULT_SCORING)));
});
