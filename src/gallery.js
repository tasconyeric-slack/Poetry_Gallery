import "@fontsource/ma-shan-zheng/400.css";
import "@fontsource/noto-serif-sc/400.css";
import "./gallery.css";
import {
  createIcons,
  Camera,
  ChevronLeft,
  ChevronRight,
  Search,
  Plus,
  Image,
  Headphones,
  Music,
  Share2,
  Pencil,
  Pause,
  Link,
  Download,
  X,
  BookOpen,
} from "lucide";
import { landscape, cards } from "./ink";
const icons = {
  Camera,
  ChevronLeft,
  ChevronRight,
  Search,
  Plus,
  Image,
  Headphones,
  Music,
  Share2,
  Pencil,
  Pause,
  Link,
  Download,
  X,
  BookOpen,
};
const $ = (s) => document.querySelector(s),
  main = $("main"),
  dialog = $("dialog");
const esc = (s) =>
  String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const i = (name) => '<i data-lucide="' + name + '"></i>';
const btn = (id, name, icon = "", cl = "") =>
  '<button type="button" id="' +
  id +
  '" class="' +
  cl +
  '">' +
  (icon ? i(icon) : "") +
  name +
  "</button>";
const renderIcons = () =>
  createIcons({ icons, attrs: { "stroke-width": 1.7 } });
const ink = landscape();
document.body.style.setProperty(
  "--ink",
  "url(" + ink.toDataURL("image/jpeg", 0.91) + ")",
);
const brand = "<h1>诗词馆<b>随笔</b></h1>";
let timer,
  serial = 0,
  search = "",
  genre = "",
  dirty = false,
  sound;
function say(s) {
  const el = dialog.open ? $("#tip") : $("#notice");
  el.textContent = s;
  clearTimeout(timer);
  timer = setTimeout(() => (el.textContent = ""), 5500);
}
async function busy(el, fn, msg = "请稍候…") {
  if (el.disabled) return;
  const prev = el.innerHTML;
  el.disabled = true;
  el.textContent = msg;
  try {
    await fn();
  } catch (e) {
    say(e.message || "请稍后重试");
  } finally {
    el.disabled = false;
    if (el.textContent === msg) el.innerHTML = prev;
  }
}
async function api(op, args = {}, post = false) {
  const r = await fetch(
    "/api/family" + (post ? "" : "?" + new URLSearchParams({ op, ...args })),
    post
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ op, ...args }),
        }
      : {},
  );
  if (!r.ok)
    throw Error(
      {
        400: "请检查题目、正文和字数",
        401: op === "login" ? "口令不对，请再试一次" : "请重新进入诗词馆",
        404: "这首诗暂时无法查看，可能已停止分享",
        409:
          op === "generate"
            ? "正在制作中，请稍后重新打开"
            : "作品已有更新，请先复制保留修改再刷新",
        413: "这首诗较长，请使用设备朗读",
        429: "操作次数较多，请稍后再试",
      }[r.status] || "服务暂时不可用，请稍后再试",
    );
  return r.json();
}
const post = (op, args) => api(op, args, true);
function view(s, cl = "") {
  main.className = cl;
  main.innerHTML = s;
  renderIcons();
  scrollTo(0, 0);
}
function gate() {
  view(
    "<form>" +
      brand +
      '<label for="code">请输入家庭口令</label><input type="password" autocomplete="current-password" required id="code"><button class="red">进入诗词馆</button></form>',
    "gate",
  );
  $("form").onsubmit = (e) => {
    e.preventDefault();
    busy($("button"), async () => {
      await post("login", { code: $("#code").value });
      route();
    });
  };
}
function home(poems) {
  view(
    "<header>" +
      brand +
      btn("new", "记一首诗", "plus", "red") +
      '</header><div class="search">' +
      i("search") +
      '<input type="search" placeholder="搜题目、诗句或日期" aria-label="搜索诗词"></div><nav></nav><section></section>',
    "home",
  );
  $("#new").onclick = () => (location.hash = "new");
  $("input").value = search;
  $("input").oninput = (e) => {
    search = e.target.value;
    list();
  };
  function list() {
    const tags = [...new Set(poems.map((p) => p.genre))];
    if (!tags.includes(genre)) genre = "";
    $("nav").innerHTML =
      ["", ...tags]
        .map(
          (t) =>
            '<button data-tag="' +
            esc(t) +
            '" aria-pressed="' +
            (genre === t) +
            '">' +
            esc(t || "全部") +
            "</button>",
        )
        .join("") +
      "<small>共 " +
      poems.length +
      " 首</small>";
    $("nav").onclick = (e) => {
      if (e.target.dataset.tag !== undefined) {
        genre = e.target.dataset.tag;
        list();
      }
    };
    $("section").innerHTML =
      poems
        .filter(
          (p) =>
            (!genre || genre === p.genre) &&
            [p.title, p.body, p.author, p.composed_on, p.genre, p.note]
              .join(" ")
              .includes(search.trim()),
        )
        .map(
          (p) =>
            '<a href="#read/' +
            p.id +
            '"><div><h2>' +
            esc(p.title) +
            '</h2><div class="meta">' +
            esc([p.author, p.composed_on].filter(Boolean).join("　")) +
            '</div><div class="line">' +
            esc(p.body.trim().split("\n")[0]) +
            "</div></div>" +
            (p.album && p.album !== "[]"
              ? '<img class="thumb" loading="lazy" alt="随诗照片" src="/api/family?op=media&kind=photo&id=' +
                p.id +
                "&key=" +
                JSON.parse(p.album)[0] +
                '">'
              : "") +
            i("chevron-right") +
            "</a>",
        )
        .join("") ||
      "<p>" +
        (poems.length
          ? "没有找到，换个词试试"
          : "点「记一首诗」，收下第一篇作品。") +
        "</p>";
    renderIcons();
  }
  list();
}
const top = (name, right = "", href = "#home") =>
  '<div class="top"><a href="' +
  href +
  '">' +
  i("chevron-left") +
  "返回</a><strong>" +
  esc(name) +
  "</strong>" +
  right +
  "</div>";
function parse(raw) {
  let rows = raw.replace(/\r\n?/g, "\n").split("\n"),
    title = "",
    author = "",
    composed_on = "";
  if (
    rows.length >= 3 &&
    (/^《.*》$|^题目[:：]/.test(rows[0]) ||
      (!/[，。！？、；]/.test(rows[0]) &&
        rows[0].length <= 25 &&
        (rows[0].length < rows[1].length || /^作者/.test(rows[1]))))
  ) {
    title = rows.shift().replace(/^题目[:：]\s*/, "");
    const m = rows[0]?.match(
      /^(?:作者[:：]\s*|(?=[【\[（(]))(?:[【\[（(]?(先秦|两汉|汉|魏晋|唐代?|宋代?|元代?|明代?|清代?|近现代|当代)[】\]）)·\s]*)?([\u3400-\u9fff]{2,4})$/,
    );
    if (m) {
      rows.shift();
      author = m[2];
      composed_on = m[1] || "";
    }
  }
  const date = /^\s*(?:日期[:：])?\d{4}[-./年]\d{1,2}[-./月]\d{1,2}日?\s*$/;
  if (date.test(rows[0])) composed_on = rows.shift();
  else if (date.test(rows.at(-1))) composed_on = rows.pop();
  return { title, author, composed_on, body: rows.join("\n") };
}
async function photo(file) {
  const img = document.createElement("img");
  img.src = URL.createObjectURL(file);
  await img.decode();
  URL.revokeObjectURL(img.src);
  const cv = document.createElement("canvas"),
    k = Math.min(1, 1800 / Math.max(img.width, img.height));
  cv.width = img.width * k;
  cv.height = img.height * k;
  cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
  for (const quality of [0.86, 0.73, 0.61, 0.48, 0.36]) {
    const uri = cv.toDataURL("image/jpeg", quality);
    if (uri.length < 1199000) return uri;
  }
  throw Error("照片太大，请换一张");
}
function edit(p = {}) {
  const id = p.id || crypto.randomUUID();
  const field = (key, label, placeholder, max) =>
    "<label>" +
    label +
    '<input id="' +
    key +
    '" maxlength="' +
    max +
    '" placeholder="' +
    placeholder +
    '" value="' +
    esc(p[key]) +
    '"></label>';
  view(
    top(p.id ? "编辑诗作" : "记一首诗", "", p.id ? "#read/" + id : "#home") +
      "<form>" +
      field("title", "题目", "写个题目", 120) +
      '<div class="compose">正文' +
      btn("photo", "从照片识字", "camera") +
      '</div><input hidden type="file" accept="image/*" id="file"><div id="check"></div><textarea aria-label="正文" id="body" rows="5" maxlength="30000" placeholder="在这里写诗，也可以粘贴整首诗">' +
      esc(p.body) +
      '</textarea><label>创作小记 <small>选填 · 仅家人可见</small><textarea id="note" rows="2" maxlength="5000" placeholder="写写缘起，或记下时间、地点">' +
      esc(p.note) +
      '</textarea></label><div id="album"></div><input type="file" id="photos" multiple accept="image/*" hidden>' +
      btn("add", "添加照片", "image") +
      '<details class="optional"><summary>署名、日期和分类（选填）</summary><div class="pair">' +
      field("author", "作者", "选填", 120) +
      field("composed_on", "日期", "选填", 40) +
      '</div><label>分类<select id="genre">' +
      ["其他", "五言", "七言", "词"]
        .map((t) => "<option>" + t + "</option>")
        .join("") +
      '</select></label></details><button class="red" id="save">保存诗作</button>' +
      (p.id ? btn("hide", "删除诗作", "", "plain") : "") +
      "</form>",
    "edit",
  );
  $("#genre").value = p.genre || "其他";

  const album = (p.photos || []).map((key) => ({
    key,
    url: "/api/family?op=media&kind=photo&id=" + id + "&key=" + key,
  }));
  function draw() {
    $("#album").innerHTML = album
      .map(
        (a, n) =>
          '<div><img alt="照片 ' +
          (n + 1) +
          '" src="' +
          a.url +
          '"><button type="button" aria-label="移除第 ' +
          (n + 1) +
          ' 张" data-remove="' +
          n +
          '">移除</button></div>',
      )
      .join("");
    $("#add").hidden = album.length === 9;
  }
  draw();
  $("#album").onclick = (e) => {
    const n = e.target.dataset.remove;
    if (n != null) {
      album.splice(+n, 1);
      dirty = true;
      draw();
    }
  };
  $("#add").onclick = () => $("#photos").click();
  $("#photos").onchange = async (e) => {
    const files = [...e.target.files];
    e.target.value = "";
    if (files.length + album.length > 9)
      return say("每首最多添加 9 张照片，请少选几张");
    const n = serial;
    const save = $("#save"),
      ocr = $("#photo");
    save.disabled = ocr.disabled = true;
    await busy(
      $("#add"),
      async () => {
        for (const file of files) {
          const url = await photo(file);
          if (n !== serial) return;
          album.push({ url });
          dirty = true;
          draw();
        }
      },
      "正在整理照片…",
    );
    save.disabled = ocr.disabled = false;
  };
  const body = $("#body");
  $("form").oninput = () => (dirty = true);
  function fill(raw, img) {
    const fields = parse(raw);
    for (const [k, v] of Object.entries(fields))
      if (v || k === "body") $("#" + k).value = v;
    dirty = true;
    $("#check").innerHTML =
      (img ? '<img alt="原图" src="' + img + '">' : "") +
      "<details><summary>查看" +
      (img ? "识别" : "粘贴") +
      "原文</summary><pre>" +
      esc(raw) +
      "</pre></details>" +
      btn("undo", "全部放回正文", "", "plain") +
      (img
        ? '<label><input type="checkbox" required> 我已对照原图核对文字</label>'
        : "");
    $("#undo").onclick = () => {
      body.value = raw;
      for (const k of ["title", "author", "composed_on"])
        $("#" + k).value = p[k] || "";
    };
  }
  body.onpaste = (e) => {
    const raw = e.clipboardData.getData("text/plain");
    if (!body.value && !$("#title").value && raw.includes("\n")) {
      e.preventDefault();
      fill(raw);
    }
  };
  $("#photo").onclick = () => $("#file").click();
  $("#file").onchange = (e) => {
    const f = e.target.files[0];
    if (!f) return;
    e.target.value = "";
    if (body.value && !confirm("用识别结果替换当前内容？")) return;
    const current = serial;
    busy(
      $("#photo"),
      async () => {
        $("#save").disabled = $("#add").disabled = true;
        body.readOnly = true;
        try {
          const image = await photo(f);
          const { text } = await post("ocr", { image });
          if (serial === current) fill(text, image);
        } catch {
          say("未能识别，请换张清晰的照片，或直接输入正文");
        } finally {
          if (serial === current) {
            $("#save").disabled = $("#add").disabled = false;
            body.readOnly = false;
          }
        }
      },
      "正在识别，请稍候…",
    );
  };
  $("form").onsubmit = (e) => {
    e.preventDefault();
    if (!body.value.trim() || !$("#title").value.trim()) {
      say("请填写正文和题目");
      (!body.value.trim() ? body : $("#title")).focus();
      return;
    }
    busy(
      $("#save"),
      async () => {
        const fields = Object.fromEntries(
          ["title", "author", "composed_on", "body", "genre", "note"].map(
            (k) => [k, $("#" + k).value],
          ),
        );
        const controls = [
          ...$("form").querySelectorAll("textarea,button,select,input"),
        ];
        controls.forEach((el) => (el.disabled = true));
        try {
          for (const a of album)
            if (!a.key)
              a.key = (await post("uploadPhoto", { image: a.url })).key;
          await post("save", {
            id,
            p: {
              ...fields,
              photos: album.map((a) => a.key),
              version: p.version,
            },
          });
        } finally {
          controls.forEach((el) => (el.disabled = false));
        }
        dirty = false;
        search = genre = "";
        location.replace("#read/" + id);
      },
      "保存中…",
    );
  };
  if (p.id)
    $("#hide").onclick = () => {
      if (confirm("确定从诗馆删除这首诗并停止分享？"))
        busy($("#hide"), async () => {
          await post("hide", { id, p: { version: p.version }, confirm: true });
          dirty = false;
          location.replace("#home");
        });
    };
}
function read(p, id, pub) {
  const url = (k) =>
    "/api/family?" +
    new URLSearchParams({ op: pub ? "sharedMedia" : "media", kind: k, id });
  main.addEventListener(
    "error",
    (e) => {
      if (e.target.tagName === "IMG") e.target.hidden = true;
    },
    { capture: true, once: true },
  );
  const picture = (k) => '<img src="' + url(k) + '" alt="诗意配图">';
  document.title = p.title + " · 诗词馆";
  view(
    (pub
      ? '<div class="signature">诗词馆</div>'
      : top("赏诗", btn("edit", "编辑", "pencil"))) +
      "<article><h2>" +
      esc(p.title) +
      "</h2><p>" +
      esc([p.author, p.composed_on].filter(Boolean).join("　")) +
      "</p><pre>" +
      esc(
        p.body
          .split("\n")
          .map((l) =>
            l.length > 32 ? l.replace(/([。！？])(?=.)/g, "$1\n") : l,
          )
          .join("\n"),
      ) +
      "</pre><b>诗</b></article>" +
      (!pub && p.note
        ? "<aside><strong>创作小记</strong><pre>" +
          esc(p.note) +
          "</pre></aside>"
        : "") +
      '<div id="memories">' +
      (p.photos || [])
        .map(
          (key, j) =>
            '<img alt="随诗照片 ' +
            (j + 1) +
            '" src="' +
            url("photo") +
            "&key=" +
            key +
            '">',
        )
        .join("") +
      '</div><div id="picture">' +
      (p.art ? picture("art") : p.cover_id ? picture("cover") : "") +
      '</div><div class="actions">' +
      (pub ? "" : btn("art", p.art ? "查看配图" : "生成配图", "image")) +
      (!pub || p.voice ? btn("voice", "听朗诵", "headphones") : "") +
      (pub
        ? ""
        : btn("music", "谱曲配乐", "music") +
          btn("share", "分享卡片", "share-2", "red")) +
      '</div><div id="player"></div>',
    "read",
  );
  const payload = { id, version: p.version },
    current = serial;
  if ($("#voice"))
    $("#voice").onclick = () =>
      busy(
        $("#voice"),
        async () => {
          if (sound) {
            if (sound.paused) await sound.play();
            else sound.pause();
            return;
          }
          if (!p.voice) {
            try {
              await post("generate", { ...payload, kind: "voice" });
              p.voice = true;
            } catch (e) {
              if (!window.speechSynthesis) throw e;
              $("#player").innerHTML =
                "<p>云端朗诵暂不可用</p>" +
                btn("local", "用设备朗读", "headphones");
              $("#local").onclick = () => {
                speechSynthesis.cancel();
                const s = new SpeechSynthesisUtterance(p.body);
                s.lang = "zh-CN";
                s.rate = 0.8;
                speechSynthesis.speak(s);
              };
              renderIcons();
              return;
            }
          }
          if (serial !== current) return;
          sound = new Audio(url("voice"));
          sound.controls = true;
          $("#player").replaceChildren(sound);
          const update = () => {
            if (current !== serial || !sound) return;
            $("#voice").innerHTML = sound.paused
              ? i("headphones") + "听朗诵"
              : i("pause") + "暂停朗诵";
            renderIcons();
          };
          sound.onplay = sound.onpause = sound.onended = update;
          sound.onerror = () => say("音频加载失败，请刷新重试");
          try {
            await sound.play();
          } catch {
            say("请点击播放键开始朗诵");
          }
        },
        "准备朗诵…",
      );
  if (pub) return;
  $("#edit").onclick = () => (location.hash = "edit/" + id);
  $("#music").onclick = () => say("配乐暂未开通，可以先听朗诵。");
  $("#art").onclick = () =>
    busy(
      $("#art"),
      async () => {
        if (!p.art) {
          await post("generate", { ...payload, kind: "art" });
          if (current !== serial) return;
          p.art = true;
          $("#picture").innerHTML = picture("art");
          $("#art").innerHTML = i("image") + "查看配图";
          renderIcons();
        }
        $("#picture").scrollIntoView({ block: "center" });
      },
      "正在绘画…",
    );
  $("#share").onclick = () =>
    busy(
      $("#share"),
      async () => {
        const img = $("#memories img") || $("#picture img");
        if (img) await img.decode().catch(() => {});
        const pages = await cards(p, ink, img);
        for (const extra of [...document.querySelectorAll("#memories img")]) {
          await extra.decode().catch(() => {});
          if (extra.naturalWidth) pages.push(extra.src);
        }
        dialog.innerHTML =
          '<div class="top"><strong>分享卡片</strong>' +
          btn("close", "关闭", "x") +
          '</div><p>长按图片保存，链接含全部随诗照片</p><div class="pair">' +
          btn("copy", "复制分享链接", "link", "red") +
          '<a id="download" download="诗笺.jpg" href="' +
          pages[0] +
          '">' +
          i("download") +
          '保存图片</a></div><div id="tip" role="status"></div><div id="manual"></div>' +
          pages
            .map(
              (s, j) =>
                '<img alt="诗笺第 ' +
                (j + 1) +
                ' 页" src="' +
                s +
                '">' +
                (pages.length > 1
                  ? '<a download="诗笺' +
                    (j + 1) +
                    '.jpg" href="' +
                    s +
                    '">保存第 ' +
                    (j + 1) +
                    " 页</a>"
                  : ""),
            )
            .join("") +
          btn("revoke", "停止分享", "", "plain");
        $("#revoke").hidden = !p.link && p.status !== "published";
        $("#close").onclick = () => dialog.close();
        $("#copy").onclick = () =>
          busy($("#copy"), async () => {
            const link =
              p.link ||
              (p.status === "published"
                ? p.id
                : (await post("link", { id, p: { version: p.version } })).link);
            p.link = link;
            $("#revoke").hidden = false;
            const href = location.origin + "/share/" + link;
            try {
              await navigator.clipboard.writeText(href);
              say("链接已复制，可粘贴到微信。持链接者可阅读后续修改。");
            } catch {
              $("#manual").innerHTML =
                '<input aria-label="分享链接" readonly value="' +
                esc(href) +
                '">';
              $("#manual input").select();
              say("长按下方链接复制");
            }
          });
        $("#revoke").onclick = () => {
          if (confirm("停止后，之前的链接将无法打开。继续吗？"))
            busy($("#revoke"), async () => {
              await post("revoke", { id, p: { version: p.version } });
              dialog.close();
              route();
            });
        };
        renderIcons();
        dialog.showModal();
      },
      "制作诗笺…",
    );
}
let last = location.hash;
async function route() {
  if (dirty && !confirm("放弃尚未保存的修改？")) {
    history.pushState(null, "", last);
    return;
  }
  last = location.hash;
  dirty = false;
  const n = ++serial;
  dialog.close();
  sound?.pause();
  sound = null;
  window.speechSynthesis?.cancel();
  document.title = "诗词馆";
  const [page, id] = location.hash.slice(1).split("/");
  const shared =
    location.pathname.match(/^\/(?:share|p)\/([\w-]+)/)?.[1] ||
    (page === "poem" ? id : null);
  view('<p class="wait">正在翻开诗册…</p>');
  try {
    if (shared) {
      const p = await api("public", { id: shared });
      if (n === serial) read(p, shared, true);
      return;
    }
    const { family } = await api("session");
    if (n !== serial) return;
    if (!family) return gate();
    if (page === "new") return edit();
    if (["read", "edit"].includes(page) && id) {
      const p = await api("get", { id });
      if (n === serial) page === "edit" ? edit(p) : read(p, id, false);
      return;
    }
    const { poems } = await api("list");
    if (n === serial) home(poems);
  } catch (e) {
    if (n === serial)
      view(
        '<p class="wait">' + esc(e.message) + '</p><a href="/">返回诗词馆</a>',
      );
  }
}
window.onbeforeunload = (e) => {
  if (dirty) {
    e.preventDefault();
    e.returnValue = "";
  }
};
window.onhashchange = route;
route();
