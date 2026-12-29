import { chromium } from "playwright-core";
import { writeFile } from "node:fs/promises";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
const results = {};
try {
  for (const [id, path] of Object.entries({
    stable: "../res/AutoMark.js",
    next: "dist/AutoMark.js",
  })) {
    const page = await browser.newPage();
    await page.setContent('<div id="app"></div>');
    await page.addScriptTag({ path });
    const session = await page.context().newCDPSession(page);
    await page.evaluate(() => {
      window.cycle = () => {
        const frames = {
          ul: {
            li: Array.from({ length: 100 }, (_, i) => ({
              textContent: i + " {{ v }}",
            })),
          },
        };
        const view = AutoMark({ el: "#app", data: { v: 0 }, frames });
        view.destroy();
        if (document.querySelector("#app").childNodes.length)
          throw Error("residual DOM");
      };
      for (let i = 0; i < 5; i++) cycle();
    });
    results[id] = [];
    for (let i = 0; i <= 100; i += 10) {
      if (i)
        await page.evaluate(async () => {
          for (let j = 0; j < 10; j++) {
            cycle();
            await Promise.resolve();
          }
        });
      await session.send("HeapProfiler.collectGarbage");
      const { usedSize } = await session.send("Runtime.getHeapUsage");
      const { nodes, jsEventListeners } = await session.send(
        "Memory.getDOMCounters",
      );
      results[id].push({ cycles: i, usedSize, nodes, jsEventListeners });
    }
    await page.close();
  }
  await writeFile("reports/retention.json", JSON.stringify(results, null, 2));
} finally {
  await browser.close();
}
