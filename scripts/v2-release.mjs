// One release only. No family content, credentials or provider URLs in logs.
import { readFileSync } from "node:fs";
import { db } from "../server/store.cjs";
import generate from "../server/bailian.cjs";
import { make, idea } from "../server/library.cjs";
export async function verify() {
  await db("limit", { key: "release-check-dec12-v2", limit: 1 });
  const p = {
    id: "release-check-dec12",
    title: "雨后的河边",
    author: "",
    body: "雨停了，我们沿着河走，\n你把伞上的水珠抖了抖。\n桥那头，晚霞刚好落下来，\n我拍下了你和半条河。",
  };
  async function run(kind, fn) {
    try {
      const result = await fn();
      console.info("gallery-v2", kind, result);
    } catch (e) {
      console.info(
        "gallery-v2",
        kind,
        "failed",
        Number(e.provider || e.status) || 0,
        /^[a-zA-Z0-9_.-]{1,55}$/.test(e.code) ? e.code : "unknown",
      );
    }
  }
  await Promise.all([
    run("music", async () => {
      await make(p, {
        kind: "music",
        options: { style: "古琴独奏", mood: "清幽悠远", mode: "纯音乐" },
      });
      return "saved";
    }),
    run("ocr", async () => {
      const j = await generate("ocr", {
        image:
          "data:image/jpeg;base64," +
          readFileSync("scripts/reading-sample.jpg").toString("base64"),
      });
      return j.text.includes(p.title) && j.text.includes("雨停");
    }),
    run("tts", async () => {
      const b = { kind: "voice", options: { voice: 0 } };
      await make(p, b);
      return (await make(p, b)).cached ? "audio cached" : "miss";
    }),
    run("art", async () => {
      await idea(p);
      await make(p, { kind: "art", options: { ratio: 1 } });
      return "saved";
    }),
  ]);
}
