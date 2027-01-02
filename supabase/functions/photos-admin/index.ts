// Photo library uploads (step 2c). Used only by the GitHub workflow
// photos-publish.yml (and ingredient-photos.yml): it stores Tavola's own copies of picked photos in the
// public Storage bucket "photos". No personal data passes through here.
// Access: the header x-upload-token must equal the secret PHOTOS_UPLOAD_TOKEN,
// which the workflow sets to a random value for each run and replaces after it.
const PATH = /^(dishes|foods|actions|moods|ingredients)\/[a-z0-9_]+\/[lmst]\.jpg$/;

Deno.serve(async (req) => {
  const token = Deno.env.get("PHOTOS_UPLOAD_TOKEN") ?? "";
  if (token.length < 32 || req.headers.get("x-upload-token") !== token) return new Response("forbidden", { status: 403 });
  if (req.method !== "POST") return new Response("method", { status: 405 });
  const path = new URL(req.url).searchParams.get("path") ?? "";
  if (!PATH.test(path)) return new Response("bad path", { status: 400 });
  const body = new Uint8Array(await req.arrayBuffer());
  if (!body.length || body.length > 2_000_000) return new Response("size", { status: 413 });
  // WebP since 2 Jan 2027 (a third smaller): the address still ends in .jpg, so nothing in the app
  // had to change; browsers go by the type sent along. A JPEG (FF D8) is still taken.
  const at = (n: number) => String.fromCharCode(...body.slice(n, n + 4));
  const type = at(0) === "RIFF" && at(8) === "WEBP" ? "image/webp" : body[0] === 0xff && body[1] === 0xd8 ? "image/jpeg" : null;
  if (!type) return new Response("not a webp or jpeg", { status: 415 });
  const url = Deno.env.get("SUPABASE_URL") ?? "", key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const h = { apikey: key, authorization: `Bearer ${key}` };
  // The bucket is made once (public read: dish and food photos only).
  await fetch(`${url}/storage/v1/bucket`, {
    method: "POST", headers: { ...h, "content-type": "application/json" },
    body: JSON.stringify({ id: "photos", name: "photos", public: true, file_size_limit: 2000000, allowed_mime_types: ["image/jpeg", "image/webp"] }),
  }).then((r) => r.body?.cancel()).catch(() => null);
  const res = await fetch(`${url}/storage/v1/object/photos/${path}`, {
    method: "POST", headers: { ...h, "content-type": type, "x-upsert": "true", "cache-control": "max-age=31536000" }, body,
  });
  const text = await res.text();
  return new Response(res.ok ? "ok" : `storage ${res.status}: ${text.slice(0, 200)}`, { status: res.ok ? 200 : 502 });
});
