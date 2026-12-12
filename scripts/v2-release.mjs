// One release only. No family content, credentials or provider URLs in logs.

import { db } from "../server/store.cjs";

import { make } from "../server/library.cjs";
export async function verify() {
  await db("limit", { key: "release-dec12-audio-stream", limit: 1 });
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
  await run("stream", async () => {
    const b = { kind: "voice", options: { voice: 0, tone: "清幽淡然" } };
    await make(p, b);
    return (await make(p, b)).cached ? "audio cached" : "miss";
  });
}
