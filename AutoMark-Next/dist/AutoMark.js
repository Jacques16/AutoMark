(() => {
  // src/frame-state.js
  var rawValues = /* @__PURE__ */ new WeakMap();
  var rawFrame = (value) => rawValues.get(value) ?? value;
  function frameState(root, invalidate) {
    const proxies = /* @__PURE__ */ new WeakMap();
    const handler = {
      get(target, key, receiver) {
        const value = Reflect.get(target, key, receiver);
        if (!value || typeof value !== "object") return value;
        const desc = Object.getOwnPropertyDescriptor(target, key);
        if (desc && !desc.configurable && desc.writable === false) return value;
        return wrap(value);
      },
      set(target, key, value) {
        const next = rawFrame(value);
        const desc = Object.getOwnPropertyDescriptor(target, key);
        if (desc?.writable && Object.is(desc.value, next)) return true;
        if (!Reflect.set(target, key, next)) return false;
        invalidate();
        return true;
      },
      deleteProperty(target, key) {
        const present = Object.hasOwn(target, key);
        if (!Reflect.deleteProperty(target, key)) return false;
        if (present) invalidate();
        return true;
      },
      defineProperty(target, key, desc) {
        if (!Reflect.defineProperty(target, key, desc)) return false;
        invalidate();
        return true;
      }
    };
    function wrap(value) {
      const raw = rawFrame(value);
      if (!raw || typeof raw !== "object") return raw;
      const known = proxies.get(raw);
      if (known) return known;
      const proto = Object.getPrototypeOf(raw);
      if (!Array.isArray(raw) && proto !== Object.prototype && proto !== null)
        return raw;
      const proxy = new Proxy(raw, handler);
      proxies.set(raw, proxy);
      rawValues.set(proxy, raw);
      return proxy;
    }
    return {
      wrap,
      get root() {
        return wrap(root);
      },
      set root(value) {
        const next = rawFrame(value);
        if (next === root) return;
        if (!next || typeof next !== "object" || Array.isArray(next))
          throw new TypeError("INVALID_FRAMES");
        root = next;
        invalidate();
      }
    };
  }
  function listsChanged(snapshots) {
    for (const [list, previous] of snapshots) {
      if (list.length !== previous.length) return true;
      for (let i = 0; i < previous.length; i++)
        if (!Object.is(list[i], previous[i])) return true;
    }
    return false;
  }

  // src/frames.js
  var repetitions = /* @__PURE__ */ new WeakMap();
  var ids = /* @__PURE__ */ new WeakMap();
  var serial = 0;
  var tags = new Set(
    "a abbr address article aside audio b blockquote br button canvas caption code col colgroup datalist dd details dialog div dl dt em fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 header hr i img input label legend li main mark menu meter nav ol optgroup option output p picture pre progress section select small source span strong sub summary sup table tbody td textarea tfoot th thead time tr ul video".split(
      " "
    )
  );
  function repeat(items, render, keyOf) {
    if (typeof render !== "function" || keyOf !== void 0 && typeof keyOf !== "function")
      throw new TypeError("Expected repeat callbacks");
    const keys = /* @__PURE__ */ new Map(), seen = /* @__PURE__ */ new Set();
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
  var domProperties = /* @__PURE__ */ new Set([
    "colSpan",
    "inputMode",
    "formAction",
    "formMethod",
    "formEnctype",
    "formTarget",
    "formNoValidate"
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
  var emptyChildren = /* @__PURE__ */ new Map();
  function plan() {
    return { children: emptyChildren, props: /* @__PURE__ */ Object.create(null) };
  }
  function describe(frames, snapshots) {
    const root = plan();
    const tagsByName = /* @__PURE__ */ new Map();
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
        const occurrences = /* @__PURE__ */ new Map();
        for (const entry of value) {
          const item = rawFrame(entry);
          const id = identity(item), n = occurrences.get(id) || 0;
          occurrences.set(id, n + 1);
          add(parent, name, item, key + ":" + id + ":" + n, tag);
        }
        return;
      }
      const keys = value && typeof value === "object" && !repeated ? Object.keys(value) : [];
      const textOnly = keys.length === 1 && keys[0] === "textContent";
      if (value && typeof value === "object" && !repeated && !textOnly && keys.some((k) => /^\d+$/.test(k))) {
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
          props: /* @__PURE__ */ Object.create(null)
        };
        if (parent.children === emptyChildren) parent.children = /* @__PURE__ */ new Map();
        parent.children.set(key, child);
      }
      if (repeated) {
        const seen = /* @__PURE__ */ new Map();
        for (const entry of value) {
          const row = rawFrame(entry);
          const k = Object.keys(row)[0], id = repeated.get(row) ?? identity(row), n = seen.get(id) || 0;
          seen.set(id, n + 1);
          add(child, k, row[k], k + ":" + id + ":" + n);
          if (repeated.has(row))
            child.children.get(k + ":" + id + ":" + n).shape = JSON.stringify(
              row,
              (_, v) => typeof v === "object" ? v : 0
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

  // src/compiler.js
  function pathOf(name) {
    const parts = name.trim().split(".");
    if (parts.some(
      (k) => !/^[\w$]+$/.test(k) || ["constructor", "__proto__", "prototype"].includes(k)
    ))
      throw new SyntaxError("INVALID_PATH: " + name);
    return parts;
  }
  function reference(name) {
    if (name.endsWith("()")) return () => "{{" + name + "}}";
    const path = pathOf(name);
    if (["methods", "frames"].includes(path[0])) return () => void 0;
    return (ctx) => {
      let value = ctx;
      for (const key of path) {
        if (value == null || !Object.hasOwn(value, key)) return void 0;
        value = value[key];
        if (typeof value === "function") return void 0;
      }
      return value && typeof value === "object" ? void 0 : value;
    };
  }
  var ops = {
    "+": (a, b) => a + b,
    "-": (a, b) => a - b,
    "*": (a, b) => a * b,
    "/": (a, b) => a / b,
    "%": (a, b) => a % b,
    "===": (a, b) => a === b,
    "!==": (a, b) => a !== b,
    ">": (a, b) => a > b,
    "<": (a, b) => a < b,
    ">=": (a, b) => a >= b,
    "<=": (a, b) => a <= b
  };
  var priorities = {
    "??": 1,
    "||": 1,
    "&&": 2,
    "===": 3,
    "!==": 3,
    "<": 4,
    ">": 4,
    "<=": 4,
    ">=": 4,
    "+": 5,
    "-": 5,
    "*": 6,
    "/": 6,
    "%": 6
  };
  function expression(source) {
    const tokens = /\s*(\{\{[^{}]+\}\}|"[^"]*"|'[^']*'|\d+(?:\.\d+)?|true|false|null|===|!==|>=|<=|&&|\|\||\?\?|[!?():+*/%<>-])/y;
    const input = source.trim();
    let pos = 0, token;
    function next() {
      const old = token;
      tokens.lastIndex = pos;
      token = tokens.exec(input)?.[1];
      if (!token && pos < input.length)
        throw new SyntaxError("INVALID_EXPRESSION " + input);
      pos = tokens.lastIndex;
      return old;
    }
    function atom() {
      const t = next();
      if (!t) throw new SyntaxError("MISSING_OPERAND");
      if (t === "!") {
        const a = atom();
        return (c) => !a(c);
      }
      if (t === "(") {
        const a = parse();
        if (next() !== ")") throw new SyntaxError("EXPECTED )");
        return a;
      }
      if (t.startsWith("{{")) return reference(t.slice(2, -2).trim());
      if (/^["']/.test(t)) return template(t.slice(1, -1), true);
      if (/^[\d]|true|false|null/.test(t)) {
        const v = JSON.parse(t);
        return () => v;
      }
      throw new SyntaxError("INVALID_OPERAND " + t);
    }
    function parse(level = 0) {
      let result2 = atom();
      while (Object.hasOwn(priorities, token) && priorities[token] > level) {
        const operator = next(), left = result2, right = parse(priorities[operator]);
        if (operator === "&&") result2 = (c) => left(c) && right(c);
        else if (operator === "||") result2 = (c) => left(c) || right(c);
        else if (operator === "??") result2 = (c) => left(c) ?? right(c);
        else result2 = (c) => ops[operator](left(c), right(c));
      }
      if (!level && token === "?") {
        next();
        const yes = parse();
        if (next() !== ":") throw new SyntaxError("EXPECTED :");
        const no = parse();
        return (c) => result2(c) ? yes(c) : no(c);
      }
      return result2;
    }
    next();
    const result = parse();
    if (token) throw new SyntaxError("UNEXPECTED " + token);
    return result;
  }
  function compile(value) {
    if (typeof value === "function") return (c) => value.call(c, c);
    if (typeof value !== "string") return () => value;
    return template(value);
  }
  function template(value, quoted = false) {
    const parts = [];
    let offset = 0;
    const tokens = quoted ? /\\[\[\]\\]|\{\{([^{}]+)\}\}/g : /\\[\[\]\\]|\{\{([^{}]+)\}\}|\[(?:"[^"]*"|'[^']*'|[^\[\]"'])*\]/g;
    for (const m of value.matchAll(tokens)) {
      if (m.index > offset) parts.push(value.slice(offset, m.index));
      if (m[0].startsWith("\\")) parts.push(m[0].slice(1));
      else
        parts.push(m[1] ? reference(m[1].trim()) : expression(m[0].slice(1, -1)));
      offset = m.index + m[0].length;
    }
    if (!parts.length) return () => value;
    if (offset < value.length) parts.push(value.slice(offset));
    if (parts.length === 1 && typeof parts[0] === "function") return parts[0];
    return (c) => parts.map((p) => typeof p === "function" ? p(c) : p).join("");
  }

  // src/security.js
  var markupTags = new Set("A B STRONG I EM BR SPAN P CODE SMALL U".split(" "));
  var discardTags = new Set(
    "SCRIPT STYLE TEMPLATE IFRAME OBJECT EMBED SVG MATH".toLowerCase().split(" ")
  );
  var urlNames = new Set(
    "href src action formaction poster xlink:href cite background longdesc usemap lowsrc dynsrc profile itemid".split(
      " "
    )
  );
  var blockedNames = new Set(
    "srcdoc outerhtml innerhtml outertext is ping srcset imagesrcset attributionsrc insertadjacenthtml constructor prototype __proto__".split(
      " "
    )
  );
  var cssFunctions = new Set(
    "rgb rgba hsl hsla hwb lab lch oklab oklch color color-mix calc min max clamp repeat minmax fit-content translate translatex translatey translate3d scale scalex scaley scale3d rotate rotatex rotatey skew skewx skewy matrix matrix3d perspective linear-gradient radial-gradient conic-gradient repeating-linear-gradient repeating-radial-gradient repeating-conic-gradient cubic-bezier steps".split(
      " "
    )
  );
  function allowed(name, value) {
    name = name.toLowerCase();
    if (name.startsWith("on") || blockedNames.has(name)) return false;
    if (!urlNames.has(name) || value == null) return true;
    try {
      return ["http:", "https:", "mailto:", "tel:"].includes(
        new URL(value, "https://local.invalid").protocol
      );
    } catch {
      return false;
    }
  }
  function safeStyle(value) {
    const css = String(value ?? "");
    if (/[\\@]|\/\*/.test(css)) return "";
    for (const [, name] of css.matchAll(/([\w-]+)\s*\(/g))
      if (!cssFunctions.has(name.toLowerCase())) return "";
    return css;
  }
  function markup(node, html, warn) {
    const template2 = document.createElement("template");
    template2.innerHTML = globalThis.trustedTypes?.isHTML(html) ? html : String(html ?? "");
    for (const child of [...template2.content.querySelectorAll("*")].reverse()) {
      if (!markupTags.has(child.tagName)) {
        warn?.("Removed element " + child.tagName);
        if (discardTags.has(child.localName)) child.remove();
        else child.replaceWith(...child.childNodes);
        continue;
      }
      for (const a of [...child.attributes])
        if (!["title", "class", "href", "target"].includes(a.name) || ["href", "target"].includes(a.name) && child.tagName !== "A" || !allowed(a.name, a.value)) {
          warn?.("Removed attribute " + a.name);
          child.removeAttribute(a.name);
        }
      if (child.tagName === "A") child.rel = "noopener noreferrer";
    }
    node.replaceChildren(template2.content);
  }
  function actionSnapshot(data = {}) {
    const copies = /* @__PURE__ */ new WeakMap();
    const snapshot = /* @__PURE__ */ Object.create(null);
    for (const key of Object.keys(data)) {
      Object.defineProperty(snapshot, key, {
        enumerable: true,
        get() {
          const value = data[key];
          if (typeof value === "function") throw new TypeError("ACTION_FUNCTION " + key);
          if (value === null || typeof value !== "object") return value;
          if (!copies.has(value)) copies.set(value, copyBranch(value));
          return copies.get(value);
        }
      });
    }
    return Object.freeze(snapshot);
  }
  function copyBranch(value) {
    const copy = structuredClone(value);
    if (typeof SharedArrayBuffer !== "undefined") {
      const seen = /* @__PURE__ */ new WeakSet();
      const pending = [copy];
      while (pending.length) {
        const value2 = pending.pop();
        if (!value2 || typeof value2 !== "object" || seen.has(value2)) continue;
        seen.add(value2);
        if (value2 instanceof SharedArrayBuffer || ArrayBuffer.isView(value2) && value2.buffer instanceof SharedArrayBuffer)
          throw new TypeError("SHARED_ACTION_DATA");
        const children = value2 instanceof Map || value2 instanceof Set ? value2.entries() : Object.values(value2);
        for (const child of children) pending.push(child);
      }
    }
    return copy;
  }

  // src/reactivity.js
  function reactive(data, onError) {
    const cache = /* @__PURE__ */ new WeakMap(), originals = /* @__PURE__ */ new WeakMap(), pending = /* @__PURE__ */ new Set();
    const keys = /* @__PURE__ */ Symbol("keys");
    let current, scheduled = false, stopped = false;
    function flush() {
      scheduled = false;
      let passes = 0;
      while (pending.size && !stopped) {
        if (++passes > 100) {
          pending.clear();
          const error = new Error("UPDATE_LOOP");
          if (onError) return onError(error);
          throw error;
        }
        const jobs = [...pending];
        pending.clear();
        for (const job of jobs) {
          if (stopped) break;
          try {
            job();
          } catch (error) {
            if (!onError) throw error;
            onError(error);
          }
        }
      }
    }
    function wrap(obj) {
      if (!obj || typeof obj !== "object" || ![Object.prototype, null, Array.prototype].includes(
        Object.getPrototypeOf(obj)
      ))
        return obj;
      if (cache.has(obj)) return cache.get(obj);
      const deps = /* @__PURE__ */ new Map();
      function invalidate(key) {
        if (stopped) return;
        for (const job of deps.get(key) ?? []) pending.add(job);
        if (pending.size && !scheduled) {
          scheduled = true;
          queueMicrotask(flush);
        }
      }
      function track(key) {
        if (!current) return;
        if (!deps.has(key)) deps.set(key, /* @__PURE__ */ new Set());
        const set = deps.get(key);
        set.add(current);
        current.links.add(set);
      }
      const proxy = new Proxy(obj, {
        get(target, key) {
          track(key);
          const value = target[key];
          if (!value || typeof value !== "object") return value;
          const desc = Object.getOwnPropertyDescriptor(target, key);
          if (desc?.configurable === false && desc.writable === false)
            return value;
          return wrap(value);
        },
        set(target, key, value) {
          value = originals.get(value) ?? value;
          const present = Object.hasOwn(target, key);
          if (present && Object.is(target[key], value)) return true;
          const length = target.length;
          if (!Reflect.set(target, key, value)) return false;
          invalidate(key);
          if (!present) invalidate(keys);
          if (Array.isArray(target) && length !== target.length)
            invalidate("length");
          return true;
        },
        deleteProperty(target, key) {
          const present = Object.hasOwn(target, key);
          if (!Reflect.deleteProperty(target, key)) return false;
          if (present) {
            invalidate(key);
            invalidate(keys);
          }
          return true;
        },
        getOwnPropertyDescriptor(target, key) {
          if (!Object.hasOwn(target, key)) track(key);
          return Reflect.getOwnPropertyDescriptor(target, key);
        },
        ownKeys(target) {
          track(keys);
          return Reflect.ownKeys(target);
        }
      });
      cache.set(obj, proxy);
      cache.set(proxy, proxy);
      originals.set(proxy, obj);
      return proxy;
    }
    function effect(fn) {
      function clear() {
        for (const set of job.links) set.delete(job);
        job.links.clear();
        pending.delete(job);
      }
      function job() {
        clear();
        const previous = current;
        current = job;
        try {
          fn();
        } finally {
          current = previous;
        }
      }
      job.links = /* @__PURE__ */ new Set();
      try {
        job();
      } catch (error) {
        clear();
        throw error;
      }
      return clear;
    }
    return {
      data: wrap(data),
      effect,
      flush,
      stop() {
        stopped = true;
        pending.clear();
      }
    };
  }

  // src/router.js
  var pass = (_, next) => next();
  function routes(page, ctx, render, cleanup) {
    const router = window.page ?? window.AutoMarkRouter;
    if (!router) throw new Error("ROUTER_REQUIRED");
    window.page = router;
    const path = pathOf(page.view);
    for (const route of page.routes) {
      let handler = (context) => {
        ctx.$page = context;
        let parent = ctx.frames;
        for (const part of path.slice(0, -1)) parent = parent[part];
        parent[path.at(-1)] = route.temp;
        render();
      };
      if (router.register) cleanup.push(router.register(route.path, handler));
      else {
        const i = router.callbacks.length;
        router(
          route.path,
          (context, next) => handler ? handler(context) : next()
        );
        const callback = router.callbacks[i];
        cleanup.push(() => {
          handler = null;
          const index = router.callbacks.indexOf(callback);
          if (index !== -1) router.callbacks[index] = pass;
          while (router.callbacks.at(-1) === pass) router.callbacks.pop();
        });
      }
    }
    const local = location.protocol === "file:";
    router.start({
      hashbang: local,
      dispatch: !local || location.hash.startsWith("#!/")
    });
  }

  // src/index.js
  var emptyChildren2 = /* @__PURE__ */ new Map();
  var serial2 = 0;
  var active;
  var viewIndex = 0;
  var methods = /* @__PURE__ */ new Set([
    "setAttribute",
    "removeAttribute",
    "toggleAttribute",
    "setCustomValidity",
    "setSelectionRange",
    "focus",
    "blur",
    "select",
    "showModal"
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
    if (record.bindings) {
      for (const binding of record.bindings.values())
        if (binding.stop) dispose(() => binding.stop());
    }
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
      dataActions: actions = {}
    } = options;
    function report(code, path, message, error = false) {
      if (options.dev)
        console[error ? "error" : "warn"](
          "[AutoMark dev] " + code + " \xB7 instance " + index + " \xB7 " + path + " \xB7 " + message
        );
    }
    let host;
    try {
      host = document.querySelector(
        el ?? 'view-marker[name="' + CSS.escape(name) + '"]'
      );
    } catch {
      return report("INVALID_SELECTOR", "el", "Check selector", true);
    }
    if (!host)
      return report("TARGET_NOT_FOUND", "el", "Mount after the target exists");
    const state = reactive(options.data ?? {}, onError), cleanup = [], timers = /* @__PURE__ */ new Set(), removed = /* @__PURE__ */ new WeakSet();
    const tree = frameState(frames, invalidateFrames);
    const apiContext = Object.assign(/* @__PURE__ */ Object.create(null), api, { methods: api });
    Object.defineProperty(apiContext, "frames", {
      enumerable: true,
      get: () => tree.root,
      set: (value) => {
        tree.root = value;
      }
    });
    apiContext.$refreshFrames = invalidateFrames;
    const ctx = new Proxy(apiContext, {
      get(target, key) {
        if (Reflect.has(target, key)) return target[key];
        const value = state.data[key];
        return Object.hasOwn(state.data, key) ? value : void 0;
      },
      getOwnPropertyDescriptor(target, key) {
        const desc = Reflect.getOwnPropertyDescriptor(target, key);
        if (desc) return desc;
        const dataProp = Reflect.getOwnPropertyDescriptor(state.data, key);
        if (dataProp) return { ...dataProp, configurable: true };
        void state.data[key];
      },
      has(target, key) {
        return Reflect.has(target, key) || Object.hasOwn(state.data, key);
      },
      ownKeys(target) {
        return [
          .../* @__PURE__ */ new Set([
            ...Reflect.ownKeys(target),
            ...Reflect.ownKeys(state.data)
          ])
        ];
      },
      set(target, key, value) {
        if (Reflect.has(target, key)) return Reflect.set(target, key, value);
        state.data[key] = value;
        return true;
      },
      deleteProperty(target, key) {
        return Reflect.has(target, key) ? Reflect.deleteProperty(target, key) : Reflect.deleteProperty(state.data, key);
      }
    });
    const root = { node: host, children: /* @__PURE__ */ new Map() }, owner = { timers, run, get dead() {
      return dead;
    } };
    for (const name2 of ["setTimeout", "setInterval"])
      apiContext["$" + name2] = (fn, ms, ...args) => schedule(owner, name2, fn, ms, args);
    let revision, dirty = true, queued = false, running = 0, snapshots = /* @__PURE__ */ new Map();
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
    const pendingRecords = /* @__PURE__ */ new Set();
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
    const groups = /* @__PURE__ */ new Map();
    function bindText(node, match, value) {
      const [, prefix, key, suffix] = match;
      let group = groups.get(key);
      if (!group) {
        group = {
          entries: /* @__PURE__ */ new Set(),
          release() {
            group.stop();
            groups.delete(key);
          }
        };
        group.stop = state.effect(() => {
          const current = state.data[key];
          group.value = current == null || ["function", "object"].includes(typeof current) ? "" : String(current);
          for (const item of group.entries) {
            const { node: node2 } = item;
            const text = item.prefix + group.value + item.suffix;
            if (node2.childNodes.length === 1 && node2.firstChild.nodeType === 3)
              node2.firstChild.data = text;
            else node2.textContent = text;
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
        const match = /^([^{}\[\]]*)\{\{\s*([a-zA-Z_$][\w$]*)\s*\}\}([^{}\[\]]*)$/.exec(
          value
        );
        if (match && Object.hasOwn(state.data, match[2]) && !["constructor", "prototype", "__proto__", "frames", "methods"].includes(match[2]))
          return bindText(node, match, value);
      }
      return { value, stop: bind(record, key, value, path) };
    }
    function updateClasses(record, value) {
      const { classList } = record.node;
      for (const token of record.addedClasses ?? []) classList.remove(token);
      record.classes = Array.isArray(value) ? value.join(" ") : String(value ?? "");
      record.addedClasses = record.classes.split(/\s+/).filter((token) => token && !classList.contains(token));
      classList.add(...record.addedClasses);
    }
    function bind(record, key, value, path) {
      const node = record.node;
      if (key === "xmodel") {
        const source = record.source;
        for (const list of Object.values(source))
          if (Array.isArray(list) && Object.isExtensible(list)) {
            for (const op of ["push", "pop", "shift", "unshift"])
              if (!Object.hasOwn(list, "$" + op))
                Object.defineProperty(list, "$" + op, {
                  value: Array.prototype[op],
                  configurable: true
                });
          }
        apiContext[value] = new Proxy(tree.wrap(source), {
          get(obj, k) {
            if (k === "$remove")
              return removed.has(source) ? void 0 : () => {
                removed.add(source);
                invalidateFrames();
              };
            return obj[k];
          }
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
          record.unmount = void 0;
          unmount?.();
        };
      }
      if (key === "on-value") {
        const parts = pathOf(String(value));
        const commit = () => run(() => {
          let target = ctx;
          for (const k of parts.slice(0, -1)) target = target[k];
          target[parts.at(-1)] = node.value;
        });
        node.addEventListener("blur", commit, true);
        return () => node.removeEventListener("blur", commit, true);
      }
      if (/^on[a-z]+$/.test(key) && key !== "onupdate") {
        const id = typeof value === "string" ? value.replace(/[{}()\s]/g, "") : "";
        const action = Object.hasOwn(actions, id) && actions[id];
        const fn = typeof value === "function" ? value : Object.hasOwn(api, id) && api[id];
        if (typeof fn !== "function" && typeof action !== "function")
          return report(
            "EVENT_HANDLER_NOT_FOUND",
            path,
            "Check method " + id,
            true
          );
        node[key] = (event) => {
          if (!action) return run(() => fn.call(ctx, event, ctx));
          safely(() => {
            const patch2 = invoke(
              owner,
              () => action(actionSnapshot(options.data), event)
            );
            if (dead || patch2 == null) return;
            if (![Object.prototype, null].includes(Object.getPrototypeOf(patch2)))
              throw new TypeError("INVALID_ACTION_RESULT");
            const entries = Object.entries(patch2);
            for (const [key2] of entries)
              if (!Object.getOwnPropertyDescriptor(state.data, key2)?.writable)
                throw new TypeError("INVALID_ACTION_KEY " + key2);
            for (const [key2, v] of entries) state.data[key2] = v;
            state.flush();
          });
        };
        return () => node[key] = null;
      }
      if (["append", "prepend", "replaceChildren", "remove"].includes(key))
        return report("STRUCTURAL_DOM_METHOD", path, "Update frames instead");
      if (key === "textContent" && typeof value === "string" && !/\[|\{\{|\\[\]\\]/.test(value)) {
        node.textContent = value;
        return;
      }
      let datasetKeys = [];
      function write(v) {
        if (key === "textContent") {
          node.textContent = Array.isArray(v) ? v.join(" ") : v ?? "";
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
            options.dev ? (reason) => report("HTML_FILTERED", path, reason) : void 0
          );
          return;
        }
        if (methods.has(key) && typeof node[key] === "function") {
          const args = Array.isArray(v) ? v : key === "setAttribute" && v && typeof v === "object" ? [v.name, v.value] : v === true && !key.endsWith("Attribute") ? [] : [v];
          if (["setAttribute", "toggleAttribute"].includes(key)) {
            const name2 = String(args[0]);
            if (!allowed(name2, args[1])) return node.removeAttribute(name2);
            if (name2.toLowerCase() === "style" && key === "setAttribute")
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
          node.className = Array.isArray(v) ? v.join(" ") : v ?? "";
          record.addedClasses = [];
          if (record.classes) updateClasses(record, record.classes);
          return;
        }
        if (key === "dataset") {
          for (const name2 of datasetKeys) delete node.dataset[name2];
          datasetKeys = [];
          for (const [name2, text] of Object.entries(v ?? {})) {
            if (!/^[a-zA-Z_][\w]*$/.test(name2) || name2 === "__proto__") continue;
            if (text != null) {
              node.dataset[name2] = text;
              datasetKeys.push(name2);
            }
          }
          return;
        }
        if (!allowed(key, v) || v == null || key === "src" && !v) {
          if (["textContent", "innerText", "value"].includes(key)) node[key] = "";
          else if (key !== "insertAdjacentHTML") node.removeAttribute(key);
          return;
        }
        if (Array.isArray(v)) v = v.join(" ");
        if (key in node && typeof node[key] !== "function" && Reflect.set(node, key, v))
          return;
        if (!(key in node) || ["form", "list"].includes(key))
          node.setAttribute(key, String(v));
      }
      function stopDataset() {
        for (const name2 of datasetKeys) delete node.dataset[name2];
      }
      if (typeof value !== "function" && (typeof value !== "string" || !/[\[]|\{\{|\\[\]\\]/.test(value))) {
        write(value);
        return key === "dataset" ? stopDataset : void 0;
      }
      if (options.dev && typeof value === "string" && /\{\{\s*[\w$.]+\(\)\s*\}\}/.test(value))
        report("REMOVED_TEMPLATE_CALL", path, "Use a function binding such as ctx => ctx.total()");
      const read = compile(value);
      let previous = /* @__PURE__ */ Symbol();
      const stop = state.effect(() => {
        const result = read(typeof value === "function" ? ctx : state.data);
        const v = key === "dataset" && result && typeof result === "object" ? { ...result } : Array.isArray(result) ? [...result] : result;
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
    function patch(parent, plan2, path, names) {
      const next = /* @__PURE__ */ new Map();
      for (const [id, spec] of plan2.children) {
        if (removed.has(spec.source)) continue;
        let rec = parent.children.get(id);
        if (rec && (rec.released || rec.shape !== spec.shape)) {
          release(rec);
          rec = null;
        }
        const fresh = !rec;
        if (fresh) {
          const node = document.createElement(spec.tag);
          node.id = "automark-" + ++serial2;
          rec = {
            node,
            children: emptyChildren2,
            bindings: null,
            textBinding: null,
            shape: spec.shape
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
                const sheet = document.createElement("style"), probe = document.createElement("div");
                for (const [property, value] of Object.entries(v))
                  probe.style[property] = safeStyle(value);
                sheet.textContent = "#" + rec.node.id + k + "{" + probe.style.cssText + "}";
                document.head.append(sheet);
                (rec.sheets ??= []).push(sheet);
              }
            }
        }
        const propKeys = Object.keys(spec.props);
        if (fresh && spec.children.size === 0 && propKeys.length === 1 && propKeys[0] === "textContent") {
          rec.textBinding = binding(
            rec,
            "textContent",
            spec.props.textContent,
            here + ".textContent"
          );
          next.set(id, rec);
          if (!parent.children.size) parent.node.appendChild(rec.node);
          continue;
        }
        if (!rec.bindings) rec.bindings = /* @__PURE__ */ new Map();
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
            } else if (["show", "onupdate"].includes(key)) node.hidden = false;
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
                httpEquiv: "http-equiv"
              }[key];
              node.removeAttribute(attr ?? key);
            }
          }
        for (const key of propKeys) {
          const value = spec.props[key], old = rec.bindings.get(key);
          if (old && Object.is(old.value, value) && key !== "xmodel" && !(typeof value === "string" && value.includes("$page.")))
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
      if (parent.children.size && (parent.children.size !== next.size || [...next].some(
        ([key, rec], i) => parent.children.get(key) !== rec || rec.order !== i
      ))) {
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
      const versioned = typeof options.framesVersion === "function" && !options.page;
      const current = versioned ? options.framesVersion.call(ctx, ctx) : void 0;
      if (!dirty && (versioned ? Object.is(current, revision) : !listsChanged(snapshots))) {
        state.flush();
        return;
      }
      const focused = document.activeElement;
      try {
        const nextLists = /* @__PURE__ */ new Map();
        const plan2 = describe(rawFrame(tree.root), versioned ? null : nextLists);
        patch(root, plan2, "frames", /* @__PURE__ */ new Set());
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
      if (focused?.isConnected && focused !== document.body && focused !== document.activeElement)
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
      const hooks = canUnmount ? /* @__PURE__ */ new Set([api.onunmounted, api.ondestroy]) : [];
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
        const sheet = document.createElement("style"), probe = document.createElement("div");
        for (const [property, value] of Object.entries(style))
          probe.style[property] = safeStyle(value);
        sheet.textContent = "." + CSS.escape(key.slice(5)) + "{" + probe.style.cssText + "}";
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
          cleanup
        );
      if (api.onmounted || api.onready) {
        queueMicrotask(() => {
          for (const hook of [api.onmounted, api.onready]) {
            if (dead) return;
            if (typeof hook !== "function") continue;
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
  function AutoMark(...options) {
    if (options.some((option) => option.mode === "json")) {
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
      }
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
  var index_default = AutoMark;

  // src/browser.js
  window.AutoMark = index_default;
})();
