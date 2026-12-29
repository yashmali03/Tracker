// Cloudflare Worker. Device keys never leave the paired devices.
// R2 object names depend on a separate random capability, never the record encryption key.
const limit = 12 * 1024 * 1024 + 28;
const reply = (status, body = null, headers = {}) => new Response(body, {
  status, headers: { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", ...headers }
});

// Atomic, bounded admission for this personal deployment. Concurrent first writes retry.
async function admit(bucket, key, remove) {
  for (let i = 0; i < 4; i++) {
    const current = await bucket.get("pairs");
    const pairs = current ? await current.json() : [];
    if (pairs.includes(key) !== remove) return true;
    if (!remove && pairs.length >= 32) return false;
    const next = remove ? pairs.filter(id => id !== key) : [...pairs, key];
    const saved = await bucket.put("pairs", JSON.stringify(next), {
      onlyIf: current ? { etagMatches: current.etag } : { etagDoesNotMatch: "*" }
    });
    if (saved) return true;
  }
  return false;
}

export default {
  async fetch(req, env) {
    const { pathname } = new URL(req.url);
    if (pathname === "/" && req.method === "GET") {
      return reply(200, "ARK OS Sync · Pair your phone from Settings → Devices in ARK OS.", {"Content-Type":"text/plain; charset=utf-8"});
    }
    const m = /^\/v1\/ark-([a-f0-9]{32})-(desktop|phone)\.bin$/.exec(pathname);
    if (!m) return reply(404);
    const token = req.headers.get("X-Ark-Access") || "";
    if (!/^[A-F0-9]{64}$/.test(token)) return reply(401);
    const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(m[1]+":"+token));
    const key = Array.from(new Uint8Array(hash), b=>b.toString(16).padStart(2,"0")).join("");
    const bucket = env.BUCKET, name = key+"/"+m[2];
    if (req.method === "GET") {
      const object = await bucket.get(name, {onlyIf:req.headers});
      if (!object) return reply(404);
      const headers = { ETag: object.httpEtag, "Content-Type":"application/octet-stream" };
      return object.body ? reply(200, object.body, headers) : reply(304, null, headers);
    }
    if (req.method === "DELETE") {
      await bucket.delete([key+"/desktop", key+"/phone"]);
      return reply(await admit(bucket, key, true) ? 204 : 503);
    }
    if (req.method !== "PUT") return reply(405);
    const length = Number(req.headers.get("content-length"));
    if (!Number.isSafeInteger(length) || length < 28 || length > limit || !req.body) return reply(413);
    if (req.headers.get("content-type") !== "application/octet-stream") return reply(415);
    if (!await admit(bucket,key,false)) return reply(503);
    await bucket.put(name,req.body);
    return reply(204);
  }
};
