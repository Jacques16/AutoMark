import { build } from "esbuild";
import { minify } from "terser";
import { copyFile, writeFile, readFile } from "node:fs/promises";
import { gzipAsync } from "@gfx/zopfli";
import { runInNewContext } from "node:vm";

for (const tools of [false, true]) {
  const name = tools ? "automark-json" : "automark-json.runtime";
  const outfile = "dist/" + name + ".js";
  const bundle = await build({
    entryPoints: ["src/automark-json.js"],
    define: { JSON_TOOLS: String(tools) },
    bundle: true,
    minify: tools,
    write: false,
    outfile,
  });
  const source = bundle.outputFiles[0].text;
  const code = tools
    ? source
    : (await minify(source, { compress: { passes: 4 } })).code;
  await writeFile(outfile, code);
  const compressed = await gzipAsync(code, {
    numiterations: 30,
  });
  await writeFile(outfile + ".gz", compressed);
  await copyFile(outfile, "res/" + name + ".js");
  console.log(name, compressed.length, "bytes gzip");
}
const code = await readFile("dist/automark-json.js", "utf8");
const AutoMark = { compile() {} };
runInNewContext(code, { AutoMark });
await writeFile(
  "dist/automark.schema.json",
  JSON.stringify(AutoMark.schema(), null, 2) + "\n",
);
await copyFile("src/automark-json.d.ts", "dist/automark-json.d.ts");
