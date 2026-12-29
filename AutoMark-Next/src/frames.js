import { rawFrame } from "./frame-state.js";
const repetitions = new WeakMap();
const ids = new WeakMap();
let serial = 0;
const tags = new Set(
  "a abbr address article aside audio b blockquote br button canvas caption code col colgroup datalist dd details dialog div dl dt em fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 header hr i img input label legend li main mark menu meter nav ol optgroup option output p picture pre progress section select small source span strong sub summary sup table tbody td textarea tfoot th thead time tr ul video".split(
    " ",
  ),
);
export function repeat(items, render, keyOf) {
  if (
    typeof render !== "function" ||
    (keyOf !== undefined && typeof keyOf !== "function")
  )
    throw new TypeError("Expected repeat callbacks");
  const keys = new Map(),
    seen = new Set();
  const rows = Array.from(items, (item, i) => {
    const row = render(item, i);
    if (!row || Object.keys(row).length !== 1 || !tagOf(Object.keys(row)[0]))
      throw new TypeError("Expected one element frame");
    if (!keyOf) return row;
    const key = keyOf(item, i);
    if (typeof key !== "string" && !Number.isFinite(key))
      throw new TypeError("Invalid repeat key");
    if (seen.has(key)) throw new TypeError("Duplicate repeat key " + key);
    seen.add(key);
    const copy = { ...row };
    keys.set(copy, typeof key + ":" + key);
    return copy;
  });
  repetitions.set(rows, keys);
  return rows;
}
const domProperties = new Set([
  "colSpan", "inputMode", "formAction", "formMethod", "formEnctype",
  "formTarget", "formNoValidate",
]);
function tagOf(name) {
  const tag = name.match(/^[a-z]+[1-6]?/)?.[0];
  return tags.has(tag) ? tag : null;
}
function identity(item) {
  if (!item || typeof item !== "object") return typeof item + ":" + item;
  if (!ids.has(item)) ids.set(item, ++serial);
  return ids.get(item);
}
const emptyChildren = new Map();
function plan() {
  return { children: emptyChildren, props: Object.create(null) };
}
export function describe(frames, snapshots) {
  const root = plan();
  const tagsByName = new Map();
  function add(parent, name, value, key = name, knownTag) {
    value = rawFrame(value);
    if (snapshots && Array.isArray(value)) snapshots.set(value, value.slice());
    let tag = knownTag;
    if (!tag) {
      if (!tagsByName.has(name)) tagsByName.set(name, tagOf(name));
      tag = tagsByName.get(name);
    }
    if (!tag) {
      parent.props[name] = value;
      return;
    }
    const repeated = repetitions.get(value);
    if (Array.isArray(value) && !repeated) {
      const occurrences = new Map();
      for (const entry of value) {
        const item = rawFrame(entry);
        const id = identity(item),
          n = occurrences.get(id) || 0;
        occurrences.set(id, n + 1);
        add(parent, name, item, key + ":" + id + ":" + n, tag);
      }
      return;
    }
    const keys =
      value && typeof value === "object" && !repeated ? Object.keys(value) : [];
    const textOnly = keys.length === 1 && keys[0] === "textContent";
    if (
      value &&
      typeof value === "object" &&
      !repeated &&
      !textOnly &&
      keys.some((k) => /^\d+$/.test(k))
    ) {
      for (const [i, item] of Object.entries(value))
        add(parent, name, item, key + ":" + i);
      return;
    }
    let child = parent.children.get(key);
    if (!child) {
      child = {
        tag,
        name,
        children: emptyChildren,
        props: Object.create(null),
      };
      if (parent.children === emptyChildren) parent.children = new Map();
      parent.children.set(key, child);
    }
    if (repeated) {
      const seen = new Map();
      for (const entry of value) {
        const row = rawFrame(entry);
        const k = Object.keys(row)[0],
          id = repeated.get(row) ?? identity(row),
          n = seen.get(id) || 0;
        seen.set(id, n + 1);
        add(child, k, row[k], k + ":" + id + ":" + n);
        // Preserve nested property names, order, array lengths and null.
        // Scalar values become 0 after any toJSON conversion. Changing a
        // label keeps the row; changing a nested key replaces its structure.
        if (repeated.has(row))
          child.children.get(k + ":" + id + ":" + n).shape = JSON.stringify(
            row,
            (_, v) => (typeof v === "object" ? v : 0),
          );
      }
    } else if (value && typeof value === "object") {
      child.source = value;
      if (textOnly) {
        const text = rawFrame(value.textContent);
        if (snapshots && Array.isArray(text)) snapshots.set(text, text.slice());
        child.props.textContent = text;
      } else populate(child, value, keys);
    } else child.props.textContent = value;
    return child;
  }
  function populate(parent, object, keys = Object.keys(object)) {
    for (const key of keys) {
      const parts = key.split(".");
      let target = parent;
      for (const part of parts.slice(0, -1)) {
        if (!tagOf(part)) throw new TypeError("INVALID_FRAME " + key);
        target = add(target, part, {});
      }
      const name = parts.at(-1);
      if (target !== root && domProperties.has(name)) target.props[name] = object[key];
      else if (name.startsWith("$prop:")) target.props[name.slice(6)] = object[key];
      else add(target, name, object[key]);
    }
  }
  populate(root, frames);
  return root;
}
