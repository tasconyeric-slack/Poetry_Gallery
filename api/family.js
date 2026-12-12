const { db, limit, hash, fail, cover } = require("../server/store.cjs");
const lib = require("../server/library.cjs");
const generate = require("../server/bailian.cjs");
const { createHmac, timingSafeEqual } = require("node:crypto");
const age = 31536000;
const equal = (a, b) =>
  timingSafeEqual(Buffer.from(hash(a)), Buffer.from(hash(b)));
function sign(t) {
  return createHmac("sha256", process.env.GATEWAY_KEY)
    .update(JSON.stringify([t, process.env.FAMILY_PASSCODE]))
    .digest("hex");
}
module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  const send = (v) => res.status(200).json(v);
  try {
    const post = req.method === "POST";
    if (!post && req.method !== "GET") fail(405);
    if (
      post &&
      (!req.headers["content-type"]?.startsWith("application/json") ||
        !req.headers.origin ||
        new URL(req.headers.origin).host !== req.headers.host)
    )
      fail(403);
    const b = (post ? req.body : req.query) || {},
      { op, id, kind } = b;
    const [t, mac] = (
      req.headers.cookie?.match(/(?:^|;\s*)gallery=(\d+\.[a-f0-9]{64})/)?.[1] ||
      ""
    ).split(".");
    const family = !!(
      process.env.FAMILY_PASSCODE &&
      process.env.GATEWAY_KEY &&
      Number(t) > Date.now() &&
      equal(mac, sign(t))
    );
    if (op === "session") return send({ family });
    if (post && op === "login") {
      if (!process.env.FAMILY_PASSCODE || !process.env.GATEWAY_KEY) fail(503);
      const ip =
        req.headers["x-vercel-forwarded-for"] ||
        req.headers["x-forwarded-for"] ||
        "local";
      await limit("login" + hash(ip), 12, 600000);
      if (
        typeof b.code !== "string" ||
        !equal(b.code, process.env.FAMILY_PASSCODE)
      )
        fail(401);
      const exp = String(Date.now() + age * 1000);
      res.setHeader(
        "Set-Cookie",
        "gallery=" +
          exp +
          "." +
          sign(exp) +
          "; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=" +
          age,
      );
      return send({ ok: true });
    }
    const pub = !post && ["public", "sharedMedia"].includes(op);
    if (!pub && !family) fail(401);
    if (!post && op === "list") return send(await db("list"));
    if (!post && op === "library") return send(await lib.library());
    if (post && op === "uploadPhoto") {
      if (
        typeof b.image !== "string" ||
        b.image.length > 1200000 ||
        !/^data:image\/jpeg;base64,\/9j\/[\w+/=]+$/.test(b.image)
      )
        fail(400);
      await limit("photos", 180);
      return send(
        await db("uploadPhoto", {
          key: hash(b.image),
          data: b.image.split(",")[1],
        }),
      );
    }
    if (post && op === "ocr") {
      if (!process.env.DASHSCOPE_API_KEY) fail(503);
      if (
        typeof b.image !== "string" ||
        b.image.length > 3700000 ||
        !/^data:image\/jpeg;base64,[\w+/=]+$/.test(b.image)
      )
        fail(400);
      await limit("ocr", 30);
      return send(await generate("ocr", { image: b.image }));
    }
    if (
      typeof id !== "string" ||
      !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id)
    )
      fail(400);
    if (post && ["save", "link", "revoke", "hide"].includes(op)) {
      if (op === "hide" && b.confirm !== true) fail(400);
      if (
        op === "save" &&
        (!b.p ||
          !Array.isArray(b.p.photos) ||
          b.p.photos.length > 9 ||
          b.p.photos.some(
            (x) => typeof x !== "string" || !/^[a-f0-9]{64}$/.test(x),
          ) ||
          !["title", "author", "body", "genre", "composed_on"].every(
            (k) => typeof b.p[k] === "string",
          ))
      )
        fail(400);
      return send(await db(op, { id, p: b.p }));
    }
    const p = await db(pub ? "public" : "get", { id });
    if (!post && ["public", "get"].includes(op)) {
      const items = await lib.versions(p);
      const versions = pub
        ? items
            .filter((v, i) => items.findIndex((x) => x.kind === v.kind) === i)
            .map(({ kind, key }) => ({ kind, key }))
        : items;
      return send({
        ...p,
        versions,
        ...(!pub
          ? {
              canCompose: Boolean(
                process.env.MINIMAX_API_KEY ||
                (process.env.DASHSCOPE_API_KEY &&
                  process.env.FUN_MUSIC_ENABLED === "1"),
              ),
            }
          : {}),
      });
    }
    if (post && ["generate", "select", "uploadMedia", "idea"].includes(op)) {
      if (p.version !== b.version) fail(409);
      return send(
        await (op === "idea"
          ? lib.idea(p)
          : op === "select"
            ? lib.select(p, b)
            : lib.make(p, b)),
      );
    }
    if (!post && ["media", "sharedMedia"].includes(op)) {
      if (kind === "photo") {
        if (!p.photos.includes(b.key)) fail(404);
        const photo = await db("photo", { key: b.key });
        if (!photo) fail(404);
        res.setHeader("Content-Type", "image/jpeg");
        return res.status(200).send(Buffer.from(photo.jpeg, "base64"));
      }
      const { mime, bytes } =
        kind === "cover"
          ? await cover(kind, p)
          : await lib.media(p, kind, b.key, pub);
      res.setHeader("Content-Type", mime);
      res.setHeader("Accept-Ranges", "bytes");
      const range = req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
      if (range) {
        const start = +range[1],
          end = Math.min(
            range[2] ? +range[2] : bytes.length - 1,
            bytes.length - 1,
          );
        if (start > end) fail(416);
        res.setHeader(
          "Content-Range",
          "bytes " + start + "-" + end + "/" + bytes.length,
        );
        return res.status(206).send(bytes.subarray(start, end + 1));
      }
      if (bytes.length > 3900000) {
        res.writeHead(200);
        res.end(bytes);
        return;
      }
      return res.status(200).send(bytes);
    }
    fail(400);
  } catch (e) {
    res.status(e.status || 502).json({ error: true, provider: e.provider });
  }
};
