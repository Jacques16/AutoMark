import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.setContent("<main></main>");
  await page.addScriptTag({ path: "dist/AutoMark.min.js" });
  const result = await page.evaluate(async () => {
    const host = document.querySelector("main"),
      checks = [];
    let reads = 0,
      ctx,
      command;
    const items = [{ textContent: "A" }, { textContent: "B" }];
    const frames = {
      get header() {
        reads++;
        return "Test";
      },
      ul: { li: items },
      p: "{{ count }}",
      span: "{{ count }}",
      section: { xmodel: "box", strong: "initial" },
      button: {
        onclick() {
          ctx = this;
          command.call(this);
        },
      },
    };
    const view = AutoMark({ el: "main", data: { count: 0 }, frames });
    const button = host.querySelector("button");
    const nodes = () => [...host.querySelectorAll("li")];
    const [first, second] = nodes();
    function check(condition, label) {
      if (!condition) throw Error(label);
      checks.push(label);
    }
    function click(fn) {
      command = fn;
      button.click();
    }
    click(function () {
      this.count++;
      this.count++;
    });
    check(
      reads === 1 &&
        host.querySelector("p").textContent === "2" &&
        host.querySelector("span").textContent === "2",
      "data only",
    );
    const observer = new MutationObserver(() => {});
    observer.observe(host, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
    });
    click(function () {
      this.frames.p = this.frames.p;
      this.count = this.count;
      delete this.frames.absent;
    });
    check(reads === 1 && observer.takeRecords().length === 0, "no-op");
    click(function () {
      this.frames.ul.li.reverse();
      this.frames.ul.li[0].textContent = "B2";
      this.count++;
    });
    check(
      reads === 2 &&
        nodes()[0] === second &&
        nodes()[1] === first &&
        second.textContent === "B2" &&
        host.querySelector("p").textContent === "3",
      "mixed and batched",
    );
    click(function () {
      this.box.strong = "updated";
      delete this.frames.span;
    });
    check(
      reads === 3 &&
        !host.querySelector("span") &&
        host.querySelector("strong").textContent === "updated",
      "model and deletion",
    );
    click(function () {
      items.push({ textContent: "C" });
    });
    click(function () {
      items.reverse();
      this.count++;
    });
    check(
      reads === 5 && nodes()[0].textContent === "C" && nodes()[2] === second,
      "external list",
    );
    click(function () {
      items[0].textContent = "raw";
      this.$refreshFrames();
    });
    check(nodes()[0].textContent === "raw", "explicit refresh");
    const before = reads;
    ctx.frames.ul.li.splice(0, 1);
    ctx.frames.ul.li.push({ textContent: "D" });
    await Promise.resolve();
    check(
      reads === before + 1 && nodes().at(-1).textContent === "D",
      "deferred grouped updates",
    );
    ctx.frames = { h1: "{{ count }}" };
    await Promise.resolve();
    check(
      host.textContent === "4" && host.firstElementChild.localName === "h1",
      "replace root",
    );
    ctx.frames.h1 = "should not mount";
    view.destroy();
    await Promise.resolve();
    check(!host.childNodes.length, "destroy before queued flush");
    const other = AutoMark({
      el: "main",
      framesVersion: () => 0,
      frames: {
        p: "A",
        button: {
          onclick() {
            this.frames.p = "B";
          },
        },
      },
    });
    host.querySelector("button").click();
    check(
      host.querySelector("p").textContent === "B",
      "proxied edits override unchanged version",
    );
    other.destroy();
    return checks;
  });
  assert.deepEqual(errors, []);
  assert.equal(result.length, 10);
  console.log(result.join("\n"));
} finally {
  await browser.close();
}
