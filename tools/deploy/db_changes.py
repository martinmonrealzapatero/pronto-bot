#!/usr/bin/env python3
"""Runs the database files a publish names, each one only once (Martin, 30 Dec 2026).

Names come from .github/deploy-migration.txt: one per line, # starts a remark. They may stay there for good,
so nobody has to empty the file. By hand (Run workflow) the one typed name is used instead.
The table deploy.applied remembers every file that ran, with a fingerprint of its content:
  not in the table        it runs, and is written down in the same step: both happen or neither
  there, same content     skipped
  there, changed since    the publish stops before anything runs. Never edit a file that has run: add a new one.
All names are checked first. Anything unclear stops the publish; starting it again is always safe."""
import hashlib, json, os, re, subprocess, sys
API = os.environ.get("DB_API", "https://api.supabase.com") + f"/v1/projects/{os.environ.get('PROJECT_REF', '')}/database/query"
LIST, FOLDER = ".github/deploy-migration.txt", "supabase/migrations"
def stop(why): print(f"STOP: {why}"); sys.exit(1)
def ask(sql, what):
    # The key goes in through curl's standard input, so it is never in a command line or a log.
    open("/tmp/db-body.json", "w").write(json.dumps({"query": sql}))
    key = f'header = "Authorization: Bearer {os.environ["SUPABASE_ACCESS_TOKEN"]}"\n'
    r = subprocess.run(["curl", "-sS", "-m", "300", "-K", "-", "-w", "\n%{http_code}", "-X", "POST", API, "-H", "Content-Type: application/json",
                        "--data", "@/tmp/db-body.json"], input=key, capture_output=True, text=True)
    out, _, code = r.stdout.rpartition("\n")
    if r.returncode or not re.fullmatch(r"2\d\d", code): stop(f"{what}: HTTP {code or '-'} {out[:500]} {r.stderr[:200]}")
    return out

typed = os.environ.get("MIGRATION", "").strip()
text = typed or (open(LIST).read() if os.environ.get("GITHUB_EVENT_NAME") == "push" and os.path.exists(LIST) else "")
names = sorted({n for line in text.splitlines() for n in line.split("#")[0].split()})  # by date, whatever the order in the list
if not names: print("No database change"); sys.exit(0)
files = {}
for n in names:
    if not re.fullmatch(r"\d{14}_[a-z0-9_]+\.sql", n): stop(f"not a database file name: {n[:80]!r}")
    if not os.path.isfile(f"{FOLDER}/{n}"): stop(f"{n} isn't in {FOLDER}")
    raw = open(f"{FOLDER}/{n}", "rb").read(); files[n] = (raw.decode("utf-8"), hashlib.sha256(raw).hexdigest())
rows = json.loads(ask("select file, sha256 from deploy.applied where file in (" + ", ".join(f"'{n}'" for n in names) + ")", "reading which files have run"))
done = {r["file"]: r["sha256"] for r in rows}
for n in names:
    if n in done and done[n] != files[n][1]: stop(f"{n} has already run, but was changed since. Put the change in a new file.")
version = re.sub(r"[^0-9a-f]", "", os.environ.get("GITHUB_SHA", ""))[:40]
for n in names:
    sql, sha = files[n]
    if n in done: print(f"{n}: has already run, skipped"); continue
    a, b = f"$run_{sha[:16]}$", f"$file_{sha[:16]}$"
    if a in sql or b in sql: stop(f"{n}: unexpected text in the file")
    # One statement, so the file and its line in the table are saved together. Two publishes can't run it twice.
    ask(f"do {a} begin\n lock table deploy.applied in exclusive mode;\n"
        f" if not exists (select 1 from deploy.applied where file = '{n}') then\n"
        f"  insert into deploy.applied (file, sha256, version) values ('{n}', '{sha}', '{version}');\n"
        f"  execute {b}{sql}\n{b};\n end if;\nend {a};", n)
    print(f"{n}: done")
