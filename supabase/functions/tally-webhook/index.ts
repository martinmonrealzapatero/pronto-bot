// Tally webhook: one sign-up form submission.
// Checks Tally's signature, answers at once, then saves the answers in the
// background. Allergies, diet, dislikes and the typed "Other" answers are
// encrypted before saving. Unknown or already-used codes are ignored and reported.
import "../_shared/edge-runtime.ts";
import { Buffer } from "node:buffer";
import { logError } from "../_shared/log.ts";
import { handleSubmission } from "./handler.ts";

const SIGNING_SECRET = Deno.env.get("TALLY_SIGNING_SECRET") ?? "";

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Not found", { status: 404 });
  const raw = await req.text();

  let payload: any;
  try {
    payload = JSON.parse(raw);
  } catch {
    return new Response("Bad request", { status: 400 });
  }
  const signature = req.headers.get("tally-signature") ?? "";
  if (!SIGNING_SECRET || !(await signatureOk(signature, raw, payload))) {
    return new Response("Forbidden", { status: 403 });
  }

  if (payload?.eventType === "FORM_RESPONSE") {
    EdgeRuntime.waitUntil(handleSubmission(payload.data).catch((e) => logError("tally-webhook", e)));
  }
  return new Response("ok");
});

// Tally signs the JSON body with HMAC-SHA256, base64-encoded.
async function signatureOk(given: string, raw: string, payload: unknown) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(SIGNING_SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  for (const body of [raw, JSON.stringify(payload)]) {
    const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body));
    const expected = Buffer.from(new Uint8Array(mac)).toString("base64");
    if (expected.length === given.length && timingSafe(expected, given)) return true;
  }
  return false;
}

function timingSafe(a: string, b: string) {
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

