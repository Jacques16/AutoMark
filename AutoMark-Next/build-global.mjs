import { mkdir, writeFile } from "node:fs/promises";
import { assembleRouterBundle } from "./prototype/router/assemble.mjs";
import { build, transform } from "esbuild";
import { parseArgs } from "node:util";
import { fileURLToPath } from "node:url";

const { values } = parseArgs({
  options: { minify: { type: "boolean" } },
});

const core = await build({
  absWorkingDir: fileURLToPath(new URL(".", import.meta.url)),
  entryPoints: ["src/browser.js"],
  bundle: true,
  platform: "browser",
  format: "iife",
  write: false,
});

const complete = await assembleRouterBundle(core.outputFiles[0].text);
const output = values.minify ? (await transform(complete, { minify: true })).code : complete;
const destination = new URL("./dist/automark.global.js", import.meta.url);
await mkdir(new URL("./dist/", import.meta.url), { recursive: true });
await writeFile(destination, output);
console.log("dist/automark.global.js (" + Buffer.byteLength(output) + " octets)");
