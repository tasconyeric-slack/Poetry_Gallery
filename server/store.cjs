const { createHash, randomUUID } = require("node:crypto");

const hash = (s) => createHash("sha256").update(s).digest("hex");
const fail = (status) => {
  throw Object.assign(Error(), { status });
};
async function db(op, fields = {}) {
  if (!process.env.GATEWAY_KEY) fail(503);
  const r = await fetch(
    "https://poetry-gallery-api.tasconyeric.workers.dev/family",
    {
      method: "POST",
      redirect: "error",
      headers: {
        Authorization: "Bearer " + process.env.GATEWAY_KEY,
        "content-type": "application/json",
      },
      body: JSON.stringify({ ...fields, op }),
      signal: AbortSignal.timeout(20000),
    },
  );
  if (!r.ok) fail(r.status === 403 ? 503 : r.status);
  return r.json();
}
const keyOf = (kind, p) =>
  hash(JSON.stringify([kind, p.title, p.author, p.body]));
const limit = (kind, limit, period = 86400000) =>
  db("limit", { key: kind + Math.floor(Date.now() / period), limit });
async function cover(kind, p) {
  if (kind === "cover" && p.cover_id) {
    const c = await db("cover", { id: p.cover_id });
    if (c)
      return { mime: c.media_type, bytes: Buffer.from(c.base64, "base64") };
  }
  fail(404);
}
module.exports = { db, limit, keyOf, hash, fail, cover };
