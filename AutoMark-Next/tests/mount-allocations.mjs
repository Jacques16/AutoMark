import { chromium } from "playwright-core";
import { writeFile } from "node:fs/promises";

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
const results = [];
try {
  for (const [name, path] of Object.entries({
    before:
      process.env.AUTOMARK_MOUNT_BASELINE ??
      ".worklogs/mount-before/AutoMark.min.js",
    after: "dist/AutoMark.min.js",
  })) {
    const page = await browser.newPage();
    await page.setContent("<main></main>");
    await page.addScriptTag({ path });
    const session = await page.context().newCDPSession(page);
    for (const size of [500, 5000]) {
      const samples = [];
      for (let i = 0; i < 5; i++) {
        await page.evaluate((size) => {
          window.framesToMount = {
            ul: {
              li: Array.from({ length: size }, (_, index) => ({
                textContent: index + " {{ value }}",
              })),
            },
          };
        }, size);
        await session.send("HeapProfiler.startSampling", {
          samplingInterval: 1024,
          includeObjectsCollectedByMajorGC: true,
          includeObjectsCollectedByMinorGC: true,
        });
        await page.evaluate(
          () =>
            (window.view = AutoMark({
              el: "main",
              data: { value: 1 },
              frames: framesToMount,
            })),
        );
        const { profile } = await session.send("HeapProfiler.stopSampling");
        samples.push(
          profile.samples.reduce((sum, sample) => sum + sample.size, 0),
        );
        await page.evaluate(() => {
          view.destroy();
          window.view = null;
          window.framesToMount = null;
        });
      }
      results.push({ name, size, samples });
    }
    await page.close();
  }
  await writeFile(
    process.env.AUTOMARK_MOUNT_ALLOCATIONS ??
      "reports/montage-allocations.json",
    JSON.stringify(results),
  );
} finally {
  await browser.close();
}
