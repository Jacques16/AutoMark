import { chromium } from "playwright-core";
import { readFile, writeFile, copyFile } from "node:fs/promises";
import { gzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const dir = "benchmark/.generated/";
const files = {
  next: "AutoMark.after.js",
  vue: "vue.global.prod.js",
  react: "react.production.js",
};
await copyFile("dist/AutoMark.min.js", dir + files.next);
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
const out = { browser: browser.version(), builds: {}, runs: [] };
try {
  const context = await browser.newContext();
  for (const [name, file] of Object.entries(files)) {
    const code = await readFile(dir + file);
    const pkg = async (id) =>
      JSON.parse(await readFile("node_modules/" + id + "/package.json", "utf8"))
        .version;
    out.builds[name] = {
      version: name === "next" ? "Next" : await pkg(name),
      bytes: code.length,
      gzip: gzipSync(code).length,
      sha256: createHash("sha256").update(code).digest("hex"),
    };
  }
  for (const size of [500, 5000]) {
    const names = Object.keys(files);
    for (let round = 0; round < 6; round++) {
      for (let j = 0; j < 3; j++) {
        const name = names[(round + j) % 3],
          page = await context.newPage();
        const errors = [];
        page.on("pageerror", (e) => errors.push(e.message));
        try {
          const url = pathToFileURL(
            dir + (name === "next" ? "automark-after" : name) + ".html",
          );
          await page.goto(url.href + "?rows=" + size, { timeout: 90000 });
          await page.waitForFunction(
            () => Number.isFinite(window.benchmarkMount),
            null,
            { timeout: 90000 },
          );
          const run = await page.evaluate(
            async ({ size, round }) => {
              const host = document.querySelector("#app"),
                [local, all] = host.querySelectorAll("button"),
                p = host.querySelector("p"),
                ul = host.querySelector("ul");
              let count = 0,
                version = 0;
              function check() {
                if (
                  p.textContent !== "Clics : " + count ||
                  ul.children.length !== size
                )
                  throw Error("Incorrect counter/list");
                for (let i = 0; i < size; i++)
                  if (
                    ul.children[i].textContent !==
                    "Produit " + (i + 1) + " · version " + version
                  )
                    throw Error("Row " + i);
              }
              const wait = (ms) =>
                new Promise((resolve) => setTimeout(resolve, ms));
              const result = {
                mount: window.benchmarkMount,
                local: [],
                catalog: [],
              };
              await wait(80);
              check();
              for (const op of round % 2
                ? ["catalog", "local"]
                : ["local", "catalog"]) {
                for (let i = -2; i < 5; i++) {
                  const single = op === "local",
                    node = single ? p : ul.lastElementChild;
                  const expected = single
                    ? "Clics : " + ++count
                    : "Produit " + size + " · version " + ++version;
                  const elapsed = await new Promise((resolve, reject) => {
                    const timer = setTimeout(
                      () => reject(Error("No update")),
                      30000,
                    );
                    const observer = new MutationObserver(() => {
                      if (node.textContent !== expected) return;
                      const ms = performance.now() - start;
                      observer.disconnect();
                      clearTimeout(timer);
                      resolve(ms);
                    });
                    observer.observe(node, {
                      subtree: true,
                      childList: true,
                      characterData: true,
                    });
                    const start = performance.now();
                    (single ? local : all).click();
                  });
                  check();
                  if (i >= 0) result[op].push(elapsed);
                  await wait(0);
                }
              }
              return result;
            },
            { size, round },
          );
          const session = await context.newCDPSession(page);
          await session.send("HeapProfiler.collectGarbage");
          const heap = (await session.send("Runtime.getHeapUsage")).usedSize;
          assert.deepEqual(errors, []);
          out.runs.push({ name, size, round, heap, ...run });
          await writeFile(
            "reports/frameworks.json",
            JSON.stringify(out, null, 2),
          );
          console.log(size, round, name, run.mount);
        } finally {
          await page.close();
        }
      }
    }
  }
} finally {
  await browser.close();
}
