const { db, ensure, media } = require("../server/store.cjs");

const handler = require("../api/family");

async function check() {
  if (process.env.VERCEL_ENV !== "production") return;
  const p = await db("public", { id: "c0cf0a75-00dd-45ad-8278-eb8941f10c25" });
  if (!process.env.FAMILY_PASSCODE || !process.env.GATEWAY_KEY)
    throw Error("Missing settings");
  const headers = {
    host: "shici.byliyz.com",
    origin: "https://shici.byliyz.com",
    "content-type": "application/json",
  };
  const res = {
    setHeader(k, v) {
      if (k === "Set-Cookie") headers.cookie = v.split(";")[0];
    },
    status(s) {
      if (s !== 200) throw Error("check failed " + s);
      return this;
    },
    json(v) {
      return v;
    },
  };
  await db("ping");
  await handler(
    {
      method: "POST",
      headers,
      body: { op: "login", code: process.env.FAMILY_PASSCODE },
    },
    res,
  );
  const list = await handler(
    { method: "GET", headers, query: { op: "list" } },
    res,
  );
  if (!list.poems.length) throw Error("empty");
  console.log("Family login and archive OK");
  if (!process.env.DASHSCOPE_API_KEY) return;
  await db("limit", { key: "voice-test-20261212", limit: 1 }).catch((e) => {
    if (e.status === 429) process.exit(0);
    throw e;
  });
  for (const kind of ["voice"]) {
    try {
      {
        await ensure(kind, p);
        const hit = await ensure(kind, p);
        const m = await media(kind, p);
        console.log(kind, "cache hit", hit.cached, m.mime, m.bytes.length);
      }
    } catch (e) {
      console.log(
        kind,
        "unavailable",
        e.status ||
          (/^(provider \d+|partial stream|no audio|stream failure)$/.test(
            e.message,
          )
            ? e.message
            : "service"),
      );
    }
  }
}
check().catch((e) => {
  console.error("Connection check failed", e.status || "configuration");
  process.exitCode = 1;
});
