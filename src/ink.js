export function typeset(text) {
  return text
    .split("\n")
    .flatMap((row) => {
      if (row.length <= 32) return [row];
      return row
        .replace(/([。！？])(?=.)/g, "$1\n")
        .split("\n")
        .flatMap((sentence) => {
          if (sentence.trim().length <= 16) return [sentence];
          const cuts = Array.from(
            sentence.matchAll(/[，；]/g),
            (m) => m.index + 1,
          );
          const middle = sentence.length / 2;
          const cut = cuts.sort(
            (a, b) => Math.abs(a - middle) - Math.abs(b - middle),
          )[0];
          return cut
            ? [sentence.slice(0, cut), sentence.slice(cut)]
            : [sentence];
        });
    })
    .join("\n");
}

// Seeded brush washes. Draw once, reuse the same landscape on paper and screen.
export function landscape() {
  const canvas = document.createElement("canvas");
  canvas.width = 1800;
  canvas.height = 840;
  const c = canvas.getContext("2d");
  let seed = 731;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  function line(x, y, a, b, w, col) {
    c.strokeStyle = col;
    c.lineWidth = w;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(a, b);
    c.stroke();
  }
  function dot(x, y, r, col, h = r) {
    c.fillStyle = col;
    c.beginPath();
    c.ellipse(x, y, r, h, 0, 0, 7);
    c.fill();
  }
  c.fillStyle = "#f7f3ea";
  c.fillRect(0, 0, 1800, 840);
  dot(1310, 249, 69, "#d87554");
  for (let layer = 0; layer < 6; layer++) {
    let start = 170 + layer * 78;
    let heights = [],
      noise = 0;
    for (let x = 0; x < 1800; x++) {
      noise = noise * 0.95 + (rand() - 0.5) * 5;
      const t = x / 1800,
        side = Math.pow(Math.abs(t - 0.49) * 2, 1.4);
      const y =
        start +
        130 -
        (side + 0.09) *
          (215 +
            Math.sin(x / 98 + layer * 4) * 88 +
            Math.sin(x / 39 + layer) * 26 +
            Math.sin(x / 15 + layer * 3) * 10) +
        noise;
      heights.push(y);
      const g = c.createLinearGradient(0, y, 0, start + 165);
      g.addColorStop(
        0,
        "rgba(44,75,73," + (0.12 + layer * 0.112 + rand() * 0.05) + ")",
      );
      g.addColorStop(0.76, "rgba(133,150,139,.22)");
      g.addColorStop(1, "rgba(248,245,236,0)");
      c.fillStyle = g;
      c.fillRect(x, y, 1, start + 165 - y);
      if (rand() < 0.46)
        line(x, y, x - 16 * rand(), y + rand() * 90, 0.8, "#132f2d19");
    }
    for (let j = 0; j < 800; j++) {
      let x = Math.floor(rand() * 1800),
        y = heights[x],
        h = rand() ** 3 * layer * layer * 1.45;
      if (h > 3 && Math.abs(900 - x) > 480) {
        line(x, y, x, y - h, 1, "#253f3f66");
        for (let k = 0; k < 9; k++)
          dot(
            x + (rand() - 0.5) * h * 0.2,
            y - h + k * h * 0.09,
            rand() * h * 0.16,
            "#18373555",
            rand() * h * 0.085,
          );
      }
    }
  }
  for (let i = 0; i < 2200; i++) {
    const x = rand() * 1800,
      y = 635 + rand() * 210;
    line(x, y, x + rand() ** 4 * 115, y, rand() * 2, "#65838123");
  }
  for (const [x, y, r] of [
    [1140, 266, 16],
    [1180, 237, 11],
    [1090, 252, 10],
    [1125, 217, 7],
    [1040, 274, 6],
  ]) {
    c.beginPath();
    c.moveTo(x - r, y - r * 0.55);
    c.quadraticCurveTo(x - 2, y - r * 0.4, x, y + 3);
    c.quadraticCurveTo(x + r * 0.4, y - r * 0.7, x + r, y - r * 0.6);
    c.lineTo(x, y);
    c.fillStyle = "#253d39";
    c.fill();
  }
  c.fillStyle = "#233b37";
  c.fill(
    new Path2D(
      "M1100 730 Q1170 738 1245 724 L1225 738 Q1160 742 1116 739Z M1140 731 Q1147 697 1162 704 L1191 705 Q1201 710 1204 731Z M1211 728 L1215 693 L1220 691 L1226 727Z M1204 694 L1216 686 L1230 693Z",
    ),
  );
  line(1196, 681, 1262, 751, 2, "#283933");
  for (let i = 0; i < 90; i++)
    dot(
      1110 + rand() * 130,
      742 + rand() ** 3 * 25,
      rand() * 10,
      "#344a4430",
      rand() * 1.6,
    );
  const d = c.getImageData(0, 0, 1800, 840);
  for (let i = 0; i < d.data.length; i += 4) {
    const v = (rand() - 0.5) * 11;
    for (let j = 0; j < 3; j++) d.data[i + j] += v;
  }
  c.putImageData(d, 0, 0);
  return canvas;
}
export async function cards(p, ink, img) {
  await document.fonts.ready;
  const r = p.reading,
    paper = r.dark ? "#202c2a" : r.paper === 1 ? "#ffffff" : "#f8f5ec";
  const font = (r.font ? '"LXGW WenKai TC",' : "") + '"Noto Serif SC",serif';
  const size = Math.round(r.size * 2.22);
  const cv = document.createElement("canvas");
  cv.width = 1080;
  const c = cv.getContext("2d");
  function wrap(s, size) {
    c.font = size + "px " + font;
    const lines = [];
    for (const row of s.split("\n")) {
      let line = "";
      for (const ch of row) {
        if (
          (r.layout === 1
            ? Array.from(line + ch).length * size * (1 + r.gap)
            : c.measureText(line + ch).width +
              (line.length + 1) * size * r.gap) >
            (r.layout === 1 ? 1040 : 824) &&
          !/[，。！？、；：」》]/.test(ch)
        ) {
          lines.push(line);
          line = "";
        }
        line += ch;
      }
      lines.push(line);
    }
    return lines;
  }
  const title = wrap(p.title, 66),
    by = wrap([p.author, p.composed_on].filter(Boolean).join("　"), 38);
  let lines = [
    ...title.map((s) => [s, 66, 100]),
    ...by.filter(Boolean).map((s) => [s, 38, 74]),
    ...(r.layout === 1 ? [] : [["", 0, 44]]),
    ...wrap(p.body, size).map((s) => [s, size, Math.round(size * r.line)]),
  ];
  const result = [];
  while (lines.length) {
    const page = lines.splice(
      0,
      r.layout === 1 ? 8 : Math.floor(4100 / Math.max(100, size * r.line)),
    );
    const h = page.reduce((a, b) => a + b[2], 0);
    cv.height = r.layout === 1 ? 1920 : Math.max(1440, h + 630);
    c.fillStyle = paper;
    c.fillRect(0, 0, 1080, cv.height);
    const pic = img?.naturalWidth ? img : ink;
    const scale = Math.max(
      1080 / (pic.naturalWidth || pic.width),
      485 / (pic.naturalHeight || pic.height),
    );
    const pw = (pic.naturalWidth || pic.width) * scale;
    const ph = (pic.naturalHeight || pic.height) * scale;
    c.save();
    c.beginPath();
    c.rect(0, cv.height - 485, 1080, 485);
    c.clip();
    if (r.dark) c.globalAlpha = 0.48;
    c.drawImage(pic, (1080 - pw) / 2, cv.height - (485 + ph) / 2, pw, ph);
    let fade = c.createLinearGradient(0, cv.height - 485, 0, cv.height - 290);
    fade.addColorStop(0, paper);
    fade.addColorStop(1, paper + "00");
    c.fillStyle = fade;
    c.fillRect(0, cv.height - 486, 1080, 205);
    c.restore();
    c.strokeStyle = "#9f8b62";
    c.lineWidth = 2;
    c.strokeRect(34, 34, 1012, cv.height - 68);
    if (r.layout === 3) c.strokeRect(44, 44, 992, cv.height - 88);
    c.textAlign = "center";
    c.textBaseline = "middle";
    let y = (cv.height - h - 400) / 2;
    if (r.layout === 1) {
      let x = 540 + (page.length - 1) * 55;
      for (const [s, sz] of page) {
        c.fillStyle = r.dark ? "#f7f3ea" : "#22332e";
        c.font = sz + "px " + font;
        c.save();
        c.globalAlpha = 0.32;
        c.fillRect(x + 55, 115, 1, 1210);
        c.restore();
        let top = 165;
        for (const ch of s) {
          c.fillText(ch, x, top);
          top += sz * (1 + r.gap);
        }
        x -= 110;
      }
      y = 1340;
    } else
      for (const [s, size, step] of page) {
        c.letterSpacing = size * r.gap + "px";
        c.font = size + "px " + font;
        c.fillStyle = r.dark ? "#f8f5ec" : size === 38 ? "#8d3826" : "#192f2c";
        c.fillText(s, 540, y + step / 2, 920);
        y += step;
      }
    if (r.seal) {
      c.letterSpacing = "0px";
      c.fillStyle = "#a13522";
      c.fillRect(508, y + 24, 64, 64);
      c.fillStyle = "#fff";
      c.font = '50px "Ma Shan Zheng",serif';
      c.fillText(r.seal, 540, y + 55, 58);
    }
    result.push(cv.toDataURL("image/jpeg", 0.95));
  }
  return result;
}
