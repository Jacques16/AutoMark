import { chromium } from "playwright-core";
import { writeFile } from "node:fs/promises";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
const results = [];
try {
  const pages = {};
  for (const [name, path] of Object.entries({
    stable: "../res/AutoMark.js",
    next: "dist/AutoMark.js",
  })) {
    const page = (pages[name] = await browser.newPage());
    await page.setContent('<div id="app"></div>');
    await page.addScriptTag({ path });
  }
  for (const size of [100, 1000, 5000]) {
    for (const page of Object.values(pages))
      await page.evaluate((size) => {
        window.view = AutoMark({
          el: "#app",
          data: { count: 0, version: 0 },
          frames: {
            button: { onclick: "{{ inc }}", textContent: "Local" },
            p: "{{ count }}",
            ul: {
              li: Array.from({ length: size }, (_, i) => ({
                textContent: "Produit " + i + " · version {{ version }}",
              })),
            },
          },
          dataActions: { inc: ({ count }) => ({ count: count + 1 }) },
        });
        const btn = document.querySelector("button"),
          p = document.querySelector("p");
        window.measure = () => {
          const before = +p.textContent,
            t = performance.now();
          for (let i = 0; i < 200; i++) btn.click();
          const ms = (performance.now() - t) / 200;
          if (+p.textContent !== before + 200) throw Error("Incorrect count");
          return ms;
        };
      }, size);
    for (let i = -3; i < 30; i++)
      for (const name of i % 2 ? ["stable", "next"] : ["next", "stable"]) {
        const ms = await pages[name].evaluate(() => measure());
        if (i >= 0) results.push({ size, name, ms });
      }
    for (const page of Object.values(pages))
      await page.evaluate(() => view.destroy());
  }
  await writeFile("reports/counter.json", JSON.stringify(results));
} finally {
  await browser.close();
}
