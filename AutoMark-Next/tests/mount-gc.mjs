import { chromium } from "playwright-core";
import { writeFile } from "node:fs/promises";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
const results = [];
try {
  for (const mode of ["shared", "separate"]) {
    const page = await browser.newPage();
    await page.setContent("<main></main>");
    for (const [name, path] of [
      ["previous", "benchmark/mount-baselines/previous.js"],
      ["current", "dist/AutoMark.min.js"],
    ]) {
      await page.addScriptTag({ path });
      await page.evaluate((name) => (window[name] = AutoMark), name);
    }
    await page.evaluate(() => {
      window.mountBatch = (names, i) =>
        names.map((name) => {
          const li = Array.from({ length: 5000 }, (_, j) => ({
            textContent: j + " {{ value }}",
          }));
          const mark = "automark-mount-" + name + "-" + i;
          performance.mark(mark + "-start");
          const view = window[name]({
            el: "main",
            data: { value: 2 },
            frames: { ul: { li } },
          });
          performance.mark(mark + "-end");
          if (document.querySelector("ul").children.length !== 5000)
            throw Error("Invalid mount");
          view.destroy();
        });
    });
    await page.evaluate(() => {
      for (let i = -4; i < 0; i++) mountBatch(["previous", "current"], i);
    });
    const cdp = await page.context().newCDPSession(page);
    const events = [];
    cdp.on("Tracing.dataCollected", (e) => events.push(...e.value));
    const done = new Promise((resolve) =>
      cdp.once("Tracing.tracingComplete", resolve),
    );
    await cdp.send("Tracing.start", {
      categories: "blink.user_timing,v8,devtools.timeline",
      transferMode: "ReportEvents",
    });
    for (let i = 0; i < 12; i++) {
      const names = i % 2 ? ["previous", "current"] : ["current", "previous"];
      for (const batch of mode === "shared"
        ? [names]
        : names.map((name) => [name])) {
        await page.evaluate(({ batch, i }) => mountBatch(batch, i), {
          batch,
          i,
        });
      }
    }
    await cdp.send("Tracing.end");
    await done;
    for (const start of events.filter((e) =>
      /^automark-mount-.*-start$/.test(e.name),
    )) {
      const end = events.find(
        (e) => e.name === start.name.replace(/start$/, "end"),
      );
      if (!end) throw Error("Missing trace mark");
      const windows = events.filter(
        (e) =>
          e.pid === start.pid &&
          e.tid === start.tid &&
          e.ph === "X" &&
          /^(MajorGC|MinorGC)$/.test(e.name) &&
          e.ts < end.ts &&
          e.ts + e.dur > start.ts,
      );
      const gc =
        windows.reduce(
          (sum, e) =>
            sum + Math.min(e.ts + e.dur, end.ts) - Math.max(e.ts, start.ts),
          0,
        ) / 1000;
      results.push({
        mode,
        mount: start.name.replace(/^automark-mount-|-start$/g, ""),
        ms: (end.ts - start.ts) / 1000,
        gc,
        events: windows.length,
      });
    }
    await page.close();
  }
  if (results.length !== 48) throw Error("Incomplete trace");
  await writeFile("reports/montage-gc.json", JSON.stringify(results, null, 2));
} finally {
  await browser.close();
}
