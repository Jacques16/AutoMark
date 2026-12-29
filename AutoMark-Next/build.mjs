import { build } from "esbuild";
import { copyFile } from "node:fs/promises";
for (const [file, entry, format, minify] of [
  ["AutoMark", "browser", "iife", false],
  ["AutoMark.min", "browser", "iife", true],
  ["AutoMark.esm", "index", "esm", false],
])
  await build({
    entryPoints: ["src/" + entry + ".js"],
    bundle: true,
    format,
    minify,
    outfile: "dist/" + file + ".js",
  });
await copyFile("dist/AutoMark.js", "res/AutoMark.js");

await import("./build-json.mjs");
