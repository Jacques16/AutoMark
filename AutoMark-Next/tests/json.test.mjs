import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { JSDOM } from "jsdom";
import Ajv from "ajv/dist/2020.js";
import { chromium, firefox, webkit } from "playwright-core";

const scripts = await Promise.all(
  ["AutoMark", "automark-json"].map((name) =>
    readFile("res/" + name + ".js", "utf8"),
  ),
);
const todo = JSON.parse(await readFile("example/json/todo.json", "utf8"));
function setup(bundles = scripts) {
  const { window } = new JSDOM("<main></main><aside>safe</aside>", {
    url: "https://host.test/",
    runScripts: "outside-only",
  });
  Object.assign(window, { structuredClone, TextEncoder });
  for (const code of bundles) window.eval(code);
  return window;
}
const spec = (frames, data = {}) => ({ version: 1, frames, data });
const corpus = [
  [spec({ script: "x" }), "UNKNOWN_TAG"],
  [spec({ p: "{{missing}}" }), "UNKNOWN_DATA_PATH"],
  [spec({ p: "[ invalid ]" }), "INVALID_EXPRESSION"],
  [spec({ button: { onclick: { toggle: "n" } } }, { n: 2 }), "TYPE_MISMATCH"],
  [spec({ button: { onclick: { call: "missing" } } }), "UNKNOWN_CAPABILITY"],
  [spec({ p: "x".repeat(201) }), "LIMIT_EXCEEDED"],
  [spec({ a: { href: "javascript:alert(1)" } }), "URL_NOT_ALLOWED"],
  [spec({ img: { src: "data:text/plain,bad" } }), "URL_NOT_ALLOWED"],
  [
    spec({ img: { src: "/p?x={{secret}}" } }, { secret: "a" }),
    "URL_NOT_ALLOWED",
  ],
  [spec({ img: { src: "https://other.test/a" } }), "URL_NOT_ALLOWED"],
  ...["position", "pointerEvents", "zIndex"].map((k) => [
    spec({ div: { style: { [k]: "fixed" } } }),
    "PROP_NOT_ALLOWED",
  ]),
  ...["url(/a)", "@import", "red;position:fixed"].map((color) => [
    spec({ div: { style: { color } } }),
    "PROP_NOT_ALLOWED",
  ]),
  ...[
    "id",
    "name",
    "dataset",
    "innerHTML",
    "$prop:href",
    "focus",
    "autofocus",
    "accesskey",
    "popover",
    "contenteditable",
    "onerror",
    "srcdoc",
  ].map((k) => [spec({ p: { [k]: "x" } }), "PROP_NOT_ALLOWED"]),
  ...["password", "hidden", "image", "file"].map((type) => [
    spec({ input: { type } }),
    "PROP_NOT_ALLOWED",
  ]),
  ...["__proto__", "prototype", "constructor"].map((k) => [
    '{"version":1,"data":{"' + k + '":{}},"frames":{"p":"ok"}}',
    "PROP_NOT_ALLOWED",
  ]),
  [
    spec(
      { input: { oninput: { set: { n: "{{$event.target}}" } } } },
      { n: "" },
    ),
    "UNKNOWN_DATA_PATH",
  ],
  [
    spec(
      { button: { onclick: { sequence: Array(21).fill({ toggle: "x" }) } } },
      { x: true },
    ),
    "LIMIT_EXCEEDED",
  ],
  [spec({ p: "x" }, { items: Array(1001).fill(0) }), "LIMIT_EXCEEDED"],
  [
    spec(Array.from({ length: 34 }).reduce((x) => ({ div: x }), { p: "x" })),
    "LIMIT_EXCEEDED",
  ],
  [spec({ p: "x" }, { x: "x".repeat(200000) }), "LIMIT_EXCEEDED"],
  ["{", "INVALID_JSON"],
];
test("reject corpus and preserve last valid view", () => {
  const w = setup(),
    host = w.document.querySelector("main");
  const r = w.AutoMark.json(spec({ p: "safe" }), { el: "main" });
  for (const [input, code] of corpus) {
    r.update(input);
    assert.equal(r.errors[0]?.code, code, JSON.stringify(input).slice(0, 120));
    assert.equal(host.textContent, "safe");
  }
  assert.equal(
    r.update(spec({ div: { "p/a~b": "x" } })).errors[0].path,
    "/frames/div/p~1a~0b",
  );
  r.destroy();
});
test("schema, prompt examples and differential rendering", () => {
  const w = setup(),
    api = w.AutoMark;
  const validate = new Ajv({ strict: false }).compile(api.schema());
  for (const input of [todo, ...JSON.parse(api.promptGuide()).examples]) {
    assert.ok(validate(input), JSON.stringify(validate.errors));
    const r = api.json(input, { el: "main" });
    assert.equal(r.errors.length, 0, JSON.stringify(r.errors));
    r.destroy();
  }
  const frames = { div: { p: "Hello {{name}}", strong: "ok" } },
    data = { name: "Ada" };
  api({ el: "aside", frames, data });
  const view = api({ mode: "json", el: "main", spec: spec(frames, data) });
  const a = w.document.querySelector("aside div"),
    b = w.document.querySelector("main div div");
  for (const el of [a, ...a.querySelectorAll("*")]) el.removeAttribute("id");
  assert.equal(a.outerHTML, b.outerHTML);
  view.destroy();
});
test("key identity, merge and nested budget", () => {
  const w = setup(),
    input = structuredClone(todo);
  input.data.todos = [1, 2].map((id) => ({
    id,
    text: String(id),
    done: false,
  }));
  const r = w.AutoMark.json(input, { el: "main" });
  const first = w.document.querySelector("li");
  input.data.todos.reverse();
  r.update(input);
  assert.equal(w.document.querySelectorAll("li")[1], first);
  first.click();
  assert.equal(r.getData().todos[1].done, true);
  r.update(input, { dataMerge: "keep" });
  assert.equal(r.getData().todos[1].done, true);
  r.update(input);
  assert.equal(r.getData().todos[1].done, false);
  const inner = input.frames.div.ul;
  const recursive = spec(
    {
      ul: {
        $repeat: {
          items: "todos",
          as: "other",
          key: "id",
          render: { li: { ul: inner } },
        },
      },
    },
    input.data,
  );
  assert.equal(
    w.AutoMark.json(recursive, { el: "main", limits: { nodes: 6 } }).errors[0]
      .code,
    "LIMIT_EXCEEDED",
  );
});
test("capabilities validate args, isolate results and discard late completions", async () => {
  const w = setup(),
    button = {
      onclick: { call: "save", args: { text: "{{draft}}" }, result: "status" },
    };
  let calls = 0,
    finish;
  const options = {
    el: "main",
    capabilities: {
      save: {
        params: { text: "string:max3" },
        run: () => {
          calls++;
          return new Promise((resolve) => {
            finish = resolve;
          });
        },
      },
    },
  };
  const input = spec({ button }, { draft: "long", status: "" });
  const r = w.AutoMark.json(input, options);
  w.document.querySelector("button").click();
  assert.equal(calls, 0);
  assert.equal(r.errors[0].code, "TYPE_MISMATCH");
  input.data.draft = "abc";
  r.update(input);
  w.document.querySelector("button").click();
  assert.equal(calls, 1);
  r.update(input);
  finish("late");
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(r.getData().status, "");
});
for (const [name, browserType] of Object.entries({ chromium, firefox, webkit }))
  test(name + " JSON policy, form, todo and DOM audit", async () => {
    const browser = await browserType.launch({
      executablePath: process.env[name.toUpperCase() + "_PATH"],
    });
    try {
      const page = await browser.newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.setContent("<main></main><aside>safe</aside>");
      for (const content of scripts) await page.addScriptTag({ content });
      const result = await page.evaluate(
        ({ todo, corpus }) => {
          const host = document.querySelector("main"),
            r = AutoMark.json(todo, { el: host });
          const field = host.querySelector("input");
          field.value = "{{draft}} [2+2] <img>";
          field.dispatchEvent(new Event("input"));
          host.querySelector("button").click();
          host.querySelector("li").click();
          const row = r.getData().todos[0];
          const style = getComputedStyle(host.firstChild);
          const contained = [style.contain, style.isolation, style.overflow];
          for (const [input, code] of corpus) {
            r.update(input);
            if (r.errors[0]?.code !== code)
              throw Error(code + JSON.stringify(r.errors));
          }
          r.update({
            version: 1,
            data: {},
            frames: { form: { button: { type: "submit", textContent: "ok" } } },
          });
          const prevented = !host
            .querySelector("form")
            .dispatchEvent(new Event("submit", { cancelable: true }));
          const examples = JSON.parse(AutoMark.promptGuide()).examples;
          for (let i = 0; i < 120; i++) {
            const input = structuredClone(examples[i % examples.length]);
            if (i % 3) input.frames["div" + i] = { ["onload" + i]: "bad" };
            r.update(input);
            if (Boolean(i % 3) !== !!r.errors.length)
              throw Error("mutation " + i);
            for (const node of host.querySelectorAll("*")) {
              if (!["DIV", "BUTTON", "P", "UL", "LI"].includes(node.tagName))
                throw Error(node.tagName);
              for (const key of node.getAttributeNames())
                if (
                  !["type", "hidden"].includes(key) &&
                  !(node === host.firstChild && key === "style")
                )
                  throw Error(key);
            }
          }
          r.destroy();
          return { row, contained, prevented, html: document.body.textContent };
        },
        { todo, corpus },
      );
      assert.equal(result.row.text, "{{draft}} [2+2] <img>");
      assert.equal(result.row.done, true);
      assert.ok(result.contained[0].includes("paint"));
      assert.deepEqual(result.contained.slice(1), ["isolate", "hidden"]);
      assert.equal(result.prevented, true);
      assert.equal(result.html, "safe");
      assert.deepEqual(errors, []);
    } finally {
      await browser.close();
    }
  });

test("schema-driven mutations, action levels, static URL policy and atomic updates", () => {
  const w = setup(),
    api = w.AutoMark;
  const options = {
    el: "main",
    classes: ["card"],
    urls: { origins: ["https://cdn.test"] },
  };
  const schema = api.schema(options);
  const view = api.json(spec({ p: "ok" }), options);
  let seed = 427;
  const choose = (values) =>
    values[(seed = (seed * 16807) % 2147483647) % values.length];
  const tags = Object.keys(schema.$defs).filter(
    (name) => schema.$defs[name].anyOf?.[1]?.properties,
  );
  for (let i = 0; i < 200; i++) {
    const tag = choose(tags);
    const frame = { title: "Title " + i };
    if (!["input", "img", "br", "textarea"].includes(tag))
      frame.textContent = "<b>literal</b>";
    const input = spec({ [tag]: frame });
    view.update(input);
    assert.equal(view.errors.length, 0, JSON.stringify(view.errors));
    const element = w.document.querySelector("main").firstChild.firstChild;
    assert.equal(element.localName, tag);
    assert.equal(element.childElementCount, 0);
    const key = choose([
      "innerHTML",
      "id",
      "onload",
      "dataset",
      "srcdoc",
      "accesskey",
      "style",
    ]);
    frame[key] = "bad";
    view.update(input);
    assert.equal(
      view.errors[0].code,
      key === "style" ? "TYPE_MISMATCH" : "PROP_NOT_ALLOWED",
    );
    assert.equal(element.isConnected, true);
  }
  view.update(spec({ img: { src: "https://cdn.test/logo" } }));
  assert.equal(view.errors[0].code, "URL_NOT_ALLOWED");
  view.update(spec({ a: { href: "/local", class: "card" } }));
  assert.equal(w.document.querySelector("a").href, "https://host.test/local");
  assert.equal(
    api.json(todo, { el: "main", level: 1 }).errors[0].code,
    "PROP_NOT_ALLOWED",
  );
  const action = spec(
    {
      button: {
        onclick: {
          sequence: [
            { set: { draft: "ok" } },
            { set: { count: "{{$event.value}}" } },
          ],
        },
      },
    },
    { draft: "", count: 1 },
  );
  view.update(action);
  w.document.querySelector("button").click();
  assert.equal(view.errors[0].code, "TYPE_MISMATCH");
  assert.equal(view.getData().draft, "");
});

test("remove by key, submit with capability and literal result", async () => {
  const w = setup();
  const frames = {
    form: {
      onsubmit: { call: "save", args: { text: "{{draft}}" }, result: "status" },
      button: { type: "submit" },
    },
    p: "{{status}}",
    ul: {
      $repeat: {
        items: "rows",
        as: "row",
        key: "id",
        render: {
          li: {
            textContent: "{{row.id}}",
            onclick: { remove: { to: "rows", where: { id: "{{row.id}}" } } },
          },
        },
      },
    },
  };
  const input = spec(frames, {
    draft: "note",
    status: "",
    rows: [{ id: 0 }, { id: 1 }],
  });
  const r = w.AutoMark.json(input, {
    el: "main",
    capabilities: {
      save: {
        params: { text: "string:max10" },
        run: ({ text }) => text + " {{draft}}",
      },
    },
  });
  assert.equal(r.errors.length, 0, JSON.stringify(r.errors));
  w.document.querySelector("li").click();
  assert.deepEqual(
    r
      .getData()
      .rows.map((x) => x.id)
      .join(","),
    "1",
  );
  const submit = new w.Event("submit", { cancelable: true });
  w.document.querySelector("form").dispatchEvent(submit);
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(submit.defaultPrevented, true);
  assert.equal(w.document.querySelector("p").textContent, "note {{draft}}");
});

test("production runtime gzip artifact enforces the same policy", async () => {
  const { gunzipSync } = await import("node:zlib");
  const compressed = await readFile("dist/automark-json.runtime.js.gz");
  const code = gunzipSync(compressed).toString();
  assert.equal(code, await readFile("dist/automark-json.runtime.js", "utf8"));
  const w = setup([scripts[0], code]);
  const r = w.AutoMark.json(todo, { el: "main" });
  w.document.querySelector("button").click();
  assert.equal(r.getData().todos.length, 1);
  for (const [input, code] of corpus)
    assert.equal(r.update(input).errors[0]?.code, code);
});

test("restoring a session preserves old IDs and generates fresh ones", () => {
  const w = setup();
  const view = w.AutoMark.json(todo, { el: "main" });
  const add = () => w.document.querySelector("button").click();
  add();
  add();
  const data = view.getData();
  view.destroy();
  const restored = w.AutoMark.json({ ...todo, data }, { el: "main" });
  add();
  const ids = restored.getData().todos.map(({ id }) => id);
  assert.deepEqual(
    Array.from(ids.slice(0, 2)),
    Array.from(data.todos, ({ id }) => id),
  );
  assert.equal(new Set(ids).size, 3);
  assert.equal(restored.errors.length, 0);
});

test("a pending capacity result preserves concurrent input and skips the remaining sequence", async () => {
  const w = setup();
  let finish;
  const view = w.AutoMark.json(
    spec(
      {
        input: {
          value: "{{draft}}",
          oninput: { set: { draft: "{{$event.value}}" } },
        },
        button: {
          onclick: {
            sequence: [
              { set: { before: true } },
              { call: "save", result: "status" },
              { set: { after: true } },
            ],
          },
        },
        p: "{{status}}",
      },
      { draft: "", status: "", before: false, after: false },
    ),
    {
      el: "main",
      capabilities: {
        save: {
          run: () =>
            new Promise((resolve) => {
              finish = resolve;
            }),
        },
      },
    },
  );
  w.document.querySelector("button").click();
  const input = w.document.querySelector("input");
  input.value = "concurrent";
  input.dispatchEvent(new w.Event("input"));
  finish("Enregistrée");
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(w.document.querySelector("p").textContent, "Enregistrée");
  assert.equal(view.getData().draft, "concurrent");
  assert.equal(view.getData().before, false);
  assert.equal(view.getData().after, false);
  assert.equal(view.errors.length, 0);
  w.document.querySelector("button").click();
  finish("Deuxième");
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(view.getData().before, true);
  assert.equal(view.getData().after, true);
  w.document.querySelector("button").click();
  view.destroy();
  finish("Caduc");
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(w.document.querySelector("p"), null);
});

test("incompatible cores fail at load with an explicit diagnostic", () => {
  const w = setup([]);
  for (const core of [undefined, {}]) {
    w.AutoMark = core;
    assert.throws(() => w.eval(scripts[1]), /missing AutoMark\.compile/);
  }
});

test("validated styles and containment work under strict CSP", async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
  });
  try {
    const page = await browser.newPage();
    await page.route("https://json.test/**", async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === "/")
        return route.fulfill({
          contentType: "text/html",
          headers: {
            "Content-Security-Policy":
              "default-src 'none'; script-src 'self'; style-src 'self'; require-trusted-types-for 'script'; trusted-types 'none'",
          },
          body: '<main></main><script src="/core.js"></script><script src="/json.js"></script>',
        });
      return route.fulfill({
        contentType: "text/javascript",
        body: scripts[path === "/core.js" ? 0 : 1],
      });
    });
    await page.goto("https://json.test/");
    const styles = await page.evaluate(() => {
      const input = (style) => ({
        version: 1,
        data: {},
        frames: { p: { textContent: "ok", ...(style && { style }) } },
      });
      const view = AutoMark.json(input({ color: "red", fontWeight: "bold" }), {
        el: "main",
      });
      const node = document.querySelector("p");
      const initial = [
        getComputedStyle(node).color,
        getComputedStyle(node.parentNode).contain,
      ];
      view.update(input({ color: "blue" }));
      const updated = [getComputedStyle(node).color, node.style.fontWeight];
      view.update(input());
      return [...initial, ...updated, node.style.color];
    });
    assert.deepEqual(styles, [
      "rgb(255, 0, 0)",
      "layout paint",
      "rgb(0, 0, 255)",
      "",
      "",
    ]);
  } finally {
    await browser.close();
  }
});

test("pending results follow keys in nested repeats and silently ignore removed rows", async () => {
  const w = setup();
  const errors = [];
  let finish;
  const view = w.AutoMark.json(
    spec(
      {
        buttonRemoveGroup: {
          textContent: "Remove group",
          onclick: { remove: { to: "groups", where: { id: "first" } } },
        },
        ul: {
          $repeat: {
            items: "groups",
            as: "group",
            key: "id",
            render: {
              li: {
                ol: {
                  $repeat: {
                    items: "group.todos",
                    as: "todo",
                    key: "id",
                    render: {
                      li: {
                        buttonSave: {
                          textContent: "Save",
                          onclick: { call: "save", result: "todo.status" },
                        },
                        buttonToggle: {
                          textContent: "Toggle",
                          onclick: { toggle: "todo.done" },
                        },
                        buttonRemove: {
                          textContent: "Remove row",
                          onclick: {
                            remove: {
                              to: "group.todos",
                              where: { id: "{{todo.id}}" },
                            },
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
      {
        groups: [
          { id: "first", todos: [{ id: 1, done: false, status: "" }] },
          { id: "second", todos: [{ id: 1, done: false, status: "" }] },
        ],
      },
    ),
    {
      el: "main",
      onInvalid: (issues) => errors.push(...issues),
      capabilities: {
        save: {
          run: () =>
            new Promise((resolve) => {
              finish = resolve;
            }),
        },
      },
    },
  );
  const click = (label, last = false) => {
    const buttons = Array.from(w.document.querySelectorAll("button")).filter(
      (button) => button.textContent === label,
    );
    buttons.at(last ? -1 : 0).click();
  };
  click("Save", true);
  click("Toggle", true);
  click("Remove group");
  finish("saved");
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(view.getData().groups[0].id, "second");
  assert.equal(view.getData().groups[0].todos[0].status, "saved");
  assert.equal(view.getData().groups[0].todos[0].done, true);
  click("Save");
  click("Remove row");
  finish("stale");
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(view.getData().groups[0].todos.length, 0);
  assert.equal(view.errors.length, 0);
  assert.deepEqual(errors, []);
});

test("scalar input refreshes dependent lists and preserves independent list actions", () => {
  const w = setup();
  const data = { draft: "", rows: [{ id: 0, done: false }] };
  const view = w.AutoMark.json(
    spec(
      {
        input: {
          value: "{{draft}}",
          oninput: { set: { draft: "{{$event.value}}" } },
        },
        ul: {
          $repeat: {
            items: "rows",
            as: "row",
            key: "id",
            render: {
              li: {
                textContent: "{{row.done}}",
                onclick: { toggle: "row.done" },
              },
            },
          },
        },
        ol: {
          $repeat: {
            items: "rows",
            as: "row",
            key: "id",
            render: { li: "{{draft}} {{row.done}}" },
          },
        },
      },
      data,
    ),
    { el: "main" },
  );
  const independent = w.document.querySelector("ul li");
  const dependent = w.document.querySelector("ol li");
  const input = w.document.querySelector("input");
  input.value = "bonjour";
  input.dispatchEvent(new w.Event("input"));
  assert.equal(w.document.querySelector("ul li"), independent);
  assert.equal(w.document.querySelector("ol li"), dependent);
  assert.equal(dependent.textContent, "bonjour false");
  independent.click();
  assert.equal(independent.textContent, "true");
  assert.equal(dependent.textContent, "bonjour true");
  assert.equal(view.getData().draft, "bonjour");
  assert.equal(data.rows[0].done, false);
});

test("scalar input checks the cumulative UTF-8 size and rejects atomically", () => {
  const w = setup();
  const view = w.AutoMark.json(
    spec(
      {
        input: { oninput: { set: { draft: "{{$event.value}}" } } },
        p: "{{draft}}",
      },
      { draft: "", unused: "x".repeat(500) },
    ),
    { el: "main", limits: { bytes: 800 } },
  );
  const input = w.document.querySelector("input");
  input.value = "é".repeat(200);
  input.dispatchEvent(new w.Event("input"));
  assert.equal(view.errors[0]?.code, "LIMIT_EXCEEDED");
  assert.equal(view.getData().draft, "");
  assert.equal(w.document.querySelector("p").textContent, "");
  input.value = "é".repeat(100);
  input.dispatchEvent(new w.Event("input"));
  assert.equal(view.errors.length, 0);
  assert.equal(view.getData().draft, input.value);
});
