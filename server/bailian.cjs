const multi = "/api/v1/services/aigc/multimodal-generation/generation";
async function call(path, body) {
  const r = await fetch("https://dashscope.aliyuncs.com" + path, {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(65000),
    headers: {
      Authorization: "Bearer " + process.env.DASHSCOPE_API_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw Error("provider " + r.status);
  return r.json();
}
module.exports = async function generate(kind, p) {
  if (kind === "ocr") {
    const j = await call("/compatible-mode/v1/chat/completions", {
      model: "qwen-vl-ocr-2025-11-20",
      max_tokens: 3000,
      messages: [
        {
          role: "user",
          content: [
            { type: "image_url", image_url: { url: p.image } },
            {
              type: "text",
              text: "逐字识别图片中的全部文字，保留原文、标点、换行和繁简，不改写，不纠错，不解释，只输出原文。",
            },
          ],
        },
      ],
    });
    const text = j.choices[0].message.content;
    if (!text || j.choices[0].finish_reason === "length") throw Error("ocr");
    return { text };
  }
  const voice = kind === "voice";
  const j = await call(
    multi,
    voice
      ? {
          model: "qwen3-tts-flash",
          input: {
            voice: "Cherry",
            language_type: "Chinese",
            text: [p.title, p.author, p.body].filter(Boolean).join("。\n"),
          },
        }
      : {
          model: "z-image-turbo",
          input: {
            messages: [
              {
                role: "user",
                content: [
                  {
                    text:
                      "中国传统水墨淡彩山水画，细腻宣纸肌理，远近层次，大片云雾留白，画面不要文字、印章和题款。描绘以下诗词的意境：" +
                      p.title +
                      "\n" +
                      p.body.slice(0, 550),
                  },
                ],
              },
            ],
          },
          parameters: { size: "1024*768", prompt_extend: false, n: 1 },
        },
  );
  const url = new URL(
    voice
      ? j.output.audio.url
      : j.output.choices[0].message.content.find((c) => c.image).image,
  );
  if (url.protocol !== "https:" || !url.hostname.endsWith(".aliyuncs.com"))
    throw Error("media");
  const r = await fetch(url, {
    redirect: "error",
    signal: AbortSignal.timeout(20000),
  });
  if (!r.ok) throw Error("media");
  const bytes = Buffer.from(await r.arrayBuffer());
  if (!bytes.length || bytes.length > 12000000) throw Error("size");
  return {
    mime: voice ? "audio/wav" : "image/png",
    data: bytes.toString("base64"),
  };
};
