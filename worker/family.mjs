import legacy from "./index.js";
const reply = (data, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
const bad = (status = 400) => reply({ error: status }, status);
async function family(req, env) {
  const a = req.headers.get("authorization");
  if (!env.GATEWAY_KEY || !a || req.method !== "POST") return bad(403);
  const hash = async (s) =>
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)),
    );
  const left = await hash(a),
    right = await hash("Bearer " + env.GATEWAY_KEY);
  if (left.reduce((d, x, i) => d | (x ^ right[i]), 0)) return bad(403);
  const { op, id, key, p, lease, part, data, mime, parts, limit } =
    await req.json();
  const q = (sql, ...args) =>
    args.length ? env.DB.prepare(sql).bind(...args) : env.DB.prepare(sql);
  const run = async (...args) => (await q(...args).run()).meta.changes;
  const first = (...args) => q(...args).first();
  const result = (n) => (n ? reply({ ok: true }) : bad(409));
  const active =
    " FROM poems p LEFT JOIN family_access f ON p.id=f.poem_id WHERE COALESCE(f.hidden,0)=0";
  switch (op) {
    case "ping":
      return reply({ ready: true });
    case "limit":
      return (await run(
        "INSERT INTO family_limits VALUES(?,1) ON CONFLICT(bucket) DO UPDATE SET used=used+1 WHERE used<?",
        key,
        limit,
      ))
        ? reply({ ok: true })
        : bad(429);
    case "photo":
      return reply(
        await first("SELECT jpeg FROM family_photos WHERE digest=?", key),
      );
    case "uploadPhoto":
      await run("INSERT OR IGNORE INTO family_photos VALUES(?,?)", key, data);
      return reply({ key });
    case "list":
      return reply({
        poems: (
          await q(
            "SELECT p.*,f.link,(SELECT photos FROM family_albums WHERE poem_id=p.id AND version<=p.version ORDER BY version DESC LIMIT 1) AS album" +
              active +
              " ORDER BY updated_at DESC",
          ).all()
        ).results,
      });
    case "get":
    case "public": {
      const row =
        op === "get"
          ? await first("SELECT p.*,f.link" + active + " AND p.id=?", id)
          : await first(
              "SELECT p.version,p.id,title,author,body,genre,composed_on,cover_id" +
                active +
                " AND ((p.status='published' AND p.id=?) OR f.link=?)",
              id,
              id,
            );
      if (!row) return bad(404);
      const album = await first(
        "SELECT photos FROM family_albums WHERE poem_id=? AND version<=? ORDER BY version DESC LIMIT 1",
        row.id,
        row.version,
      );
      row.photos = JSON.parse(album?.photos || "[]");
      if (op === "public") delete row.version;
      return reply(row);
    }
    case "cover":
      return reply(
        await first("SELECT media_type,base64 FROM covers WHERE id=?", id),
      );
    case "save": {
      if (p.note === undefined)
        p.note =
          (await first("SELECT note FROM poems WHERE id=?", id))?.note || "";
      if (
        typeof p.note !== "string" ||
        p.note.length > 5000 ||
        !p.title.trim() ||
        p.title.length > 120 ||
        p.author.length > 120 ||
        !p.body.trim() ||
        p.body.length > 30000 ||
        !["五言", "七言", "词", "其他"].includes(p.genre) ||
        p.composed_on.length > 40
      )
        return bad();
      const now = new Date().toISOString();
      const args = [
        p.title,
        p.author,
        p.body,
        p.genre,
        p.composed_on,
        p.note,
        now,
        id,
      ];
      const photos = JSON.stringify(p.photos || []);
      const version = p.version || 0;
      const record = q(
        "INSERT INTO family_albums(poem_id,version,photos) SELECT ?,?,? WHERE COALESCE((SELECT version FROM poems WHERE id=?),0)=? AND NOT EXISTS(SELECT 1 FROM family_access WHERE poem_id=? AND hidden=1)",
        id,
        version + 1,
        photos,
        id,
        version,
        id,
      );
      const change = p.version
        ? q(
            "UPDATE poems SET title=?,author=?,body=?,genre=?,composed_on=?,note=?,updated_at=?,version=version+1 WHERE id=? AND version=? AND NOT EXISTS(SELECT 1 FROM family_access WHERE poem_id=poems.id AND hidden=1)",
            ...args,
            p.version,
          )
        : q(
            "INSERT INTO poems(title,author,body,genre,composed_on,note,updated_at,id,created_at,status) VALUES(?,?,?,?,?,?,?,?,?,'draft') ON CONFLICT(id) DO NOTHING",
            ...args,
            now,
          );
      const [, saved] = await env.DB.batch([record, change]);
      if (saved.meta.changes) return result(1);
      if (version) return bad(409);
      const existing = await first("SELECT * FROM poems WHERE id=?", id);
      return result(
        existing?.version === 1 &&
          ["title", "author", "body", "genre", "composed_on", "note"].every(
            (k) => (existing[k] || "") === p[k],
          ),
      );
    }
    case "link": {
      await run(
        "INSERT INTO family_access(poem_id,link) SELECT id,? FROM poems WHERE id=? AND version=? ON CONFLICT(poem_id) DO UPDATE SET link=coalesce(link,excluded.link) WHERE hidden=0",
        crypto.randomUUID(),
        id,
        p.version,
      );
      const row = await first(
        "SELECT link" + active + " AND p.id=? AND p.version=?",
        id,
        p.version,
      );
      return row?.link ? reply(row) : bad(409);
    }
    case "hide":
    case "revoke": {
      const [r] = await env.DB.batch([
        q(
          "INSERT INTO family_access(poem_id,hidden) SELECT id,? FROM poems WHERE id=? AND version=? ON CONFLICT(poem_id) DO UPDATE SET link=NULL,hidden=excluded.hidden",
          Number(op === "hide"),
          id,
          p.version,
        ),
        q(
          "UPDATE poems SET status='draft',published_at=NULL,version=version+1,updated_at=? WHERE id=? AND version=?",
          new Date().toISOString(),
          id,
          p.version,
        ),
      ]);
      return result(r.meta.changes);
    }
    case "asset":
      return reply(
        await first(
          "SELECT mime,parts,lease FROM family_assets WHERE key=? AND parts IS NOT NULL",
          key,
        ),
      );
    case "read":
      return reply({
        rows: (
          await q(
            "SELECT data FROM family_chunks WHERE key=? AND lease=? ORDER BY part",
            key,
            lease,
          ).all()
        ).results,
      });
    case "claim": {
      const now = Date.now();
      return result(
        await run(
          "INSERT INTO family_assets(key,lease,until_ms) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET lease=excluded.lease,until_ms=excluded.until_ms WHERE parts IS NULL AND until_ms<?",
          key,
          lease,
          now + 180000,
          now,
        ),
      );
    }
    case "chunk":
      return result(
        await run(
          "INSERT OR REPLACE INTO family_chunks VALUES(?,?,?,?)",
          key,
          lease,
          part,
          data,
        ),
      );
    case "finish":
      return result(
        await run(
          "UPDATE family_assets SET mime=?,parts=? WHERE key=? AND lease=? AND (SELECT count(*) FROM family_chunks WHERE key=? AND lease=?)=?",
          mime,
          parts,
          key,
          lease,
          key,
          lease,
          parts,
        ),
      );
    default:
      return bad();
  }
}
export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (url.pathname != "/family") {
      const res = await legacy.fetch(req, env, ctx);
      if (
        !res.ok ||
        !["list", "detail", "collection-detail"].includes(
          url.searchParams.get("op") || "list",
        )
      )
        return res;
      const payload = await res.json();
      for (const poem of payload.poems || []) delete poem.note;
      if (payload.poem) delete payload.poem.note;
      return Response.json(payload, { headers: res.headers });
    }
    try {
      return await family(req, env);
    } catch {
      return bad(500);
    }
  },
};
