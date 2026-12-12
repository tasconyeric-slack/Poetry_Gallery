import { DatabaseSync } from "node:sqlite";
import { createServer } from "node:http";
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from "node:fs";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import worker from "../worker/family.mjs";
import handler from "../api/family.js";
const db = new DatabaseSync(":memory:");
for (const file of readdirSync("worker/migrations"))
  db.exec(readFileSync("worker/migrations/" + file, "utf8"));
const DB = {
  prepare(sql) {
    let args = [];
    const query = {
      bind(...v) {
        args = v;
        return query;
      },
      first: () => db.prepare(sql).get(...args) || null,
      all: () => ({ results: db.prepare(sql).all(...args) }),
      run: () => ({ meta: db.prepare(sql).run(...args) }),
    };
    return query;
  },
  batch: (qs) => qs.map((q) => q.run()),
};
process.env.GATEWAY_KEY = crypto.randomUUID();
process.env.FAMILY_PASSCODE = crypto.randomUUID();
process.env.DASHSCOPE_API_KEY = crypto.randomUUID();
const raw =
  "《静夜思》\n唐·李白\n床前明月光，\n疑是地上霜。\n举头望明月，\n低头思故乡。";
const calls = {};
global.fetch = async (url, init) => {
  if (String(url).includes("workers.dev"))
    return worker.fetch(new Request(url, init), {
      DB,
      GATEWAY_KEY: process.env.GATEWAY_KEY,
    });
  if (String(url).includes("oss.aliyuncs.com"))
    return new Response(readFileSync("scripts/poem.jpg"));
  const { model } = JSON.parse(init.body);
  calls[model] = (calls[model] || 0) + 1;
  const src = "https://oss.aliyuncs.com/x";
  return Response.json({
    choices: [{ message: { content: raw } }],
    output: {
      audio: { url: src },
      choices: [{ message: { content: [{ image: src }] } }],
    },
  });
};
const server = createServer(async (req, res) => {
  const { pathname, searchParams } = new URL(req.url, "http://localhost");
  if (pathname === "/api/family") {
    let data = "";
    req.setEncoding("utf8");
    for await (const chunk of req) data += chunk;
    req.body = data ? JSON.parse(data) : null;
    req.query = Object.fromEntries(searchParams);
    res.status = (s) => {
      res.statusCode = s;
      return res;
    };
    res.send = (b) => res.end(b);
    res.json = (v) => {
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify(v));
    };
    return handler(req, res);
  }
  const path = /^\/(gallery\.(js|css)|fonts\/[\w.-]+)$/.test(pathname)
    ? pathname
    : "/index.html";
  res.setHeader(
    "content-type",
    {
      js: "text/javascript",
      css: "text/css",
      html: "text/html; charset=utf-8",
      woff2: "font/woff2",
    }[path.split(".").pop()] || "application/octet-stream",
  );
  res.end(readFileSync("dist" + path));
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const host = "http://127.0.0.1:" + server.address().port;
const browser = await chromium.launch();
mkdirSync(".qa/family", { recursive: true });
try {
  for (const width of [375, 1280, 430]) {
    const page = await browser.newPage({
      viewport: { width, height: width === 1280 ? 900 : 812 },
    });
    page.setDefaultTimeout(6500);
    page.on("pageerror", (e) => console.log(e.message));
    const shot = async (name) => {
      await page.evaluate(() => document.fonts.ready);
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      await page.screenshot({
        path: ".qa/family/" + width + "-" + name + ".png",
        fullPage: true,
      });
    };
    const click = (s) => page.click("#" + s),
      get = (s) => page.locator("#" + s);
    await page.goto(host);
    await get("code").waitFor();
    await shot("login");
    assert.equal(
      (await page.request.get(host + "/api/family?op=list")).status(),
      401,
    );
    await get("code").fill(process.env.FAMILY_PASSCODE);
    await page.click("button");
    await click("new");
    await get("body").waitFor();
    await shot("write");
    await page.setInputFiles("#file", ".qa/family/" + width + "-write.png");
    await page.check("#check input");
    assert.equal(await get("author").inputValue(), "李白");
    await click("save");
    await get("edit").waitFor();
    assert.equal(
      await page.textContent("article pre"),
      raw.split("\n").slice(2).join("\n"),
    );
    await click("edit");
    await get("title").fill("静夜思");
    await get("genre").selectOption("五言");
    await click("save");
    await get("edit").waitFor();
    await shot("read");
    const id = page.url().split("/").pop();
    await click("share");
    await page.waitForSelector("dialog[open] img");
    await shot("share");
    writeFileSync(
      ".qa/family/" + width + "-card.jpg",
      Buffer.from(
        (await page.getAttribute("dialog img", "src")).split(",")[1],
        "base64",
      ),
    );
    await click("copy");
    await get("revoke").waitFor();
    const link = db
      .prepare("SELECT link FROM family_access WHERE poem_id=?")
      .get(id).link;
    const guest = await browser.newPage();
    await guest.goto(host + "/share/" + link);
    await guest.waitForSelector("article");
    assert.equal(await guest.locator("#edit").count(), 0);
    await click("close");
    await page.click(".top a");
    await get("new").waitFor();
    await shot("home");
    await page.fill(".search input", "望明月");
    await page.click("section a");
    await get("edit").waitFor();
    for (const kind of ["voice", "art"]) {
      const args = { op: "generate", kind, id, version: 2 };
      const post = async (ctx) => {
        const [status, value] = await ctx.evaluate(async (args) => {
          const r = await fetch("/api/family", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(args),
          });
          return [r.status, await r.json()];
        }, args);
        return { status: () => status, json: () => value };
      };
      assert.equal((await post(guest)).status(), 401);
      assert.equal((await post(page)).status(), 200);
      assert.equal((await (await post(page)).json()).cached, true);
      assert.equal(
        (
          await guest.request.get(
            host + "/api/family?op=sharedMedia&kind=" + kind + "&id=" + link,
          )
        ).status(),
        200,
      );
    }
    await click("edit");
    page.once("dialog", (d) => d.accept());
    await click("hide");
    await get("new").waitFor();
    assert.equal(
      (
        await guest.request.get(host + "/api/family?op=public&id=" + link)
      ).status(),
      404,
    );
    await guest.close();
    await page.close();
    console.log("OK", width);
  }
  assert.equal(calls["qwen3-tts-flash"], 1);
  assert.equal(calls["z-image-turbo"], 1);
  console.log(calls);
} finally {
  await browser.close();
  server.close();
}
