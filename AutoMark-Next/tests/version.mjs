import { chromium } from "playwright-core";
import { writeFile } from "node:fs/promises";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
try {
  const page = await browser.newPage();
  await page.setContent("<main></main>");
  await page.addScriptTag({ path: "dist/AutoMark.min.js" });
  const results = [];
  for (const size of [500, 5000]) {
    const run = await page.evaluate((size) => {
      const variants = ["method", "version", "action"].map((kind) => {
        const host = document.createElement("div");
        host.id = kind;
        document.body.append(host);
        let reads = 0;
        const items = Array.from({ length: size }, (_, i) => ({
          textContent: "Produit " + i,
        }));
        const view = AutoMark({
          el: "#" + kind,
          data: { count: 0 },
          frames: {
            get ul() {
              reads++;
              return { li: items };
            },
            p: "{{ count }}",
            button: {
              onclick:
                kind === "action"
                  ? "{{ inc }}"
                  : function () {
                      this.count++;
                    },
            },
          },
          framesVersion: kind === "version" ? () => 0 : undefined,
          dataActions: { inc: ({ count }) => ({ count: count + 1 }) },
        });
        const button = host.querySelector("button");
        return { kind, view, host, button, reads: () => reads, ms: [] };
      });
      for (let i = 0; i < 33; i++)
        for (let j = 0; j < 3; j++) {
          const v = variants[(i + j) % 3],
            t = performance.now();
          v.button.click();
          const elapsed = performance.now() - t;
          if (
            v.host.querySelector("p").textContent !== String(i + 1) ||
            v.host.querySelector("ul").children.length !== size
          )
            throw Error(v.kind);
          if (i >= 3) v.ms.push(elapsed);
        }
      return variants.map((v) => {
        const reads = v.reads();
        v.view.destroy();
        v.host.remove();
        if (reads !== 1) throw Error("Unexpected traversal count");
        return { kind: v.kind, reads, ms: v.ms };
      });
    }, size);
    results.push({ size, run });
  }
  await writeFile("reports/version.json", JSON.stringify(results, null, 2));
} finally {
  await browser.close();
}
