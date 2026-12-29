import { build } from "esbuild";
import { chromium } from "playwright-core";
import { readFile, writeFile } from "node:fs/promises";

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
const before = ".worklogs/mount-before/";
const results = { browser: browser.version(), runs: [], phases: [] };
function instrument(source) {
  const edits = [
    ["describe(rawFrame(tree.root), versioned ? null : nextLists)", "describe"],
  ];
  for (const [expression, phase] of edits) {
    if (!source.includes(expression)) throw Error(expression);
    source = source.replace(
      expression,
      `measure("${phase}",()=>${expression})`,
    );
  }
  for (const [expression, phase] of [
    ["compile(value)", "compile"],
    ["state.effect(() => {", "subscriptions"],
    ["document.createElement(spec.tag)", "create"],
    ["parent.node.appendChild(rec.node)", "insert"],
  ]) {
    if (phase === "subscriptions")
      source = source.replaceAll(expression, "measureEffect(() => {");
    else
      source = source.replaceAll(
        expression,
        `measure("${phase}",()=>${expression})`,
      );
  }
  return source
    .replace(
      "function mount(options, index) {",
      `
 function measure(name,fn){
  const start=performance.now();
  try{return fn()}finally{const p=window.phases;p[name]=(p[name]??0)+performance.now()-start}
 }
 function mount(options,index){`,
    )
    .replace(
      "const tree = frameState",
      'const measureEffect = fn => measure("subscriptions",()=>state.effect(fn));\n  const tree = frameState',
    );
}
try {
  const page = await browser.newPage();
  await page.setContent('<main id="app"></main>');
  await page.evaluate(
    () =>
      (window.run = (engine, size, complex, retain = false) => {
        window.phases = {};
        const li = Array.from({ length: size }, (_, i) => ({
          textContent: complex
            ? i + " [ {{ value }} + 1 ]"
            : i + " {{ value }}",
        }));
        const t = performance.now();
        const view = engine({
          el: "#app",
          data: { value: 2 },
          frames: { ul: { li } },
        });
        const ms = performance.now() - t;
        const rows = document.querySelectorAll("li");
        if (
          rows.length !== size ||
          rows[size - 1].textContent !== size - 1 + (complex ? " 3" : " 2")
        )
          throw Error("Incorrect list");
        if (retain) window.retained = view;
        else view.destroy();
        return { ms, ...window.phases };
      }),
  );
  for (const [name, path] of [
    ["before", before + "AutoMark.min.js"],
    ["after", "dist/AutoMark.min.js"],
  ]) {
    await page.addScriptTag({ path });
    await page.evaluate((name) => (window[name] = window.AutoMark), name);
  }
  const cdp = await page.context().newCDPSession(page);
  async function heap() {
    await cdp.send("HeapProfiler.collectGarbage");
    return (await cdp.send("Runtime.getHeapUsage")).usedSize;
  }
  for (const size of [500, 5000])
    for (const complex of [false, true]) {
      const cell = { size, complex, before: [], after: [], heap: {} };
      for (let i = -4; i < 30; i++)
        for (const name of i % 2 ? ["before", "after"] : ["after", "before"]) {
          const ms = await page.evaluate(
            ({ name, size, complex }) => run(window[name], size, complex).ms,
            { name, size, complex },
          );
          if (i >= 0) cell[name].push(ms);
        }
      for (const name of ["before", "after"]) {
        const base = await heap();
        await page.evaluate(
          ({ name, size, complex }) => run(window[name], size, complex, true),
          { name, size, complex },
        );
        cell.heap[name] = (await heap()) - base;
        await page.evaluate(() => {
          retained.destroy();
          window.retained = null;
        });
      }
      results.runs.push(cell);
    }
  for (const [name, dir] of [
    ["before", before + "src"],
    ["after", "src"],
  ]) {
    const source = await readFile(dir + "/index.js", "utf8");
    const bundle = await build({
      stdin: {
        contents: instrument(source) + "\nwindow.AutoMark=AutoMark;",
        resolveDir: dir,
      },
      bundle: true,
      write: false,
      format: "iife",
    });
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    for (const size of [500, 5000])
      for (const complex of [false, true]) {
        const samples = [];
        for (let i = -3; i < 15; i++) {
          const sample = await page.evaluate(
            ({ size, complex }) => run(AutoMark, size, complex),
            { size, complex },
          );
          if (i >= 0) samples.push(sample);
        }
        results.phases.push({ name, size, complex, samples });
      }
  }
  await writeFile("reports/montage.json", JSON.stringify(results));
} finally {
  await browser.close();
}
