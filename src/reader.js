import { Converter } from "opencc-js";
import "@fontsource/lxgw-wenkai-tc/400.css";
const layouts = ["现代横排", "古籍竖排", "图文诗笺", "诗集书页", "墨色夜读"];
let converters = {};
function lines(p) {
  if (p.genre === "词")
    return p.body.includes("\n\n") ? p.body : p.body.replace(/\n/g, "\n\n");
  const n = p.genre === "五言" ? 5 : p.genre === "七言" ? 7 : 0;
  if (!n) return p.body;
  return p.body
    .split("\n")
    .map((row) => {
      const parts = row.match(
        new RegExp("[^，。！？；、]{" + n + "}[，。！？；、]?", "gu"),
      );
      return parts?.join("") === row ? parts.join("\n") : row;
    })
    .join("\n");
}
export function reader(p, ui) {
  const { $, esc, btn } = ui;
  let r = {
    layout: 0,
    size: 23,
    line: 2,
    gap: 0.05,
    font: 0,
    script: 0,
    paper: 0,
    seal: "诗",
  };
  try {
    Object.assign(r, JSON.parse(localStorage.getItem("reading2")));
  } catch {}
  const options = (name, list) =>
    '<select aria-label="' +
    name +
    '" id="' +
    name +
    '">' +
    list
      .map((s, j) => '<option value="' + j + '">' + s + "</option>")
      .join("") +
    "</select>";
  $("#settings").innerHTML =
    '<div class="tools">' +
    options("layout", layouts) +
    btn("big", "大字") +
    btn("more", "阅读设置") +
    '</div><div id="prefs" class="pair" hidden>' +
    [
      ["font", "字体", ["宋体", "霞鹜文楷"]],
      ["script", "文字", ["原文", "繁體", "简体"]],
      ["paper", "纸色", ["宣纸", "素白", "墨色"]],
      ["size", "字号", 18, 32, 1],
      ["line", "行距", 1.5, 2.6, 0.1],
      ["gap", "字距", 0, 0.3, 0.025],
    ]
      .map(
        ([k, name, a, b, c]) =>
          "<label>" +
          name +
          (b
            ? '<input type="range" id="' +
              k +
              '" min="' +
              a +
              '" max="' +
              b +
              '" step="' +
              c +
              '">'
            : options(k, a)) +
          "</label>",
      )
      .join("") +
    '<label>印章<input id="seal" maxlength="3" placeholder="留空隐藏"></label></div>';
  const article = $("article");
  function paint() {
    const convert = !r.script
      ? (s) => s
      : (converters[r.script] ??= Converter(
          r.script === 1 ? { from: "cn", to: "t" } : { from: "t", to: "cn" },
        ));
    const work = {
      ...p,
      title: convert(p.title),
      body: convert(lines(p)),
      author: convert(p.author || ""),
    };
    const dark = r.layout === 4 || r.paper === 2;
    document.body.classList.toggle("night", dark);
    article.dataset.layout = r.layout;
    article.style.cssText =
      "--size:" +
      r.size +
      "px;--line:" +
      r.line +
      ";--gap:" +
      r.gap +
      "em;--face:" +
      (r.font ? '"LXGW WenKai TC",var(--serif)' : "var(--serif)") +
      ";background-color:" +
      (!dark && r.paper === 1 ? "white" : "transparent");
    article.innerHTML =
      '<div class="folio"><h2>' +
      esc(work.title) +
      "</h2><p>" +
      esc([work.author, p.composed_on].filter(Boolean).join("　")) +
      "</p><pre>" +
      esc(work.body) +
      "</pre>" +
      (r.seal ? "<b>" + esc(r.seal) + "</b>" : "") +
      "</div>";
    $("#big").textContent = r.size >= 28 ? "标准字" : "大字";
    for (const k in r)
      if ($("#" + k) && document.activeElement !== $("#" + k))
        $("#" + k).value = r[k];
    try {
      localStorage.setItem("reading2", JSON.stringify(r));
    } catch {}
    return { ...work, reading: { ...r, dark } };
  }
  $("#settings").oninput = (e) => {
    const k = e.target.id;
    if (k in r) {
      r[k] = k === "seal" ? e.target.value : +e.target.value;
      paint();
    }
  };
  $("#big").onclick = () => {
    r.size = r.size >= 28 ? 23 : 29;
    paint();
  };
  $("#more").onclick = () => ($("#prefs").hidden = !$("#prefs").hidden);
  paint();
  return paint;
}
const art = [
  "写意水墨",
  "宋代院体画",
  "青绿山水",
  "工笔重彩",
  "古典版画",
  "东方意境摄影",
  "淡彩插画",
  "电影级写实",
];
const voice = [
  "沉稳男声",
  "清朗男声",
  "温柔女声",
  "知性女声",
  "苍劲长者",
  "少年音色",
];
const music = [
  "古琴独奏",
  "古筝与箫",
  "江南丝竹",
  "国风管弦",
  "空灵禅意",
  "钢琴轻音乐",
  "史诗国风",
  "自然白噪音",
  "自定义",
];
const groups = {
  art: {
    art: ["画风", art],
    ratio: ["画幅", ["竖版 9:16", "方形 1:1", "横版 16:9"]],
  },
  voice: {
    voice: ["朗诵者", voice],
    tone: [
      "语气",
      ["深情舒缓", "豪放激昂", "悲凉沉郁", "清幽淡然", "轻快自然", "庄重典雅"],
    ],
    pause: ["停顿", ["紧凑", "自然停顿", "长停顿"]],
  },
  music: {
    mode: ["创作方式", ["纯音乐", "诗词歌曲"]],
    music: ["曲风", music],
    mood: [
      "氛围",
      ["清幽悠远", "豪迈壮阔", "婉约思念", "悲凉苍茫", "轻松明快"],
    ],
  },
};
const titles = { art: "配图", voice: "朗诵", music: "配乐" };
export function studio(p, id, pub, ui) {
  const { $, esc, btn, api, post, busy, say, photo, renderIcons } = ui;
  const payload = { id, version: p.version };
  const active = (k) => p.versions.find((v) => v.kind === k);
  const url = (k, v = active(k)) =>
    v?.key.startsWith("tune")
      ? "/" + v.key + ".mp3"
      : "/api/family?" +
        new URLSearchParams({
          op: pub ? "sharedMedia" : "media",
          id,
          kind: k,
          ...(v ? { key: v.key } : {}),
        });
  const prefs = {
    art: 0,
    ratio: 1,
    voice: 0,
    tone: 3,
    pause: 1,
    music: 0,
    mood: 0,
    mode: 0,
    speed: 0.9,
  };
  const panel = $("#panel"),
    player = $("#player");
  let sample,
    gone = false,
    chosen = "",
    musicList,
    context,
    gain;
  const voiceEl = new Audio(),
    bg = new Audio();
  bg.loop = true;
  bg.volume = 0.2;
  function mix() {
    if (!context && window.AudioContext) {
      context = new AudioContext();
      gain = context.createGain();
      gain.gain.value = +$("#volume").value;
      context
        .createMediaElementSource(bg)
        .connect(gain)
        .connect(context.destination);
      bg.volume = 1;
    }
    context?.resume();
  }
  function picture() {
    const frame = $("#picture");
    const imageURL =
      active("art") || p.cover_id
        ? url(active("art") ? "art" : "cover")
        : $("#memories img")?.getAttribute("src");
    const main = $("main");
    if (imageURL)
      main.style.setProperty("--artwork", 'url("' + imageURL + '")');
    else main.style.removeProperty("--artwork");
    frame.innerHTML =
      active("art") || p.cover_id
        ? '<img alt="诗意配图" src="' +
          url(active("art") ? "art" : "cover") +
          '">'
        : "";
  }
  picture();
  player.innerHTML =
    '<div id="tracks"></div><div id="mix" hidden><label>配乐音量 <output>20%</output><input aria-label="配乐音量" id="volume" type="range" min="0" max="1" step=".01" value=".2"></label><label><input type="checkbox" id="loop" checked>循环</label></div>';
  $("#loop").onchange = (e) => (bg.loop = e.target.checked);
  $("#volume").oninput = (e) => {
    const v = +e.target.value;
    if (gain) gain.gain.value = v;
    else bg.volume = v;
    $("output").textContent = Math.round(v * 100) + "%";
  };
  function sync() {
    for (const [k, a] of [
      ["voice", voiceEl],
      ["music", bg],
    ]) {
      if (!active(k)) continue;
      const src = url(k);
      if (a.getAttribute("src") !== src) {
        a.src = src;
        a.preload = "none";
        a.controls = true;
        a.setAttribute("aria-label", titles[k]);
        const label = document.createElement("div");
        label.className = "track";
        label.textContent = titles[k];
        if (!a.isConnected) $("#tracks").append(label);
        if (!a.isConnected) $("#tracks").append(a);
      }
      if (k === "music") $("#mix").hidden = false;
    }
  }
  sync();
  const play = async (a) => {
    try {
      await a.play();
    } catch {
      if (!gone) say("请点播放器的播放键试听");
    }
  };
  bg.onplay = () => {
    if (!gone) mix();
  };
  voiceEl.onplay = () => {
    if (!gone && active("music")) {
      mix();
      play(bg);
    }
  };
  voiceEl.onpause = () => bg.pause();
  voiceEl.onended = () => {
    bg.pause();
    bg.currentTime = 0;
  };
  async function toggle(k) {
    if (k === "art")
      return (
        $("article").dataset.layout === "2" ? $("article") : $("#picture")
      ).scrollIntoView({
        block: "center",
        behavior: "smooth",
      });
    mix();
    const a = k === "voice" ? voiceEl : bg;
    if (a.paused) await play(a);
    else a.pause();
  }
  function labels() {
    for (const k of Object.keys(titles)) {
      const b = $("#" + k);
      if (b && !gone)
        b.lastElementChild.textContent =
          k === "art"
            ? active(k)
              ? "看配图"
              : "配图"
            : k === "voice"
              ? active(k)
                ? voiceEl.paused
                  ? "听朗诵"
                  : "暂停"
                : "朗诵"
              : bg.paused
                ? "配乐"
                : "暂停";
    }
  }
  for (const a of [voiceEl, bg])
    (a.addEventListener("play", labels), a.addEventListener("pause", labels));
  const apply = async (item, k) => {
    if (gone) return;
    say("已保存，可在调整风格中切换");
    p.versions = [item, ...p.versions.filter((v) => v.key !== item.key)];
    if (k === "art") picture();
    sync();
    labels();
    if (chosen === k) show(k);
    if (
      k === "art" ||
      (k === "voice" && voiceEl.paused) ||
      (k === "music" && bg.paused)
    )
      await toggle(k);
  };
  const list = () =>
    (musicList ??= api("library").catch((e) => {
      musicList = null;
      throw e;
    }));
  const choose = async (v) => {
    await post("select", { ...payload, kind: v.kind, key: v.key });
    await apply(v, v.kind);
  };
  let recommended = false,
    touched = new Set();
  const ready = pub
    ? Promise.resolve()
    : post("idea", payload)
        .then((j) => {
          recommended = true;
          for (const k of ["art", "tone", "voice", "music", "mood"])
            if (!touched.has(k)) prefs[k] = j[k];
          if (!gone && chosen) {
            panel
              .querySelectorAll("[data-key]")
              .forEach((b) =>
                b.setAttribute(
                  "aria-pressed",
                  prefs[b.dataset.key] === +b.dataset.n,
                ),
              );
            $(".choices").textContent = "已按诗意预选，可自行调整";
          }
        })
        .catch(() => {});
  async function create(k, fresh = false, preview = false) {
    await ready;
    if (gone) return;
    const opts = {
      style: groups[k][k][1][prefs[k]],
      extra: prefs[k + "Extra"] || "",
      speed: prefs.speed,
      pronounce: prefs.pronounce,
      voice: prefs.voice,
      ratio: prefs.ratio,
      preview,
    };
    for (const name of ["tone", "pause", "mode", "mood"])
      opts[name] = (groups.voice[name] || groups.music[name])[1][prefs[name]];
    try {
      const result = await post("generate", {
        ...payload,
        kind: k,
        options: opts,
        fresh,
      });
      if (gone) return;
      if (preview) {
        sample?.pause();
        const audio = (sample = new Audio(result.sample));
        audio.controls = true;
        $("#preview")?.replaceChildren(audio);
        await play(audio);
        return;
      }
      if (k === "music") musicList = null;
      await apply(result.item, k);
    } catch (e) {
      if (gone) return;
      if (k === "music") {
        show(k);
        say("云端作曲未开通或暂不可用，请选曲库或上传音乐");
        return;
      }
      if (k === "voice" && window.speechSynthesis) {
        show(k);
        say("云端朗诵暂不可用，可选设备朗读或上传录音");
        return;
      }
      throw e;
    }
  }
  function show(k) {
    sample?.pause();
    chosen = k;
    panel.hidden = false;
    const v = p.versions.filter((x) => x.kind === k);
    const set = (key, [name, values]) =>
      "<fieldset><legend>" +
      name +
      "</legend>" +
      values
        .map(
          (s, n) =>
            '<button type="button" data-key="' +
            key +
            '" data-n="' +
            n +
            '" aria-pressed="' +
            (prefs[key] === n) +
            '">' +
            s +
            "</button>",
        )
        .join("") +
      "</fieldset>";
    const input = (key, name) =>
      "<label>" +
      name +
      '<input maxlength="300" data-field="' +
      key +
      '" value="' +
      esc(prefs[key]) +
      '"></label>';
    panel.innerHTML =
      '<div class="tabs">' +
      Object.keys(titles)
        .map(
          (x) =>
            '<button data-tab="' +
            x +
            '" aria-pressed="' +
            (k === x) +
            '">' +
            titles[x] +
            "</button>",
        )
        .join("") +
      btn("collapse", "收起") +
      '</div><div class="choices">' +
      (recommended ? "已按诗意预选，可自行调整" : "可自由选择风格") +
      "</div>" +
      (k === "music" ? '<div id="library">正在翻开曲库…</div>' : "") +
      (v.length && k !== "music"
        ? '<label>已保存版本<select id="versions">' +
          v
            .map(
              (x, i) =>
                '<option value="' +
                i +
                '">第 ' +
                (v.length - i) +
                " 版　" +
                esc(x.name) +
                "</option>",
            )
            .join("") +
          "</select></label>"
        : "") +
      btn(
        "upload",
        "上传" + { voice: "本人录音", music: "本地音乐", art: "自己的图片" }[k],
      ) +
      '<input id="material" hidden type="file" accept="' +
      (k === "art" ? "image/*" : "audio/*") +
      '">' +
      Object.entries(groups[k])
        .map(([key, g]) => set(key, g))
        .join("") +
      (k === "voice"
        ? '<label>语速 <span id="rate">' +
          prefs.speed +
          '×</span><input data-field="speed" type="range" min=".8" max="1.2" step=".05" value="' +
          prefs.speed +
          '"></label>' +
          input("pronounce", "读音纠正（如 重山的重读 chóng）")
        : "") +
      input(k + "Extra", "补充" + titles[k] + "要求（选填）") +
      (k === "voice"
        ? '<div class="pair">' +
          btn("sample", "试听前段") +
          btn("device", "设备朗读") +
          '</div><div id="preview"></div>'
        : "") +
      btn("make", "生成" + titles[k], "", "red") +
      (v.length ? btn("fresh", "重新生成新版本") : "");
    if (k === "music" && !p.canCompose) {
      $("#make").textContent = "云端作曲暂未开通";
      $("#make").disabled = true;
      if ($("#fresh")) $("#fresh").hidden = true;
      $("#library").insertAdjacentHTML(
        "beforebegin",
        "<p>云端作曲暂未开通。可直接选曲或上传音乐。</p>",
      );
    }
    $("#collapse").onclick = () => {
      sample?.pause();
      panel.hidden = true;
      chosen = "";
    };
    panel
      .querySelectorAll("[data-tab]")
      .forEach((b) => (b.onclick = () => show(b.dataset.tab)));
    panel.querySelectorAll("[data-key]").forEach(
      (b) =>
        (b.onclick = () => {
          const key = b.dataset.key;
          touched.add(key);
          prefs[key] = +b.dataset.n;
          b.parentElement
            .querySelectorAll("button")
            .forEach((x) => x.setAttribute("aria-pressed", x === b));
        }),
    );
    panel.oninput = (e) => {
      let key = e.target.dataset.field;
      if (key) prefs[key] = e.target.value;
      if (key === "speed") $("#rate").textContent = prefs.speed + "×";
    };
    if (k === "art") {
      const styleCards = panel.querySelectorAll("button[data-key=art]");
      styleCards.forEach((card, n) => {
        const stamp = document.createElement("span");
        stamp.className = "swatch";
        stamp.setAttribute("aria-hidden", "true");
        stamp.style.backgroundPosition =
          (n % 4) * 31 + "% " + (n > 3 ? "72%" : "48%");
        card.prepend(stamp);
      });
    }
    if ($("#versions"))
      $("#versions").onchange = (e) =>
        busy(e.target, () => choose(v[e.target.value]));
    if (k === "music")
      list()
        .then((items) => {
          if (gone || chosen !== k) return;
          $("#library").innerHTML =
            "<strong>我的曲库 · 点选即保存</strong>" +
            items
              .map(
                (x, i) =>
                  '<button aria-pressed="' +
                  (active(k)?.key === x.key) +
                  '">' +
                  (i < 3 ? "♫ " : "第 " + (items.length - i) + " 首　") +
                  esc(x.name) +
                  "</button>",
              )
              .join("");
          panel.querySelectorAll("#library button").forEach(
            (b, i) =>
              (b.onclick = () => {
                mix();
                busy(b, () => choose(items[i]));
              }),
          );
        })
        .catch(() => say("暂时无法打开曲库"));
    for (const key of ["make", "fresh", "sample"])
      if ($("#" + key))
        $("#" + key).onclick = (e) => {
          mix();
          busy(
            e.currentTarget,
            () => create(k, key === "fresh", key === "sample"),
            "正在制作…",
          );
        };
    if ($("#device"))
      $("#device").onclick = () => {
        if (!window.speechSynthesis) return say("此设备暂不支持朗读");
        speechSynthesis.cancel();
        const a = new SpeechSynthesisUtterance(p.body);
        a.lang = "zh-CN";
        a.rate = +prefs.speed;
        speechSynthesis.speak(a);
      };
    $("#upload").onclick = () => $("#material").click();
    $("#material").onchange = (e) => {
      const f = e.target.files[0];
      if (!f) return;
      mix();
      busy(
        $("#upload"),
        async () => {
          if (k !== "art" && f.size > 3150000)
            throw Error("请选择 3 MB 以内的 MP3、M4A 或 WAV");
          const data =
            k === "art"
              ? await photo(f)
              : await new Promise((resolve, reject) => {
                  const r = new FileReader();
                  r.onload = () => resolve(r.result);
                  r.onerror = reject;
                  r.readAsDataURL(f);
                });
          const { item } = await post("uploadMedia", {
            ...payload,
            kind: k,
            name: f.name,
            data,
          });
          musicList = null;
          await apply(item, k);
        },
        "正在保存…",
      );
    };
  }
  for (const k of Object.keys(titles)) {
    const b = $("#" + k);
    if (b)
      b.onclick = () =>
        busy(
          b,
          async () => {
            if (k !== "art") mix();
            if (!active(k))
              say(
                k === "art"
                  ? "正在描绘诗意…"
                  : k === "voice"
                    ? "正在准备朗诵…"
                    : "正在选曲…",
              );
            if (active(k)) return toggle(k);
            if (k === "music") {
              await ready;
              const items = await list();
              await choose(items[prefs.music % 3]);
              show(k);
              return;
            }
            await create(k);
          },
          "制作中…",
        );
  }
  if (!pub)
    $("#adjust").onclick = () => {
      show("art");
      panel.scrollIntoView({ block: "start", behavior: "smooth" });
    };
  labels();
  renderIcons();
  return () => {
    gone = true;
    sample?.pause();
    voiceEl.pause();
    bg.pause();
    $("main").style.removeProperty("--artwork");
    context?.close();
  };
}
