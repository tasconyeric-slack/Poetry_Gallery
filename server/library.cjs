const { db, keyOf, limit, hash, fail } = require("./store.cjs");
const { randomUUID, randomInt } = require("crypto");
const generate = require("./bailian.cjs");
const tunes = ["松风 · 琴", "远岫 · 箫", "听雨 · 弦"].map((name, i) => ({
  kind: "music",
  key: "tune" + i,
  name,
}));
const journal = (p) => hash("gallery-v2/" + p.id + "/" + keyOf("work", p));
// Append each selection independently so simultaneous saves retain both versions.
async function entries(key) {
  const { rows } = await db("read", { key, lease: "library-v2" });
  const unique = new Map();
  for (const row of rows) {
    const v = JSON.parse(row.data);
    unique.delete(v.key);
    unique.set(v.key, v);
  }
  return Array.from(unique.values()).reverse();
}
async function record(key, item) {
  await db("chunk", {
    key,
    lease: "library-v2",
    part: Date.now() * 4096 + randomInt(4096),
    data: JSON.stringify(item),
  });
}
async function versions(p) {
  const [items, ...legacy] = await Promise.all([
    entries(journal(p)),
    ...["art", "voice"].map((kind) => db("asset", { key: keyOf(kind, p) })),
  ]);
  legacy.forEach((a, i) => {
    if (a) {
      const kind = i ? "voice" : "art";
      if (!items.some((v) => v.key === keyOf(kind, p)))
        items.push({ kind, key: keyOf(kind, p), name: "原版" });
    }
  });
  return items;
}
async function load(key) {
  const a = await db("asset", { key });
  if (!a) fail(404);
  const { rows } = await db("read", { key, lease: a.lease });
  if (rows.length !== a.parts) fail(502);
  return {
    mime: a.mime,
    bytes: Buffer.from(rows.map((r) => r.data).join(""), "base64"),
  };
}
async function cache(key, kind, fn) {
  if (await db("asset", { key })) return true;
  const lease = randomUUID();
  await db("claim", { key, lease });
  await limit(kind, { idea: 80, upload: 60, music: 4 }[kind] || 12);
  const { data, mime } = await fn();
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
  return false;
}
async function idea(p) {
  const key = keyOf("idea-v2", p);
  if (!process.env.DASHSCOPE_API_KEY) fail(503);
  await cache(key, "idea", async () => ({
    mime: "application/json",
    data: Buffer.from(JSON.stringify(await generate("idea", p))).toString(
      "base64",
    ),
  }));
  return JSON.parse((await load(key)).bytes.toString());
}
const libraryKey = hash("family-music-v2");
async function library() {
  return tunes.concat(await entries(libraryKey));
}
async function select(p, b) {
  const item = [...(await versions(p)), ...(await library())].find(
    (v) => v.key === b.key && v.kind === b.kind,
  );
  if (!item) fail(404);
  await record(journal(p), item);
  return item;
}
async function media(p, kind, key, pub) {
  const items = (await versions(p)).filter((v) => v.kind === kind);
  const item = pub || !key ? items[0] : items.find((v) => v.key === key);
  if (!item || (key && item.key !== key) || item.key.startsWith("tune"))
    fail(404);
  return load(item.key);
}
const str = (s, def = "") => (typeof s === "string" ? s.slice(0, 300) : def);
async function make(p, b) {
  const { kind, options: o = {} } = b;
  if (!["art", "voice", "music"].includes(kind) || !o) fail(400);
  const upload = b.op === "uploadMedia";
  let key,
    name,
    fn,
    preview = false;
  if (upload) {
    const m =
      typeof b.data === "string" &&
      b.data.match(
        /^data:(image\/jpeg|audio\/(?:mpeg|mp3|mp4|wav|x-wav|x-m4a|ogg|webm));base64,([a-zA-Z0-9+/=]+)$/,
      );
    if (
      !m ||
      m[2].length > 4200000 ||
      (kind === "art") !== m[1].startsWith("image")
    )
      fail(400);
    const bytes = Buffer.from(m[2], "base64");
    if (
      !(kind === "art"
        ? bytes[0] === 255 && bytes[1] === 216
        : /^(ID3|RIFF|OggS|....ftyp|\xff[\xe0-\xff]|\x1aE\xdf\xa3)/s.test(
            bytes.toString("latin1", 0, 12),
          ))
    )
      fail(400);
    key = hash(kind + b.data);
    name = str(b.name, "本地上传").slice(0, 45);
    fn = () => ({ data: m[2], mime: m[1] });
  } else {
    if (
      !process.env.DASHSCOPE_API_KEY &&
      !(kind === "music" && process.env.MINIMAX_API_KEY)
    )
      fail(503);
    const s = {
      style: str(
        o.style,
        { art: "写意水墨", voice: "沉稳男声", music: "古琴独奏" }[kind],
      ),
      extra: str(o.extra),
    };
    if (kind === "voice") {
      preview = o.preview === true;
      if (!preview && p.body.length + p.title.length + p.author.length > 580)
        fail(413);
      Object.assign(s, {
        preview,
        voice: [0, 1, 2, 3, 4, 5].includes(o.voice) ? o.voice : 0,
        tone: str(o.tone, "深情舒缓"),
        pause: str(o.pause, "自然停顿"),
        speed: Math.max(0.8, Math.min(1.2, Number(o.speed) || 0.9)),
        pronounce: str(o.pronounce),
      });
    }
    if (kind === "art")
      Object.assign(s, {
        ratio: [0, 1, 2].includes(o.ratio) ? o.ratio : 1,
        scene: (await idea(p)).scene,
      });
    if (kind === "music") {
      if (!process.env.MINIMAX_API_KEY && process.env.FUN_MUSIC_ENABLED !== "1")
        fail(503);
      if (o.mode === "诗词歌曲" && p.body.length > 3500) fail(413);
      Object.assign(s, {
        mode: str(o.mode, "纯音乐"),
        mood: str(o.mood, "清幽悠远"),
      });
    }
    key = hash(
      JSON.stringify([keyOf(kind, p), s, b.fresh ? randomUUID() : ""]),
    );
    name = [
      s.style,
      s.tone || s.mode,
      kind === "art" ? ["竖", "方", "横"][s.ratio] : "",
    ]
      .filter(Boolean)
      .join(" · ");
    fn = () => generate(kind, p, s);
  }
  const cached = await cache(key, upload ? "upload" : kind, fn);
  const item = { key, name, kind };
  if (!preview) {
    if (kind === "music") await record(libraryKey, item);
    await record(journal(p), item);
  }
  return {
    item,
    cached,
    ...(preview
      ? {
          sample:
            "data:audio/mpeg;base64," +
            (await load(key)).bytes.toString("base64"),
        }
      : {}),
  };
}
module.exports = { versions, make, idea, select, library, media };
