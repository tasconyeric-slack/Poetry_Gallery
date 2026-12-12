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
  "雨后散步\n雨停了，我们沿着河走，\n你把伞上的水珠抖了抖。\n桥那头，晚霞刚好落下来，\n我拍下了你和半条河。";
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
  if (model === "qwen-flash")
    return Response.json({
      choices: [
        {
          message: {
            content: JSON.stringify({
              title: 0,
              author: -1,
              scene: "小桥流水，暮色，远景留白",
            }),
          },
        },
      ],
    });
  if (model.startsWith("qwen-audio-3.1-tts-")) {
    assert.equal(init.headers["X-DashScope-SSE"], "enable");
    const bytes = readFileSync("src/tune1.mp3").subarray(0, 50000);
    return new Response(
      [bytes.subarray(0, 4000), bytes.subarray(4000)]
        .map(
          (b, i) =>
            "data:" +
            JSON.stringify({
              output: {
                audio: { data: b.toString("base64") },
                finish_reason: i ? "stop" : "null",
              },
            }),
        )
        .join("\n"),
    );
  }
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
  const path = /^\/(tune[0-2]\.mp3|gallery\.(js|css)|fonts\/[\w.-]+)$/.test(
    pathname,
  )
    ? pathname
    : "/index.html";
  res.setHeader(
    "content-type",
    {
      mp3: "audio/mpeg",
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
      isMobile: width < 700,
      hasTouch: width < 700,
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
    await get("new").waitFor();
    const session = (await page.context().cookies()).find(
      (c) => c.name === "gallery",
    );
    assert(
      session.httpOnly &&
        session.secure &&
        session.expires > Date.now() / 1000 + 180 * 86400,
    );
    await page.reload();
    await click("new");
    await get("body").waitFor();
    await shot("write");
    await page.setInputFiles("#file", ".qa/family/" + width + "-write.png");
    await page.check("#check input");
    assert.equal(await get("title").inputValue(), "雨后散步");
    await page.setInputFiles("#photos", [
      "scripts/poem.jpg",
      ".qa/family/" + width + "-write.png",
    ]);
    await page.waitForSelector("#album img:nth-child(1)");
    await page.waitForFunction(
      () => document.querySelectorAll("#album img").length === 2,
    );
    await get("note").fill("傍晚，在桥边");
    await shot("album");
    await click("save");
    await get("edit").waitFor();
    assert.equal(
      await page.textContent("article pre"),
      raw.split("\n").slice(1).join("\n"),
    );
    await click("edit");
    await get("title").fill("雨后的河边");
    await click("save");
    await get("edit").waitFor();
    assert.equal(await page.textContent("aside pre"), "傍晚，在桥边");
    await shot("read");
    await click("more");
    await page.selectOption("#script", "1");
    await page.waitForFunction(() =>
      document.querySelector("h2").textContent.includes("後"),
    );
    await page.selectOption("#script", "0");
    await page.selectOption("#font", "1");
    await click("more");
    for (const n of [2, 3, 4]) {
      await page.selectOption("#layout", String(n));
      await shot("style" + n);
    }
    await click("more");
    await page.selectOption("#font", "0");
    await click("more");

    await page.selectOption("#layout", "1");
    await shot("vertical");
    await click("share");
    await page.waitForSelector("dialog[open] img");
    writeFileSync(
      ".qa/family/" + width + "-vcard.jpg",
      Buffer.from(
        (await page.getAttribute("dialog img", "src")).split(",")[1],
        "base64",
      ),
    );
    await click("mv");
    await page.waitForSelector(".video-studio[open] #video-canvas");
    await click("video-close");
    await page.selectOption("#layout", "0");
    await click("adjust");
    await shot("styles");
    for (const tab of ["art", "voice", "music"]) {
      await page.click('[data-tab="' + tab + '"]');
      if (tab === "music") await page.waitForSelector("#library button");
      await page
        .locator("#panel")
        .screenshot({ path: ".qa/family/" + width + "-" + tab + "-panel.png" });
    }
    await click("collapse");
    await click("music");
    await page.waitForSelector("#library button");
    await page.waitForFunction(
      () => document.querySelector("#tracks audio")?.currentTime > 0,
    );
    await page.fill("#volume", "0.31");
    assert.equal(await page.textContent("output"), "31%");
    await click("collapse");
    await click("music");
    assert.equal(await page.locator("#memories img").count(), 2);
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
    assert.equal(await guest.locator("aside").count(), 0);
    assert.equal(
      (
        await (
          await guest.request.get(host + "/api/family?op=public&id=" + link)
        ).json()
      ).note,
      undefined,
    );
    await guest.waitForFunction(
      () =>
        document.querySelectorAll("#memories img").length === 2 &&
        [...document.querySelectorAll("#memories img")].every(
          (img) => img.naturalWidth > 0,
        ),
    );
    await click("close");
    await page.click(".top a");
    await get("new").waitFor();
    await shot("home");
    await page.fill(".search input", "伞上的水珠");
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
    await page.reload();
    await get("edit").waitFor();
    await click("adjust");
    await page.click('[data-tab="voice"]');
    await page.setInputFiles("#material", "src/tune2.mp3");
    await page.waitForFunction(
      () => document.querySelectorAll("#versions option").length === 2,
    );
    await page.waitForFunction(() =>
      [...document.querySelectorAll("#tracks audio")].every(
        (a) => a.currentTime > 0,
      ),
    );
    await page.selectOption("#versions", { index: 1 });
    await page.waitForFunction(
      () => document.querySelector("#versions").selectedIndex === 0,
    );
    await page.click('[data-tab="music"]');
    await page.setInputFiles("#material", "src/tune0.mp3");
    await page.waitForSelector("#library button:nth-of-type(4)");
    await guest.reload();
    await guest.waitForSelector("#voice");
    await guest.click("#music");
    await guest.waitForFunction(() =>
      [...document.querySelectorAll("#tracks audio")].some(
        (a) => a.currentTime > 0,
      ),
    );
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
    await click("new");
    await get("title").fill("晚归");
    await get("body").fill("  灯亮了。\n");
    await click("save");
    await get("edit").waitFor();
    assert.equal(await page.textContent("article pre"), "  灯亮了。\n");
    await click("adjust");
    await page.click('[data-tab="music"]');
    await page.click("#library button:nth-of-type(4)");
    await page.waitForFunction(
      () => document.querySelector("#tracks audio")?.currentTime > 0,
    );
    await page.reload();
    await page.waitForSelector("#tracks audio");
    await page.click(".top a");
    await click("new");
    await get("body").evaluate((el, raw) => {
      const data = new DataTransfer();
      data.setData("text/plain", raw);
      el.dispatchEvent(
        new ClipboardEvent("paste", { clipboardData: data, cancelable: true }),
      );
    }, raw);
    assert.equal(await get("title").inputValue(), "雨后散步");
    await click("undo");
    assert.equal(await get("body").inputValue(), raw);
    await guest.close();
    await page.close();
    console.log("OK", width);
  }
  assert.equal(calls["qwen-audio-3.1-tts-plus"], 1);
  assert.equal(calls["z-image-turbo"], 1);

  console.log(calls);
  const generate = (await import("../server/bailian.cjs")).default;
  const p = { body: "不改一字，\n\n保留诗行。", title: "原作", author: "作者" };
  const sent = [];
  process.env.MINIMAX_API_KEY = crypto.randomUUID();
  global.fetch = async (url, init) => {
    const body = JSON.parse(init.body);
    sent.push(body);
    if (body.model === "music-2.6")
      return Response.json({ data: { audio: "494433" } });
    if (body.model === "z-image-turbo")
      return Response.json({
        output: {
          choices: [
            { message: { content: [{ image: "https://oss.aliyuncs.com/p" }] } },
          ],
        },
      });
    return new Response(
      "data:" +
        JSON.stringify({
          output: {
            audio: { data: Buffer.alloc(128).toString("base64") },
            finish_reason: "stop",
          },
        }),
    );
  };
  for (const mode of ["诗词歌曲", "纯音乐"]) {
    await generate("music", p, { mode, style: "竹笛", extra: "平静" });
    const req = sent.at(-1);
    assert.equal(req.lyrics_optimizer, false);
    assert.equal(req.is_instrumental, mode === "纯音乐");
    assert.equal(req.lyrics, mode === "纯音乐" ? undefined : p.body);
    assert(!req.prompt.includes(p.body));
  }
  const voices = new Set();
  for (let voice = 0; voice < 6; voice++) {
    await generate("voice", p, {
      voice,
      speed: 0.85,
      pronounce: "重读 chóng",
      extra: "缓缓收尾",
    });
    const { input } = sent.at(-1);
    assert(input.text.endsWith(p.body));
    assert(!input.text.includes("缓缓收尾"));
    assert(input.instruction.includes("重读 chóng"));
    assert.equal(input.rate, 0.85);
    voices.add(input.voice);
  }
  assert.equal(voices.size, 6);
  const upstream = global.fetch;
  global.fetch = (url, init) =>
    init?.body
      ? upstream(url, init)
      : new Response(readFileSync("scripts/poem.jpg"));
  for (const ratio of [0, 1, 2]) {
    await generate("art", p, { ratio, style: "宋画", scene: "云海，清晨" });
    const req = sent.at(-1);
    assert.equal(
      req.parameters.size,
      ["720*1280", "1024*1024", "1280*720"][ratio],
    );
    const prompt = req.input.messages[0].content[0].text;
    assert(
      prompt.includes("云海") &&
        prompt.includes("严禁") &&
        !prompt.includes("不改一字"),
    );
  }
  console.log("Provider request checks OK");
} finally {
  await browser.close();
  server.close();
}
