import test from "node:test";
import assert from "node:assert/strict";
import { compile, pathOf } from "../src/compiler.js";
import { reactive } from "../src/reactivity.js";
import { describe, repeat } from "../src/frames.js";
import { actionSnapshot, allowed, safeStyle } from "../src/security.js";
import AutoMark, { AutoMark as named } from "../dist/AutoMark.esm.js";

test("ES module has both exports and no global side effect", () => {
  assert.equal(AutoMark, named);
  assert.equal(globalThis.AutoMark, undefined);
});
test("precedence and short-circuit ternary", () => {
  assert.equal(compile("[ 2 + 3 * 4 ]")({}), 14);
  assert.equal(compile("[ (2 + 3) * 4 ]")({}), 20);
  assert.equal(
    compile('[ !{{ ready }} ? "ok" : {{ danger() }} ]')({
      ready: false,
      methods: {
        danger() {
          throw Error();
        },
      },
    }),
    "ok",
  );
});
test("literal data are never evaluated twice", () => {
  const value = "[ 4 * 3 ] {{ other }}";
  assert.equal(compile('[ true ? "{{ name }}" : "" ]')({ name: value }), value);
});
test("grammar rejects unsupported operations and inherited paths", () => {
  for (const name of ["prototype", "user.constructor", "__proto__", "foo(x)"])
    assert.throws(() => pathOf(name), SyntaxError);
  for (const code of [
    "[ invalid ]",
    "[ 2 + ]",
    "[ true ? 1 ]",
    "[ 2 3 ]",
    "[ (1 ]",
  ])
    assert.throws(() => compile(code), SyntaxError);
  assert.equal(
    compile("{{ hidden }}")(Object.create({ hidden: 1 })),
    undefined,
  );
});
test("conditional dependencies unsubscribe after branch changes", async () => {
  const s = reactive({ a: true, x: 1, y: 2 });
  const seen = [];
  const off = s.effect(() => seen.push(s.data.a ? s.data.x : s.data.y));
  s.data.x = 4;
  s.data.x = 5;
  await Promise.resolve();
  s.data.a = false;
  s.flush();
  s.data.x++;
  s.flush();
  s.data.y++;
  s.flush();
  off();
  s.data.y++;
  s.flush();
  assert.deepEqual(seen, [1, 5, 2, 3]);
});
test("nested state replacement and array length", async () => {
  const s = reactive({ a: { items: [] } });
  let length = 0;
  s.effect(() => (length = s.data.a.items.length));
  s.data.a.items.push("A");
  await Promise.resolve();
  assert.equal(length, 1);
  s.data.a = { items: [1, 2] };
  s.flush();
  assert.equal(length, 2);
  s.stop();
  s.data.a.items.pop();
  s.flush();
  assert.equal(length, 2);
});
test("keys distinguish number and string, reject duplicates and invalid roots", () => {
  const render = (x) => ({ li: String(x) });
  assert.equal(
    describe({ ul: repeat([1, "1"], render, (x) => x) }).children.get("ul")
      .children.size,
    2,
  );
  assert.throws(() => repeat([1, 1], render, (x) => x), /Duplicate/);
  assert.throws(() => repeat([1], render, () => NaN), /Invalid/);
  assert.throws(() => repeat([1], () => ({ p: "", span: "" })), TypeError);
});
test("attribute policy", () => {
  assert.equal(allowed("src", "data:text/plain,example"), false);
  assert.equal(allowed("HREF", "/catalogue"), true);
  assert.equal(allowed("onClick", ""), false);
  assert.equal(allowed("srcdoc", ""), false);
});
test("shape preserves nested keys, array sizes and null, not scalar values", () => {
  const shape = (value) =>
    [
      ...describe({
        ul: repeat(
          [value],
          (v) => ({ li: { a: v } }),
          () => 1,
        ),
      })
        .children.get("ul")
        .children.values(),
    ][0].shape;
  assert.equal(shape({ x: 1 }), shape({ x: 2 }));
  assert.notEqual(shape({ x: 1 }), shape({ y: 2 }));
  assert.equal(shape([1, 2]), shape([7, 8]));
  assert.notEqual(shape([1]), shape([1, 2]));
  assert.notEqual(shape(null), shape(0));
  assert.equal(shape(new Date(1)), shape(new Date(2)));
});
test("null items are valid, missing frames and missing keys are not", () => {
  for (const item of [null, undefined]) {
    assert.deepEqual(
      repeat([item], (x) => ({ li: x ?? "vide" })),
      [{ li: "vide" }],
    );
    assert.throws(() => repeat([0], () => item), TypeError);
    assert.throws(
      () =>
        repeat(
          [0],
          () => ({ li: "ok" }),
          () => item,
        ),
      TypeError,
    );
  }
});
test("same root, new array contents", () => {
  const frames = { ul: { li: [{ textContent: "A" }] } };
  const count = () => describe(frames).children.get("ul").children.size;
  assert.equal(count(), 1);
  frames.ul.li.push({ textContent: "B" });
  assert.equal(count(), 2);
  frames.ul = { li: [] };
  assert.equal(count(), 0);
});
test("composed text, arithmetic, special names and unsupported nested calls", () => {
  const ctx = { a: 2, b: 3, $foo: 7, _bar: 8 };
  assert.equal(compile("{{ a }} + {{ b }}")(ctx), "2 + 3");
  assert.equal(compile("[ {{ a }} + {{ b }} ]")(ctx), 5);
  assert.equal(compile("{{ $foo }}-{{ _bar }}")(ctx), "7-8");
  assert.equal(compile("{{ a.b$c }}")({ a: { b$c: 42 } }), 42);
  assert.equal(compile("{{ fn({{ a }}) }}")(ctx), "{{ fn(2) }}");
  assert.throws(() => compile("{{ fn(a) }}"), SyntaxError);
});

test("bindings receive the context as both argument and receiver", () => {
  const ctx = { count: 4 };
  assert.equal(compile((c) => c.count)(ctx), 4);
  assert.equal(
    compile(function (c) {
      return c === this;
    })(ctx),
    true,
  );
});

test("string expressions support escaped brackets and lazy logical operators", () => {
  assert.equal(compile(String.raw`\[note\]`)({}), "[note]");
  assert.equal(compile('[ true ? "[note]" : "" ]')({}), "[note]");
  const ctx = {
    limit: 4,
    get bad() {
      throw new Error("eager");
    },
  };
  assert.equal(
    compile("[ 7 % 3 <= {{ limit }} && (null ?? 3) >= 3 ]")(ctx),
    true,
  );
  assert.equal(compile("[ true || {{ bad }} ]")(ctx), true);
  assert.equal(compile("[ false && {{ bad }} ]")(ctx), false);
});

test("action snapshots isolate Maps, arrays, and cycles and reject shared buffers", () => {
  const data = { rows: new Map([["A", [1]]]) };
  data.self = data;
  const snapshot = actionSnapshot(data);
  snapshot.rows.get("A").push(2);
  assert.deepEqual(data.rows.get("A"), [1]);
  assert.equal(snapshot.self.self, snapshot.self);
  assert.equal(Object.isFrozen(snapshot), true);
  assert.throws(
    () =>
      actionSnapshot({
        rows: new Map([["A", new Uint8Array(new SharedArrayBuffer(1))]]),
      }).rows,
    /SHARED_ACTION_DATA/,
  );
});

test("inline style filter admits ordinary colors and rejects external resources", () => {
  assert.equal(safeStyle("color: rgb(0 0 0)"), "color: rgb(0 0 0)");
  assert.equal(safeStyle("background: url(/asset)"), "");
  assert.equal(safeStyle("background: var(--image)"), "");
});

test("actions skip untouched data and isolate accessed branches", () => {
  const data = { count: 1, fn() {}, get unused() { throw Error("unexpected read"); } };
  assert.equal(actionSnapshot(data).count, 1);
});

test("templates reject reserved paths, functions and their properties", () => {
  const fn = () => "private";
  const data = { methods: { title: "private" }, frames: { title: "private" }, fn, nested: { fn } };
  for (const key of ["methods.title", "frames.title", "fn", "fn.name", "nested.fn"])
    assert.equal(compile("{{" + key + "}}")(data), undefined);
  assert.equal(compile('[ {{fn}} ?? "missing" ]')(data), "missing");
});
