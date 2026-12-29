import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright-core";

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
try {
  console.log("Chromium", browser.version());
  const directories = process.argv.slice(2);
  if (!directories.length) directories.push("res");
  const totals = new Map(
    directories.map((directory) => [directory, new Map()]),
  );
  for (let pass = 0; pass < 4; pass++) {
    const order = pass % 2 ? directories.slice().reverse() : directories;
    for (const directory of order) {
      const page = await browser.newPage();
      try {
        await page.setContent("<main></main>");
        for (const file of ["AutoMark.js", "automark-json.runtime.js"])
          await page.addScriptTag({
            content: await readFile(join(directory, file), "utf8"),
          });
        const stats = await page.evaluate(() =>
          [0, 250, 1000].map((rows) => {
            const spec = {
              version: 1,
              data: {
                draft: "",
                items: Array.from({ length: rows }, (_, id) => ({
                  id,
                  text: "Ligne " + id,
                })),
              },
              frames: {
                input: {
                  value: "{{draft}}",
                  oninput: { set: { draft: "{{$event.value}}" } },
                },
                ul: {
                  $repeat: {
                    items: "items",
                    as: "item",
                    key: "id",
                    render: { li: "{{item.text}}" },
                  },
                },
              },
            };
            const view = AutoMark.json(spec, { el: "main" });
            const input = document.querySelector("input");
            const samples = [];
            for (let i = 0; i < 50; i++) {
              input.value = "Saisie " + i;
              const start = performance.now();
              input.dispatchEvent(new Event("input"));
              if (i >= 10) samples.push(performance.now() - start);
            }
            if (
              view.errors.length ||
              view.getData().draft !== input.value ||
              document.querySelectorAll("li").length !== rows
            ) {
              throw new Error("Benchmark fixture did not render correctly");
            }
            view.destroy();
            return { rows, samples };
          }),
        );
        const totalsBySize = totals.get(directory);
        for (const { rows, samples } of stats)
          totalsBySize.set(rows, [
            ...(totalsBySize.get(rows) ?? []),
            ...samples,
          ]);
        console.log("Pass", pass + 1, directory);
        console.table(
          stats.map(({ rows, samples }) => summarize(rows, samples)),
        );
      } finally {
        await page.close();
      }
    }
  }
  for (const [directory, bySize] of totals) {
    console.log("Aggregate", directory);
    console.table(
      Array.from(bySize, ([rows, samples]) => summarize(rows, samples)),
    );
  }
} finally {
  await browser.close();
}

function summarize(rows, samples) {
  const sorted = samples.slice().sort((a, b) => a - b);
  const middle = sorted.length / 2;
  return {
    rows,
    samples: sorted.length,
    medianMs: +((sorted[middle - 1] + sorted[middle]) / 2).toFixed(2),
    p95Ms: +sorted[Math.ceil(sorted.length * 0.95) - 1].toFixed(2),
  };
}
