#!/usr/bin/env python3
"""Real-model run of the request-match check (runs only in GitHub Actions).

Sends each prompt built by request_match.py to the Anthropic API exactly as
askJson in _shared/claude.ts does (same model, system prompt, schema, effort
"medium", max_tokens 8000), writes <id>.answer.json, then runs the check.
The key comes from the ANTHROPIC_API_KEY environment variable and is never
printed. Martin approved this paid run on 2 Dec 2026 (about 30 calls, under $1).

    python3 -I tests/real/run_real.py OUTDIR [MODEL]
"""
import json, os, subprocess, sys, time, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import request_match as rm  # noqa: E402

OUT = sys.argv[1]
MODEL = sys.argv[2] if len(sys.argv) > 2 else "claude-sonnet-5-5"
KEY = os.environ.get("ANTHROPIC_API_KEY", "").strip()
import re  # noqa: E402
# meals.ts writes the schema as a JS object: quote its keys, drop trailing commas.
SCHEMA = json.loads(re.sub(r",(\s*[}\]])", r"\1", re.sub(r"(\w+):", r'"\1":', rm.SCHEMA_TEXT)))
usage = {"input": 0, "output": 0, "calls": 0}


def ask(user):
    body = {"model": MODEL, "max_tokens": 8000, "system": rm.SYSTEM,
            "messages": [{"role": "user", "content": user}],
            "output_config": {"effort": "medium", "format": {"type": "json_schema", "schema": SCHEMA}}}
    req = urllib.request.Request("https://api.anthropic.com/v1/messages", data=json.dumps(body).encode(),
                                 headers={"x-api-key": KEY, "anthropic-version": "2023-06-01", "content-type": "application/json"})
    for attempt in range(3):
        try:
            res = json.load(urllib.request.urlopen(req, timeout=180))
            break
        except urllib.error.HTTPError as e:
            print("HTTP", e.code, e.read()[:300].decode(errors="replace"))
            if e.code in (429, 500, 529) and attempt < 2:
                time.sleep(10)
                continue
            return None
    usage["calls"] += 1
    usage["input"] += res["usage"]["input_tokens"]
    usage["output"] += res["usage"]["output_tokens"]
    if res.get("stop_reason") in ("refusal", "max_tokens"):
        return None
    text = "".join(b.get("text", "") for b in res["content"] if b["type"] == "text")
    return json.loads(text)


def save(k, ans):
    json.dump(ans if ans else {"options": []}, open(os.path.join(OUT, f"{k}.answer.json"), "w"), ensure_ascii=False)


if not KEY:
    os.makedirs(OUT, exist_ok=True)
    open(os.path.join(OUT, "RESULT.txt"), "w").write("NO_KEY: the GitHub secret ANTHROPIC_API_KEY is missing. Nothing was sent.\n")
    sys.exit(0)
rm.build(OUT)
for f in sorted(os.listdir(OUT)):
    if f.endswith(".user.txt") and f.startswith("T"):
        save(f.split(".")[0], ask(open(os.path.join(OUT, f)).read()))
for k in range(1, 11):
    rm.build_anything(OUT, k)
    save(f"A{k:02d}", ask(open(os.path.join(OUT, f"A{k:02d}.user.txt")).read()))
rm.check(OUT)
cost = usage["input"] / 1e6 * 2 + usage["output"] / 1e6 * 10
open(os.path.join(OUT, "RESULT.txt"), "w").write(f"OK: {usage['calls']} calls, {usage['input']} input and {usage['output']} output tokens, about ${cost:.2f} ({MODEL}).\n")
print(open(os.path.join(OUT, "RESULT.txt")).read())
