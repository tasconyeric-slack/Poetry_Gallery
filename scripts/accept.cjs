const { db, ensure, media } = require("../server/store.cjs");
const generate = require("../server/bailian.cjs");
const handler = require("../api/family");
const fs = require("node:fs");
async function check() {
  if (process.env.VERCEL_ENV !== "production") return;
  const p = {
    title: "静夜思",
    author: "李白",
    body: "床前明月光，\n疑是地上霜。\n举头望明月，\n低头思故乡。",
  };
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
  await db("limit", { key: "acceptance-20261212", limit: 1 }).catch((e) => {
    if (e.status === 429) process.exit(0);
    throw e;
  });
  for (const kind of ["ocr", "voice", "art"]) {
    try {
      if (kind === "ocr") {
        const { text } = await generate(kind, {
          image:
            "data:image/jpeg;base64," +
            fs.readFileSync("scripts/poem.jpg").toString("base64"),
        });
        console.log(
          "OCR text match",
          text.includes("床前明月光") && text.includes("低头思故乡"),
        );
      } else {
        await ensure(kind, p);
        const hit = await ensure(kind, p);
        const m = await media(kind, p);
        console.log(kind, "cache hit", hit.cached, m.mime, m.bytes.length);
      }
    } catch (e) {
      console.log(
        kind,
        "unavailable",
        e.status || (/^provider \d+$/.test(e.message) ? e.message : "service"),
      );
    }
  }
}
check().catch((e) => {
  console.error("Connection check failed", e.status || "configuration");
  process.exitCode = 1;
});
