#!/usr/bin/env python3
"""Phone-sized browser for UI test personas. One Chrome per persona, kept
running between commands (each command reconnects over CDP).

  ui.py start <slot> <account> [app-url]   open the app as that account (slot 1..20)
  ui.py look <slot>              screenshot + list of what is on screen
  ui.py tap <slot> "<label>"     tap a button/link/tab by its visible label
  ui.py tapn <slot> <n>          tap element number n from the last `look`
  ui.py type <slot> "<text>"     type into the message box (or focused field)
  ui.py send <slot>              press the send button / Enter
  ui.py scroll <slot> up|down
  ui.py swipe <slot> left|right  drag the card in the middle of the screen
  ui.py tapfile <slot> "<label>" <file>  tap a button that opens the photo picker and pick the file
  ui.py back <slot>              browser back
  ui.py wait <slot> <seconds>
  ui.py dice <n>                 a random whole number from 1 to n
  ui.py stop <slot>
Every screen-changing command ends with a fresh `look`.
"""
import json, os, random, subprocess, sys, time

BASE = "/home/claude/uitest"
APP = "http://localhost:8091/tavola/"
W, H = 390, 844


def port(slot): return 9300 + int(slot)
def sdir(slot):
    d = f"{BASE}/run/slot{slot}"; os.makedirs(d, exist_ok=True); return d


def page(slot):
    from playwright.sync_api import sync_playwright
    pw = sync_playwright().start()
    b = pw.chromium.connect_over_cdp(f"http://localhost:{port(slot)}")
    ctx = b.contexts[0]
    pg = ctx.pages[0] if ctx.pages else ctx.new_page()
    return pw, b, pg


def look(slot, pg, note=""):
    d = sdir(slot)
    n = len([f for f in os.listdir(d) if f.endswith(".png")]) + 1
    shot = f"{d}/{n:03d}.png"
    time.sleep(0.6)
    pg.screenshot(path=shot)
    els = pg.evaluate("""() => {
      const out = []; const seen = new Set();
      const q = 'button,[role=button],a,[role=tab],[role=link],input,textarea,[role=checkbox],[role=switch]';
      for (const e of document.querySelectorAll(q)) {
        const r = e.getBoundingClientRect();
        if (r.width < 4 || r.height < 4 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) continue;
        const st = getComputedStyle(e); if (st.visibility === 'hidden' || st.display === 'none' || +st.opacity === 0) continue;
        let label = (e.getAttribute('aria-label') || e.innerText || e.value || e.placeholder || '').trim().replace(/\\s+/g, ' ');
        if (!label) continue; label = label.slice(0, 70);
        const key = label + Math.round(r.top); if (seen.has(key)) continue; seen.add(key);
        out.push({ label, kind: e.tagName === 'INPUT' || e.tagName === 'TEXTAREA' ? 'field' : 'button',
          x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), w: Math.round(r.width), h: Math.round(r.height) });
      }
      return out;
    }""")
    json.dump(els, open(f"{d}/last.json", "w"))
    text = pg.evaluate("() => document.body.innerText").strip()
    print(f"SCREENSHOT: {shot}  (open it with Read to see the screen)")
    if note: print(note)
    print("ON SCREEN (tap with tapn <slot> <n>; w x h is the tap size in px):")
    for i, e in enumerate(els, 1):
        print(f"  {i:2}. [{e['kind']}] {e['label']}  ({e['w']}x{e['h']} at {e['x']},{e['y']})")
    print("VISIBLE TEXT (first 900 chars):")
    print(text[:900])


def main():
    cmd, args = sys.argv[1], sys.argv[2:]
    if cmd == "dice":
        # `dice <n> [seed]`: with a seed, the k-th roll of a session is the same
        # every run, so the old and new app meet the same random choices.
        if len(args) > 1:
            f = f"{BASE}/run/dice-{args[1]}.n"; k = int(open(f).read()) if os.path.exists(f) else 0
            open(f, "w").write(str(k + 1))
            print(random.Random(f"{args[1]}-{k}").randint(1, int(args[0]))); return
        print(random.SystemRandom().randint(1, int(args[0]))); return
    slot = args[0]
    if cmd == "start":
        acct = args[1]
        app = args[2] if len(args) > 2 else APP   # e.g. the old app on :8092 for before/after
        open(f"{sdir(slot)}/app.txt", "w").write(app)
        subprocess.run(["pkill", "-f", f"remote-debugging-port={port(slot)}"])
        prof = f"/tmp/uiprof{slot}"; subprocess.run(["rm", "-rf", prof])
        subprocess.Popen(["/usr/bin/google-chrome", "--headless=new", f"--remote-debugging-port={port(slot)}",
                          f"--user-data-dir={prof}", f"--window-size={W},{H}", "--force-device-scale-factor=1",
                          "--no-first-run", "--hide-scrollbars", "about:blank"],
                         stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
        time.sleep(2.5)
        pw, b, pg = page(slot)
        pg.set_viewport_size({"width": W, "height": H})
        pg.goto(f"{app}?as={acct}"); time.sleep(4)
        return look(slot, pg)
    if cmd == "stop":
        subprocess.run(["pkill", "-f", f"remote-debugging-port={port(slot)}"]); print("stopped"); return
    pw, b, pg = page(slot)
    if cmd == "look": return look(slot, pg)
    if cmd == "tap":
        lab = args[1]
        els = json.load(open(f"{sdir(slot)}/last.json")) if os.path.exists(f"{sdir(slot)}/last.json") else []
        hit = [e for e in els if e["label"].lower() == lab.lower()] or [e for e in els if lab.lower() in e["label"].lower()]
        if hit:
            pg.mouse.click(hit[0]["x"], hit[0]["y"]); time.sleep(1.5); return look(slot, pg, f"Tapped '{hit[0]['label']}'.")
        loc = pg.get_by_role("button", name=lab)
        if loc.count() == 0: loc = pg.get_by_text(lab, exact=False)
        if loc.count() == 0: print(f"Nothing called '{lab}' on screen."); return look(slot, pg)
        loc.last.click(timeout=4000); time.sleep(1.5); return look(slot, pg, f"Tapped '{lab}'.")
    if cmd == "tapn":
        els = json.load(open(f"{sdir(slot)}/last.json")); e = els[int(args[1]) - 1]
        pg.mouse.click(e["x"], e["y"]); time.sleep(1.5); return look(slot, pg, f"Tapped '{e['label']}'.")
    if cmd == "type":
        f = pg.locator("textarea, input[type=text], input:not([type])").last
        open(f"{sdir(slot)}/typed.txt", "w").write(args[1])
        if f.count(): f.click(); f.fill(args[1])
        else: pg.keyboard.type(args[1])
        return look(slot, pg, "Typed.")
    if cmd == "send":
        before = pg.evaluate("() => document.body.innerText")
        btn = pg.get_by_role("button", name="Send")
        if btn.count(): btn.last.click()
        else: pg.keyboard.press("Enter")
        # Wait for Pronto's answer: the screen changes, then stays still for 3 s
        # (up to 150 s: in live mode a Claude helper writes the reply).
        # Done when something new appears after your own message and the
        # screen then stays still for 3 s.
        sent = open(f"{sdir(slot)}/typed.txt").read().strip() if os.path.exists(f"{sdir(slot)}/typed.txt") else ""
        def after(t): return len(t[t.rfind(sent) + len(sent):]) if sent and sent in t else 0
        t0 = time.time(); base = None; last = ""; still = 0
        while time.time() - t0 < 150:
            time.sleep(1); now = pg.evaluate("() => document.body.innerText")
            if base is None and sent in now: base = after(now)
            still = still + 1 if now == last else 0; last = now
            if base is not None and after(now) > base + 20 and still >= 3: break
        return look(slot, pg, f"Sent (reply after {int(time.time() - t0)} s).")
    if cmd == "scroll":
        pg.mouse.move(W / 2, H / 2); pg.mouse.wheel(0, 600 if args[1] == "down" else -600); time.sleep(0.8)
        return look(slot, pg)
    if cmd == "swipe":
        x0, y0 = W / 2, H * 0.55; dx = 160 if args[1] == "right" else -160
        pg.mouse.move(x0, y0); pg.mouse.down();
        for k in range(1, 9): pg.mouse.move(x0 + dx * k / 8, y0); time.sleep(0.02)
        pg.mouse.up(); time.sleep(1.2); return look(slot, pg, f"Swiped {args[1]}.")
    if cmd == "tapfile":
        # Tap a button that opens the phone's photo picker, and choose the file.
        lab, path = args[1], args[2]
        els = json.load(open(f"{sdir(slot)}/last.json"))
        hit = [e for e in els if e["label"].lower() == lab.lower()] or [e for e in els if lab.lower() in e["label"].lower()]
        if not hit: print(f"Nothing called '{lab}' on screen."); return look(slot, pg)
        try:
            with pg.expect_file_chooser(timeout=5000) as fc:
                pg.mouse.click(hit[0]["x"], hit[0]["y"])
            fc.value.set_files(path); time.sleep(8)
            return look(slot, pg, f"Tapped '{hit[0]['label']}' and chose the photo (waited 8 s).")
        except Exception:
            time.sleep(1); return look(slot, pg, f"Tapped '{hit[0]['label']}': no photo picker opened.")
    if cmd == "upload":
        inp = pg.locator("input[type=file]")
        if not inp.count(): print("No file picker is open."); return look(slot, pg)
        inp.first.set_input_files(args[1]); time.sleep(8); return look(slot, pg, "File chosen (waited 8 s).")
    if cmd == "back": pg.go_back(); time.sleep(1.5); return look(slot, pg)
    if cmd == "wait": time.sleep(float(args[1])); return look(slot, pg)
    print("unknown command")


if __name__ == "__main__":
    main()
