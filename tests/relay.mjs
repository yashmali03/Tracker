import assert from "node:assert/strict";
import worker from "../relay/index.js";

// Keep the admission and cleanup tests offline. The live test uses one pair.
const blobs = new Map();
let version = 0;
const env = {
  BUCKET: {
    async get(key) {
      const object = blobs.get(key);
      if (!object) return null;
      const { etag, data } = object;
      return {
        etag,
        httpEtag: etag,
        json: async () => JSON.parse(data),
        body: data,
      };
    },
    async put(key, body, options) {
      const old = blobs.get(key);
      if (options?.onlyIf?.etagDoesNotMatch === "*" && old) return null;
      if (
        options?.onlyIf?.etagMatches &&
        options.onlyIf.etagMatches !== old?.etag
      )
        return null;
      const data =
        typeof body === "string"
          ? body
          : await new Response(body).arrayBuffer();
      const value = { data, etag: String(++version) };
      blobs.set(key, value);
      return value;
    },
    async delete(keys) {
      for (const key of keys) blobs.delete(key);
    },
  },
};
function send(method, token, length = 96, side = "phone") {
  const url =
    "https://example.invalid/v1/ark-" + "9".repeat(32) + "-" + side + ".bin";
  const headers = {
    "X-Ark-Access": token.toString(16).toUpperCase().padStart(64, "0"),
    "Content-Type": "application/octet-stream",
  };
  if (method === "PUT") headers["Content-Length"] = String(length);
  return worker.fetch(
    new Request(url, {
      method,
      headers,
      body: method === "PUT" ? new Uint8Array(96) : undefined,
    }),
    env,
  );
}
assert.equal((await send("PUT", 1, 27)).status, 413);
assert.equal((await send("PUT", 1, 12 * 1024 * 1024 + 29)).status, 413);
assert.equal((await send("PUT", 1, 96, "invalid")).status, 404);
await Promise.all([send("PUT", 1), send("PUT", 1, 96, "desktop")]);
assert.equal((await send("GET", 1)).status, 200);
assert.equal((await send("GET", 2)).status, 404);
for (let id = 2; id <= 32; id++)
  assert.equal((await send("PUT", id)).status, 204);
assert.equal((await send("PUT", 33)).status, 503);
assert.equal((await send("PUT", 1)).status, 204);
assert.equal((await send("DELETE", 1)).status, 204);
assert.equal((await send("GET", 1)).status, 404);
assert.equal((await send("GET", 1, 96, "desktop")).status, 404);
assert.equal((await send("PUT", 33)).status, 204);
console.log(
  "PASS relay size limits, namespace isolation, bounded admission and cleanup",
);
