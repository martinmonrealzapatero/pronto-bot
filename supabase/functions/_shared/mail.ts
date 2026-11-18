// Email from the pilot's own Gmail address (tavola.pilot@gmail.com), the one
// that already sends the sign-in codes, so no new service sees anyone's data.
// Plain SMTP over TLS on port 465; the app password lives only in Supabase's
// secrets (GMAIL_APP_PASSWORD) and is never logged.
const HOST = "smtp.gmail.com";
export const FROM = Deno.env.get("GMAIL_ADDRESS") ?? "tavola.pilot@gmail.com";

type Conn = { send: (line: string) => Promise<void>; reply: () => Promise<{ code: number; text: string }>; close: () => void };

async function open(): Promise<Conn> {
  const conn = await Deno.connectTls({ hostname: HOST, port: 465 });
  const enc = new TextEncoder(), dec = new TextDecoder();
  let buf = "";
  const reply = async () => {
    // A reply can span several lines ("250-..."); the last has a space after the code.
    while (true) {
      const lines = buf.split("\r\n");
      for (let i = 0; i < lines.length - 1; i++) {
        if (/^\d{3} /.test(lines[i])) {
          const text = lines.slice(0, i + 1).join("\n");
          buf = lines.slice(i + 1).join("\r\n");
          return { code: Number(lines[i].slice(0, 3)), text };
        }
      }
      const chunk = new Uint8Array(4096);
      const n = await conn.read(chunk);
      if (n === null) throw new Error("mail: connection closed");
      buf += dec.decode(chunk.subarray(0, n));
    }
  };
  return { send: (l) => conn.write(enc.encode(l + "\r\n")).then(() => {}), reply, close: () => conn.close() };
}

async function login(c: Conn) {
  const pass = (Deno.env.get("GMAIL_APP_PASSWORD") ?? "").replace(/\s+/g, "");
  if (!pass) throw new Error("mail: no app password set");
  if ((await c.reply()).code !== 220) throw new Error("mail: no greeting");
  await c.send("EHLO tavola");
  if ((await c.reply()).code !== 250) throw new Error("mail: EHLO refused");
  await c.send("AUTH LOGIN");
  if ((await c.reply()).code !== 334) throw new Error("mail: AUTH refused");
  await c.send(btoa(FROM));
  if ((await c.reply()).code !== 334) throw new Error("mail: user refused");
  await c.send(btoa(pass));
  const r = await c.reply();
  // 535 = wrong address or app password. The reply text is not logged.
  if (r.code !== 235) throw new Error(`mail: sign-in refused (${r.code})`);
}

// Signs in and out without sending anything: checks the app password.
export async function checkMail(): Promise<{ ok: boolean; error?: string }> {
  let c: Conn | null = null;
  try {
    c = await open();
    await login(c);
    await c.send("QUIT");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "mail: failed" };
  } finally {
    c?.close();
  }
}

// One plain-text email. Subject and body are written by Pronto's code, never
// copied from what someone typed.
export async function sendMail(to: string, subject: string, body: string) {
  if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(to)) throw new Error("mail: bad address");
  const c = await open();
  try {
    await login(c);
    for (const [cmd, want] of [[`MAIL FROM:<${FROM}>`, 250], [`RCPT TO:<${to}>`, 250], ["DATA", 354]] as [string, number][]) {
      await c.send(cmd);
      if ((await c.reply()).code !== want) throw new Error(`mail: ${cmd.split(":")[0]} refused`);
    }
    const subj = `=?UTF-8?B?${btoa(String.fromCharCode(...new TextEncoder().encode(subject)))}?=`;
    const text = btoa(String.fromCharCode(...new TextEncoder().encode(body))).replace(/.{76}/g, "$&\r\n");
    await c.send([
      `From: Pronto (Tavola) <${FROM}>`, `To: <${to}>`, `Subject: ${subj}`, `Date: ${new Date().toUTCString()}`,
      "MIME-Version: 1.0", "Content-Type: text/plain; charset=utf-8", "Content-Transfer-Encoding: base64", "", text, ".",
    ].join("\r\n"));
    if ((await c.reply()).code !== 250) throw new Error("mail: message refused");
    await c.send("QUIT");
  } finally {
    c.close();
  }
}
