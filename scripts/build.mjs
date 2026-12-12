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
for (const font of ["noto-serif-sc", "ma-shan-zheng"])
  copyFileSync(
    "node_modules/@fontsource/" + font + "/LICENSE",
    "dist/fonts/" + font + ".txt",
  );
