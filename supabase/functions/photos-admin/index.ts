// Photo library uploads (step 2c). Used only by the GitHub workflow
// photos-publish.yml (and ingredient-photos.yml): it stores Tavola's own copies of picked photos in the
// public Storage bucket "photos". No personal data passes through here.
// Access: the header x-upload-token must equal the secret PHOTOS_UPLOAD_TOKEN,
// which the workflow sets to a random value for each run and replaces after it.
const PATH = /^(dishes|foods|actions|moods|ingredients)\/[a-z0-9_]+\/[lmst]\.jpg$/;

// TEMPORARY (1 Jan 2027, Martin's yes): removing the unused photo files, nothing else. The next publish takes this out again.
const UNUSED = /^(?:(?:dishes|foods|ingredients)\/[a-z0-9_]+\/s|foods\/(?:apple|cabbage|carrot|cherry_tomato|chicken_thighs|courgette|flatbread|ham|lemon|mushroom|olives|onion|orange|pancetta|prosciutto|speck|tomato|yogurt)\/[lm])\.jpg$/;

Deno.serve(async (req) => {
  const token = Deno.env.get("PHOTOS_UPLOAD_TOKEN") ?? "";
  if (token.length < 32 || req.headers.get("x-upload-token") !== token) return new Response("forbidden", { status: 403 });
  if (req.method === "DELETE") {
    const names = await req.json().catch(() => null);
    if (!Array.isArray(names) || !names.length || names.length > 200 || !names.every((n) => typeof n === "string" && UNUSED.test(n))) return new Response("bad list", { status: 400 });
    const k = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const r = await fetch(`${Deno.env.get("SUPABASE_URL") ?? ""}/storage/v1/object/photos`, {
      method: "DELETE", headers: { apikey: k, authorization: `Bearer ${k}`, "content-type": "application/json" }, body: JSON.stringify({ prefixes: names }),
    });
    const out = await r.json().catch(() => null);
    return new Response(r.ok ? `removed ${Array.isArray(out) ? out.length : "?"}` : `storage ${r.status}`, { status: r.ok ? 200 : 502 });
  }
  if (req.method !== "POST") return new Response("method", { status: 405 });
  const path = new URL(req.url).searchParams.get("path") ?? "";
  if (!PATH.test(path)) return new Response("bad path", { status: 400 });
  const body = new Uint8Array(await req.arrayBuffer());
  if (!body.length || body.length > 2_000_000) return new Response("size", { status: 413 });
  // A JPEG starts with FF D8.
  if (body[0] !== 0xff || body[1] !== 0xd8) return new Response("not a jpeg", { status: 415 });
  const url = Deno.env.get("SUPABASE_URL") ?? "", key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const h = { apikey: key, authorization: `Bearer ${key}` };
  // The bucket is made once (public read: dish and food photos only).
  await fetch(`${url}/storage/v1/bucket`, {
    method: "POST", headers: { ...h, "content-type": "application/json" },
    body: JSON.stringify({ id: "photos", name: "photos", public: true, file_size_limit: 2000000, allowed_mime_types: ["image/jpeg"] }),
  }).then((r) => r.body?.cancel()).catch(() => null);
  const res = await fetch(`${url}/storage/v1/object/photos/${path}`, {
    method: "POST", headers: { ...h, "content-type": "image/jpeg", "x-upsert": "true", "cache-control": "max-age=31536000" }, body,
  });
  const text = await res.text();
  return new Response(res.ok ? "ok" : `storage ${res.status}: ${text.slice(0, 200)}`, { status: res.ok ? 200 : 502 });
});
