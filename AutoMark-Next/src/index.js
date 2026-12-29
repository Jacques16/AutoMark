import { frameState, rawFrame, listsChanged } from "./frame-state.js";
import { describe, repeat } from "./frames.js";
import { compile, pathOf } from "./compiler.js";
import { actionSnapshot, allowed, markup, safeStyle } from "./security.js";
import { reactive } from "./reactivity.js";
import { routes } from "./router.js";

const emptyChildren = new Map();
let serial = 0,
  active,
  viewIndex = 0;
const methods = new Set([
  "setAttribute",
  "removeAttribute",
  "toggleAttribute",
  "setCustomValidity",
  "setSelectionRange",
  "focus",
  "blur",
  "select",
  "showModal",
]);
function invoke(owner, callback) {
  const prev = active;
  active = owner;
  try {
    return callback();
  } finally {
    active = prev;
  }
}
function stopText() {
  const { group } = this;
  group.entries.delete(this);
  if (!group.entries.size) group.release();
}
function release(record) {
  if (record.released) return;
  record.released = true;
  let failure;
  const dispose = (fn) => {
    try {
      fn();
    } catch (error) {
      failure ??= { error };
    }
  };
  for (const child of record.children.values()) dispose(() => release(child));
  record.textBinding?.stop?.();
  if (record.bindings)
    for (const binding of record.bindings.values())
      if (binding.stop) dispose(() => binding.stop());
  for (const sheet of record.sheets ?? []) sheet.remove();
  record.node.remove();
  if (failure) throw failure.error;
}
function mount(options, index) {
  const slot = viewIndex++;
  const {
    el,
    name,
    frames = {},
    css = {},
    methods: api = {},
    dataActions: actions = {},
  } = options;
  function report(code, path, message, error = false) {
    if (options.dev)
      console[error ? "error" : "warn"](
        "[AutoMark dev] " +
          code +
          " · instance " +
          index +
          " · " +
          path +
          " · " +
          message,
      );
  }
  let host;
  try {
    host = document.querySelector(
      el ?? 'view-marker[name="' + CSS.escape(name) + '"]',
    );
  } catch {
    return report("INVALID_SELECTOR", "el", "Check selector", true);
  }
  if (!host)
    return report("TARGET_NOT_FOUND", "el", "Mount after the target exists");
  const state = reactive(options.data ?? {}, onError),
    cleanup = [],
    timers = new Set(),
    removed = new WeakSet();
  const tree = frameState(frames, invalidateFrames);
  const apiContext = Object.assign(Object.create(null), api, { methods: api });
  Object.defineProperty(apiContext, "frames", {
    enumerable: true,
    get: () => tree.root,
    set: (value) => {
      tree.root = value;
    },
  });
  apiContext.$refreshFrames = invalidateFrames;
  const ctx = new Proxy(apiContext, {
    get(target, key) {
      if (Reflect.has(target, key)) return target[key];
      const value = state.data[key];
      return Object.hasOwn(state.data, key) ? value : undefined;
    },
    getOwnPropertyDescriptor(target, key) {
      const desc = Reflect.getOwnPropertyDescriptor(target, key);
      if (desc) return desc;
      const dataProp = Reflect.getOwnPropertyDescriptor(state.data, key);
      if (dataProp) return { ...dataProp, configurable: true };
      // Register missing keys too so an interpolation reacts to their addition.
      void state.data[key];
    },
    has(target, key) {
      return Reflect.has(target, key) || Object.hasOwn(state.data, key);
    },
    ownKeys(target) {
      return [
        ...new Set([
          ...Reflect.ownKeys(target),
          ...Reflect.ownKeys(state.data),
        ]),
      ];
    },
    set(target, key, value) {
      if (Reflect.has(target, key)) return Reflect.set(target, key, value);
      state.data[key] = value;
      return true;
    },
    deleteProperty(target, key) {
      return Reflect.has(target, key)
        ? Reflect.deleteProperty(target, key)
        : Reflect.deleteProperty(state.data, key);
    },
  });
  const root = { node: host, children: new Map() },
    owner = { timers, run, get dead() { return dead; } };
  for (const name of ["setTimeout", "setInterval"])
    apiContext["$" + name] = (fn, ms, ...args) => schedule(owner, name, fn, ms, args);
  let revision,
    dirty = true,
    queued = false,
    running = 0,
    snapshots = new Map();
  function invalidateFrames() {
    if (dead) return;
    dirty = true;
    if (running || queued) return;
    queued = true;
    queueMicrotask(() => {
      queued = false;
      if (dirty && !dead) safely(render);
    });
  }
  const pendingRecords = new Set();
  let afterPatch = [];
  function onError(error) {
    if (typeof api.onerror !== "function") throw error;
    invoke(owner, () => api.onerror.call(ctx, error, ctx));
  }
  function safely(fn) {
    try {
      return fn();
    } catch (error) {
      return onError(error);
    }
  }
  function clearPending() {
    const records = [...pendingRecords];
    pendingRecords.clear();
    afterPatch = [];
    for (const rec of records) release(rec);
  }
  let dead = false, canUnmount = false;
  // A flat interpolation has a fixed dependency. Share one subscription per key.
  const groups = new Map();
  function bindText(node, match, value) {
    const [, prefix, key, suffix] = match;
    let group = groups.get(key);
    if (!group) {
      group = {
        entries: new Set(),
        release() {
          group.stop();
          groups.delete(key);
        },
      };
      group.stop = state.effect(() => {
        const current = state.data[key];
        group.value = current == null || ["function", "object"].includes(typeof current) ? "" : String(current);
        for (const item of group.entries) {
          const { node } = item;
          const text = item.prefix + group.value + item.suffix;
          if (node.childNodes.length === 1 && node.firstChild.nodeType === 3)
            node.firstChild.data = text;
          else node.textContent = text;
        }
      });
      groups.set(key, group);
    }
    node.textContent = prefix + group.value + suffix;
    const entry = { node, prefix, suffix, group, value, stop: stopText };
    group.entries.add(entry);
    return entry;
  }
  function run(fn) {
    if (dead) return;
    safely(() => {
      running++;
      try {
        invoke(owner, () => {
          fn.call(ctx, ctx);
          if (!dead) api.onupdate?.call(ctx, ctx);
        });
      } finally {
        running--;
      }
      if (!running && !dead) render();
    });
  }
  function binding(record, key, value, path) {
    const node = record.node;
    if (key === "textContent" && typeof value === "string") {
      const match =
        /^([^{}\[\]]*)\{\{\s*([a-zA-Z_$][\w$]*)\s*\}\}([^{}\[\]]*)$/.exec(
          value,
        );
      if (
        match &&
        Object.hasOwn(state.data, match[2]) &&
        !["constructor", "prototype", "__proto__", "frames", "methods"].includes(match[2])
      )
        return bindText(node, match, value);
    }
    return { value, stop: bind(record, key, value, path) };
  }
  function updateClasses(record, value) {
    const { classList } = record.node;
    for (const token of record.addedClasses ?? []) classList.remove(token);
    record.classes = Array.isArray(value) ? value.join(" ") : String(value ?? "");
    record.addedClasses = record.classes.split(/\s+/).filter(token => token && !classList.contains(token));
    classList.add(...record.addedClasses);
  }
  function bind(record, key, value, path) {
    const node = record.node;
    if (key === "xmodel") {
      const source = record.source;
      for (const list of Object.values(source))
        if (Array.isArray(list) && Object.isExtensible(list))
          for (const op of ["push", "pop", "shift", "unshift"])
            if (!Object.hasOwn(list, "$" + op))
              Object.defineProperty(list, "$" + op, {
                value: Array.prototype[op],
                configurable: true,
              });
      apiContext[value] = new Proxy(tree.wrap(source), {
        get(obj, k) {
          if (k === "$remove")
            return removed.has(source)
              ? undefined
              : () => {
                  removed.add(source);
                  invalidateFrames();
                };
          return obj[k];
        },
      });
      return;
    }
    if (key === "onmount") {
      if (typeof value !== "function") throw new TypeError("INVALID_ONMOUNT");
      afterPatch.push(() => {
        if (!node.isConnected || record.released) return;
        const dispose = invoke(owner, () => value.call(ctx, node, ctx));
        if (typeof dispose === "function") {
          const unmount = () => safely(() => dispose.call(ctx, node, ctx));
          if (record.released) unmount();
          else record.unmount = unmount;
        }
      });
      return () => {
        const unmount = record.unmount;
        record.unmount = undefined;
        unmount?.();
      };
    }
    if (key === "on-value") {
      const parts = pathOf(String(value));
      const commit = () =>
        run(() => {
          let target = ctx;
          for (const k of parts.slice(0, -1)) target = target[k];
          target[parts.at(-1)] = node.value;
        });
      node.addEventListener("blur", commit, true);
      return () => node.removeEventListener("blur", commit, true);
    }
    if (/^on[a-z]+$/.test(key) && key !== "onupdate") {
      const id =
        typeof value === "string" ? value.replace(/[{}()\s]/g, "") : "";
      const action = Object.hasOwn(actions, id) && actions[id];
      const fn =
        typeof value === "function" ? value : Object.hasOwn(api, id) && api[id];
      if (typeof fn !== "function" && typeof action !== "function")
        return report(
          "EVENT_HANDLER_NOT_FOUND",
          path,
          "Check method " + id,
          true,
        );
      node[key] = (event) => {
        if (!action) return run(() => fn.call(ctx, event, ctx));
        safely(() => {
          const patch = invoke(owner, () =>
            action(actionSnapshot(options.data), event),
          );
          if (dead || patch == null) return;
          if (![Object.prototype, null].includes(Object.getPrototypeOf(patch)))
            throw new TypeError("INVALID_ACTION_RESULT");
          const entries = Object.entries(patch);
          for (const [key] of entries)
            if (!Object.getOwnPropertyDescriptor(state.data, key)?.writable)
              throw new TypeError("INVALID_ACTION_KEY " + key);
          for (const [key, v] of entries) state.data[key] = v;
          state.flush();
        });
      };
      return () => (node[key] = null);
    }
    if (["append", "prepend", "replaceChildren", "remove"].includes(key))
      return report("STRUCTURAL_DOM_METHOD", path, "Update frames instead");
    if (
      key === "textContent" &&
      typeof value === "string" &&
      !/\[|\{\{|\\[\]\\]/.test(value)
    ) {
      node.textContent = value;
      return;
    }
    let datasetKeys = [];
    function write(v) {
      if (key === "textContent") {
        node.textContent = Array.isArray(v) ? v.join(" ") : (v ?? "");
        return;
      }
      if (key === "show" || key === "onupdate") {
        node.hidden = !v;
        return;
      }
      if (key === "innerHTML") {
        markup(
          node,
          v,
          options.dev
            ? (reason) => report("HTML_FILTERED", path, reason)
            : undefined,
        );
        return;
      }
      if (methods.has(key) && typeof node[key] === "function") {
        const args = Array.isArray(v)
          ? v
          : key === "setAttribute" && v && typeof v === "object"
            ? [v.name, v.value]
            : v === true && !key.endsWith("Attribute")
              ? []
              : [v];
        if (["setAttribute", "toggleAttribute"].includes(key)) {
          const name = String(args[0]);
          if (!allowed(name, args[1])) return node.removeAttribute(name);
          if (name.toLowerCase() === "style" && key === "setAttribute")
            args[1] = safeStyle(args[1]);
        }
        if (["focus", "blur", "select", "showModal"].includes(key)) {
          if (v == null || v === false) return;
          if (!node.isConnected) {
            afterPatch.push(() => {
              if (node.isConnected && !record.released) node[key](...args);
            });
            return;
          }
        }
        node[key](...args);
        return;
      }
      if (key.startsWith("$style:")) {
        const property = key.slice(7);
        if (property.startsWith("--"))
          node.style.setProperty(property, safeStyle(v));
        else node.style[property] = safeStyle(v);
        return;
      }
      if (key.toLowerCase() === "style" || key === "addStyle") {
        node.style.cssText = safeStyle(v);
        return;
      }
      if (key === "classList") {
        updateClasses(record, v);
        return;
      }
      if (["className", "class", "addClass"].includes(key)) {
        node.className = Array.isArray(v) ? v.join(" ") : (v ?? "");
        record.addedClasses = [];
        if (record.classes) updateClasses(record, record.classes);
        return;
      }
      if (key === "dataset") {
        for (const name of datasetKeys) delete node.dataset[name];
        datasetKeys = [];
        for (const [name, text] of Object.entries(v ?? {})) {
          if (!/^[a-zA-Z_][\w]*$/.test(name) || name === "__proto__") continue;
          if (text != null) {
            node.dataset[name] = text;
            datasetKeys.push(name);
          }
        }
        return;
      }
      if (!allowed(key, v) || v == null || (key === "src" && !v)) {
        if (["textContent", "innerText", "value"].includes(key)) node[key] = "";
        else if (key !== "insertAdjacentHTML") node.removeAttribute(key);
        return;
      }
      if (Array.isArray(v)) v = v.join(" ");
      if (
        key in node &&
        typeof node[key] !== "function" &&
        Reflect.set(node, key, v)
      )
        return;
      if (!(key in node) || ["form", "list"].includes(key))
        node.setAttribute(key, String(v));
    }
    function stopDataset() {
      for (const name of datasetKeys) delete node.dataset[name];
    }
    if (
      typeof value !== "function" &&
      (typeof value !== "string" || !/[\[]|\{\{|\\[\]\\]/.test(value))
    ) {
      write(value);
      return key === "dataset" ? stopDataset : undefined;
    }
    if (options.dev && typeof value === "string" && /\{\{\s*[\w$.]+\(\)\s*\}\}/.test(value))
      report("REMOVED_TEMPLATE_CALL", path, "Use a function binding such as ctx => ctx.total()");
    const read = compile(value);
    let previous = Symbol();
    const stop = state.effect(() => {
      const result = read(typeof value === "function" ? ctx : state.data);
      const v =
        key === "dataset" && result && typeof result === "object"
          ? { ...result }
          : Array.isArray(result)
            ? [...result]
            : result;
      if (!Object.is(previous, v)) {
        write(v);
        previous = v;
      }
    });
    if (key !== "dataset") return stop;
    return () => {
      stop();
      stopDataset();
    };
  }
  function patch(parent, plan, path, names) {
    const next = new Map();

    for (const [id, spec] of plan.children) {
      if (removed.has(spec.source)) continue;
      let rec = parent.children.get(id);
      if (rec && (rec.released || rec.shape !== spec.shape)) {
        release(rec);
        rec = null;
      }
      const fresh = !rec;
      if (fresh) {
        const node = document.createElement(spec.tag);
        node.id = "automark-" + ++serial;
        rec = {
          node,
          children: emptyChildren,
          bindings: null,
          textBinding: null,
          shape: spec.shape,
        };
        pendingRecords.add(rec);
      }
      rec.source = spec.source;
      const here = path + "." + spec.name;
      const suffix = spec.name.slice(spec.tag.length).toLowerCase();
      if (suffix) {
        if (options.dev && names.has(suffix))
          report("FRAME_ID_COLLISION", here, "Choose a unique suffix");
        names.add(suffix);
        const style = css["$_" + suffix];
        if (style)
          for (const [k, v] of Object.entries(style)) {
            if (!k.startsWith(":")) spec.props["$style:" + k] = v;
            else if (fresh && /^:[a-z-]+$/.test(k)) {
              const sheet = document.createElement("style"),
                probe = document.createElement("div");
              for (const [property, value] of Object.entries(v))
                probe.style[property] = safeStyle(value);
              sheet.textContent =
                "#" + rec.node.id + k + "{" + probe.style.cssText + "}";
              document.head.append(sheet);
              (rec.sheets ??= []).push(sheet);
            }
          }
      }
      const propKeys = Object.keys(spec.props);
      if (
        fresh &&
        spec.children.size === 0 &&
        propKeys.length === 1 &&
        propKeys[0] === "textContent"
      ) {
        rec.textBinding = binding(
          rec,
          "textContent",
          spec.props.textContent,
          here + ".textContent",
        );
        next.set(id, rec);
        if (!parent.children.size) parent.node.appendChild(rec.node);
        continue;
      }
      if (!rec.bindings) rec.bindings = new Map();
      if (rec.textBinding) {
        rec.bindings.set("textContent", rec.textBinding);
        rec.textBinding = null;
      }
      for (const [key, b] of rec.bindings)
        if (!Object.hasOwn(spec.props, key)) {
          b.stop?.();
          rec.bindings.delete(key);
          const { node } = rec;
          if (["textContent", "innerHTML", "innerText"].includes(key))
            node.textContent = "";
          else if (key === "classList") updateClasses(rec, "");
          else if (["className", "class", "addClass"].includes(key)) {
            node.className = "";
            if (rec.classes) updateClasses(rec, rec.classes);
          }
          else if (["show", "onupdate"].includes(key)) node.hidden = false;
          else if (key === "value" && "value" in node) node.value = "";
          else if (key === "checked" && "checked" in node) node.checked = false;
          else if (key === "selected" && "selected" in node)
            node.selected = false;
          else if (key.startsWith("$style:")) node.style[key.slice(7)] = "";
          else if (key === "addStyle") node.removeAttribute("style");
          else if (!key.startsWith("$")) {
            const attr = {
              htmlFor: "for",
              acceptCharset: "accept-charset",
              httpEquiv: "http-equiv",
            }[key];
            node.removeAttribute(attr ?? key);
          }
        }
      for (const key of propKeys) {
        const value = spec.props[key],
          old = rec.bindings.get(key);
        if (
          old &&
          Object.is(old.value, value) &&
          key !== "xmodel" &&
          !(typeof value === "string" && value.includes("$page."))
        )
          continue;
        old?.stop?.();
        rec.bindings.delete(key);
        rec.bindings.set(key, binding(rec, key, value, here + "." + key));
      }
      if (spec.children.size || rec.children.size)
        patch(rec, spec, here, names);
      next.set(id, rec);
      if (fresh && !parent.children.size) parent.node.appendChild(rec.node);
    }
    for (const [id, rec] of parent.children) if (!next.has(id)) release(rec);
    if (
      parent.children.size &&
      (parent.children.size !== next.size ||
        [...next].some(
          ([key, rec], i) =>
            parent.children.get(key) !== rec || rec.order !== i,
        ))
    ) {
      let anchor = null;
      for (const rec of [...next.values()].reverse()) {
        const node = rec.node;
        if (node.parentNode !== parent.node || node.nextSibling !== anchor) {
          if (node.isConnected && parent.node.moveBefore)
            parent.node.moveBefore(node, anchor);
          else parent.node.insertBefore(node, anchor);
        }
        anchor = node;
      }
    }
    let order = 0;
    for (const rec of next.values()) rec.order = order++;
    parent.children = next;
  }
  function render() {
    if (dead) return;
    const versioned =
      typeof options.framesVersion === "function" && !options.page;
    const current = versioned
      ? options.framesVersion.call(ctx, ctx)
      : undefined;
    if (
      !dirty &&
      (versioned ? Object.is(current, revision) : !listsChanged(snapshots))
    ) {
      state.flush();
      return;
    }
    const focused = document.activeElement;
    try {
      const nextLists = new Map();
      const plan = describe(rawFrame(tree.root), versioned ? null : nextLists);
      patch(root, plan, "frames", new Set());
      snapshots = nextLists;
      revision = current;
      dirty = false;
    } catch (error) {
      dirty = true;
      clearPending();
      throw error;
    }
    pendingRecords.clear();
    const callbacks = afterPatch;
    afterPatch = [];
    if (
      focused?.isConnected &&
      focused !== document.body &&
      focused !== document.activeElement
    )
      focused.focus({ preventScroll: true });
    for (const callback of callbacks) if (!dead) safely(callback);
    state.flush();
  }
  function destroy() {
    if (dead) return;
    dead = true;
    const errors = [];
    const attempt = (fn) => {
      try {
        fn();
      } catch (error) {
        errors.push(error);
      }
    };
    const hooks = canUnmount ? new Set([api.onunmounted, api.ondestroy]) : [];
    for (const hook of hooks)
      if (typeof hook === "function")
        attempt(() => safely(() => invoke(owner, () => hook.call(ctx, ctx))));
    state.stop();
    snapshots.clear();
    attempt(clearPending);
    for (const id of timers) clearTimeout(id);
    for (const fn of cleanup) attempt(fn);
    for (const rec of root.children.values()) attempt(() => release(rec));
    root.children.clear();
    if (AutoMark[slot] === options) delete AutoMark[slot];
    if (errors.length) throw errors[0];
  }
  if (options.dev) AutoMark[slot] = options;
  for (const [key, style] of Object.entries(css))
    if (key.startsWith("class")) {
      const sheet = document.createElement("style"),
        probe = document.createElement("div");
      for (const [property, value] of Object.entries(style))
        probe.style[property] = safeStyle(value);
      sheet.textContent =
        "." + CSS.escape(key.slice(5)) + "{" + probe.style.cssText + "}";
      document.head.append(sheet);
      cleanup.push(() => sheet.remove());
    }
  try {
    render();
    if (options.page)
      routes(
        options.page,
        ctx,
        () => {
          dirty = true;
          safely(render);
        },
        cleanup,
      );
    if (api.onmounted || api.onready) {
      queueMicrotask(() => {
        for (const hook of [api.onmounted, api.onready]) {
          if (dead) return;
          if (typeof hook !== "function") continue;
          // A hook may itself destroy the view.
          canUnmount = true;
          run(hook);
        }
      });
    } else {
      canUnmount = true;
    }
  } catch (e) {
    destroy();
    if (typeof api.onerror === "function") onError(e);
    else throw e;
  }
  return destroy;
}
export function AutoMark(...options) {
  if (options.some(option => option.mode === "json")) {
    if (options.length !== 1 || !AutoMark.json) throw new TypeError("JSON_MODULE_REQUIRED");
    const { spec, ...host } = options[0];
    return AutoMark.json(spec, host);
  }
  const disposers = [];
  try {
    options.forEach((o, i) => {
      const dispose = mount(o, i);
      if (dispose) disposers.push(dispose);
    });
  } catch (e) {
    for (const dispose of disposers) dispose();
    throw e;
  }
  return {
    destroy() {
      const errors = [];
      for (const dispose of disposers.splice(0)) {
        try {
          dispose();
        } catch (error) {
          errors.push(error);
        }
      }
      if (errors.length) throw errors[0];
    },
  };
}
AutoMark.compile = compile;
AutoMark.repeat = repeat;
AutoMark.text = (value) => {
  const literal = String(value ?? "");
  return () => literal;
};
function schedule(owner, name, fn, ms, args) {
  if (!owner) return window[name](fn, ms, ...args);
  if (owner.dead) return;
  const id = window[name](() => {
    if (name === "setTimeout") owner.timers.delete(id);
    owner.run(() => fn(...args));
  }, ms);
  owner.timers.add(id);
  return id;
}
for (const name of ["setTimeout", "setInterval"])
  AutoMark[name] = (fn, ms, ...args) => schedule(active, name, fn, ms, args);
export default AutoMark;
