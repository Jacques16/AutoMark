import { chromium } from "playwright-core";
import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";

const versions = {
  initial: "benchmark/mount-baselines/initial.js",
  previous: "benchmark/mount-baselines/previous.js",
  current: "dist/AutoMark.min.js",
};
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
const results = { browser: browser.version(), hashes: {}, series: [] };
try {
  for (const [name, path] of Object.entries(versions)) {
    results.hashes[name] = createHash("sha256")
      .update(await readFile(path))
      .digest("hex");
  }
  for (let series = 0; series < 3; series++) {
    const modes = series % 2 ? ["separate", "shared"] : ["shared", "separate"];
    for (const mode of modes) {
      const page = await browser.newPage();
      try {
        await page.setContent("<main></main>");
        const names = Object.keys(versions);
        for (const name of names) {
          await page.addScriptTag({ path: versions[name] });
          await page.evaluate((name) => (window[name] = AutoMark), name);
        }
        await page.evaluate(() => {
          window.measure = (names, size) =>
            names.map((name) => {
              const li = Array.from({ length: size }, (_, i) => ({
                textContent: i + " {{ value }}",
              }));
              const t = performance.now();
              const view = window[name]({
                el: "main",
                data: { value: 2 },
                frames: { ul: { li } },
              });
              const ms = performance.now() - t;
              const list = document.querySelector("ul");
              if (
                list.children.length !== size ||
                list.lastChild.textContent !== size - 1 + " 2"
              )
                throw Error("Incorrect layout after mount");
              view.destroy();
              if (document.querySelector("main").childNodes.length)
                throw Error("Incomplete cleanup");
              return { name, ms };
            });
        });
        // Each permutation occurs twice. A fresh page resets the VM per configuration.
        const permutations = [
          [0, 1, 2],
          [1, 2, 0],
          [2, 0, 1],
          [0, 2, 1],
          [1, 0, 2],
          [2, 1, 0],
        ];
        const runs = [];
        for (let repeat = -6; repeat < 12; repeat++) {
          const order = permutations[(repeat + 6 + series) % 6].map(
            (i) => names[i],
          );
          const run = [];
          for (const batch of mode === "shared"
            ? [order]
            : order.map((name) => [name])) {
            run.push(
              ...(await page.evaluate((batch) => measure(batch, 5000), batch)),
            );
          }
          if (repeat >= 0) runs.push(run);
        }
        results.series.push({ series: series + 1, mode, runs });
        await writeFile(
          "reports/montage-series.json",
          JSON.stringify(results, null, 2),
        );
        console.log(series + 1, mode);
      } finally {
        await page.close();
      }
    }
  }
} finally {
  await browser.close();
}
