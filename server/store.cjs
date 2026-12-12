const { createHash, randomUUID } = require("node:crypto");
const generate = require("./bailian.cjs");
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
async function ensure(kind, p) {
  const key = keyOf(kind, p),
    lease = randomUUID();
  if (await db("asset", { key })) return { cached: true };
  if (!process.env.DASHSCOPE_API_KEY) fail(503);
  if (
    kind === "voice" &&
    p.title.length + p.author.length + p.body.length > 220
  )
    fail(413);
  await db("claim", { key, lease });
  await limit(kind, 8);
  const { mime, data } = await generate(kind, p);
  const parts = Math.ceil(data.length / 700000);
  await Promise.all(
    Array.from({ length: parts }, (_, part) =>
      db("chunk", {
        key,
        lease,
        part,
        data: data.slice(part * 700000, (part + 1) * 700000),
      }),
    ),
  );
  await db("finish", { key, lease, parts, mime });
  return { cached: false };
}
async function media(kind, p) {
  if (kind === "cover" && p.cover_id) {
    const c = await db("cover", { id: p.cover_id });
    if (c)
      return { mime: c.media_type, bytes: Buffer.from(c.base64, "base64") };
  }
  if (!["voice", "art"].includes(kind)) fail(404);
  const key = keyOf(kind, p),
    asset = await db("asset", { key });
  if (!asset) fail(404);
  const { rows } = await db("read", { key, lease: asset.lease });
  if (rows.length !== asset.parts) fail(502);
  return {
    mime: asset.mime,
    bytes: Buffer.from(rows.map((r) => r.data).join(""), "base64"),
  };
}
module.exports = { ensure, media, db, limit, keyOf, hash, fail };
