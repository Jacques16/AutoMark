import { chromium } from "playwright-core";
import { writeFile, readFile } from "node:fs/promises";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
const samples = [];
try {
  const pages = {};
  for (const [engine, path] of Object.entries({
    stable: "../res/AutoMark.js",
    next: "dist/AutoMark.js",
  })) {
    const page = (pages[engine] = await browser.newPage());
    await page.route("http://localhost/**", (r) =>
      r.fulfill({ contentType: "text/html", body: '<main id="app"></main>' }),
    );
    await page.goto("http://localhost/");
    await page.addScriptTag({ path });
    await page.addScriptTag({ path: "benchmark/profile-fixture.js" });
    const code = await readFile(path, "utf8");
    await page.evaluate((code) => {
      const script = document.createElement("script");
      script.text = code;
      window.script = script;
    }, code);
  }
  for (const scenario of ["load", "resize", "reorder", "route", "batch"]) {
    for (const page of Object.values(pages)) {
      if (scenario === "resize" || scenario === "reorder")
        await page.evaluate(async (scenario) => {
          document.body.innerHTML = '<main id="app"></main>';
          window.fixture = prepareProfile({ size: 100, depth: 0, scenario });
          await fixture.mount();
        }, scenario);
      if (scenario === "route") {
        await page.addScriptTag({ path: "example/.generated/page.js" });
        await page.evaluate(() => {
          document.body.innerHTML = '<main id="app"></main>';
          window.router = page.create();
          window.page = router;
          AutoMark({
            el: "#app",
            frames: { section: "" },
            page: {
              view: "section",
              routes: ["a", "b"].map((k) => ({
                path: "/" + k,
                name: k,
                temp: { p: k },
              })),
            },
          });
        });
      }
      if (scenario === "batch")
        await page.evaluate(() => {
          document.body.innerHTML = '<main id="app"></main>';
          AutoMark({
            el: "#app",
            data: { n: 0 },
            frames: {
              p: "{{ n }}",
              button: {
                onclick() {
                  for (let i = 0; i < 100; i++) this.n++;
                },
              },
            },
          });
        });
    }
    for (let i = -3; i < 30; i++)
      for (const engine of i % 2 ? ["stable", "next"] : ["next", "stable"]) {
        const values = await pages[engine].evaluate(async (scenario) => {
          if (scenario === "load") {
            const s = script.cloneNode(true);
            const t = performance.now();
            document.head.append(s);
            const load = performance.now() - t;
            s.remove();
            return { load };
          }
          if (scenario === "resize")
            return {
              add: await fixture.update("add"),
              remove: await fixture.update("remove"),
            };
          if (scenario === "reorder")
            return {
              reverse: await fixture.update("reverse"),
              swap: await fixture.update("swap"),
            };
          if (scenario === "batch") {
            const button = document.querySelector("button"),
              before = +document.querySelector("p").textContent;
            const t = performance.now();
            button.click();
            const batch = performance.now() - t;
            if (+document.querySelector("p").textContent !== before + 100)
              throw Error("batch");
            return { batch };
          }
          const t = performance.now();
          router.show("/a");
          await Promise.resolve();
          router.show("/b");
          await Promise.resolve();
          const route = (performance.now() - t) / 2;
          if (document.querySelector("p")?.textContent !== "b")
            throw Error("route " + document.body.innerHTML);
          return { route };
        }, scenario);
        if (i >= 0) samples.push({ engine, ...values });
      }
    console.log(scenario);
    await writeFile("reports/operations.json", JSON.stringify(samples));
  }
} finally {
  await browser.close();
}
