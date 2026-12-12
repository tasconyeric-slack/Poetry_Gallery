import { build } from "esbuild";
import { copyFileSync } from "node:fs";
await build({
  entryPoints: ["src/gallery.js"],
  bundle: true,
  minify: true,
  outdir: "dist",
  loader: { ".woff2": "file", ".woff": "file" },
  assetNames: "fonts/[name]",
  target: "es2020",
});
copyFileSync("src/index.html", "dist/index.html");
for (const font of ["noto-serif-sc", "ma-shan-zheng", "lxgw-wenkai-tc"])
  copyFileSync(
    "node_modules/@fontsource/" + font + "/LICENSE",
    "dist/fonts/" + font + ".txt",
  );

for (let i = 0; i < 3; i++)
  copyFileSync("src/tune" + i + ".mp3", "dist/tune" + i + ".mp3");
for (const file of [
  "LICENSE",
  "THIRD_PARTY_LICENSES.md",
  "LICENSES/Apache-2.0.txt",
])
  copyFileSync(
    "node_modules/opencc-js/" + file,
    "dist/opencc-" + file.split("/").pop(),
  );
