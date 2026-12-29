// The host and its capabilities are trusted. Everything below spec is data.
const api = globalThis.AutoMark;
if (typeof api?.compile !== "function")
  throw new Error(
    "Load the matching AutoMark Next core first (missing AutoMark.compile)",
  );
const copy = (value) => JSON.parse(JSON.stringify(value));
const keys = Object.keys,
  entries = Object.entries,
  own = Object.hasOwn;
const list = Array.isArray;
const kind = (value) =>
  list(value) ? "array" : value === null ? "null" : typeof value;
const object = (value) => kind(value) === "object";
const words = (value) => value.split(" ");
const tags = words(
  "div main section article header footer h1 h2 h3 p span strong small em b i br ul ol li table thead tbody tr th td label form input button textarea a img",
);
const events = words("onclick oninput onchange onkeydown onsubmit");
const common = words("textContent show title class className style aria-label");
const extra = {
  input: words("type value checked placeholder disabled readOnly min max step"),
  textarea: words("value placeholder disabled readOnly"),
  button: ["type", "disabled"],
  a: ["href"],
  img: ["src", "alt"],
  td: ["colSpan"],
  th: ["colSpan"],
};
const flags = words("show checked disabled readOnly");
const types = words("text number checkbox radio range date");
const styles = words(
  "color backgroundColor fontWeight fontStyle textAlign textDecoration",
);
const operations = words("set toggle push remove sequence call");
const defaults = {
  nodes: 2000,
  depth: 32,
  bytes: 200000,
  rows: 1000,
  expression: 200,
  operations: 20,
};
const tagPattern = "^(" + tags.join("|") + ")(?:[A-Z0-9][A-Za-z0-9_]*)?$";
const tagRE = new RegExp(tagPattern);
const identifier = /^[A-Za-z_]\w*$/;
const reserved = words("prototype constructor __proto__");
const forbidden = (key) => reserved.includes(key);
const pointer = (path, key) =>
  path + "/" + String(key).replaceAll("~", "~0").replaceAll("/", "~1");
function check(
  ok,
  path,
  code = "TYPE_MISMATCH",
  hint = JSON_TOOLS ? "Check value or type" : "",
) {
  if (!ok) throw { path, code, hint };
}
function shape(value, path, required, optional = []) {
  check(
    object(value) && required.every((k) => own(value, k)),
    path,
    "TYPE_MISMATCH",
    JSON_TOOLS ? required.join(", ") : undefined,
  );
  for (const key of keys(value))
    check(
      required.includes(key) || optional.includes(key),
      pointer(path, key),
      "PROP_NOT_ALLOWED",
      JSON_TOOLS ? "Remove field" : undefined,
    );
}
function limits(options) {
  return Object.fromEntries(
    entries(defaults).map(([key, max]) => [
      key,
      Math.min(max, options.limits?.[key] ?? max),
    ]),
  );
}
function json(spec, options = {}) {
  const limit = limits(options);
  const caps = options.capabilities ?? {};
  const level = options.level ?? 3;
  let current,
    root,
    dead = false,
    generation = 0;
  const result = {
    errors: [],
    update,
    getData: () => current && copy(current.data),
    destroy() {
      dead = true;
      root?.remove();
      current = undefined;
    },
  };
  function invalid(error) {
    result.errors = [
      error?.code && typeof error.path === "string"
        ? error
        : {
            path: "",
            code: "INVALID_JSON",
            hint: JSON_TOOLS ? "Supply complete JSON" : "",
          },
    ];
    options.onInvalid?.(result.errors);
    return result;
  }
  function bound(ok, path) {
    check(
      ok,
      path,
      "LIMIT_EXCEEDED",
      JSON_TOOLS ? "Reduce size or complexity" : undefined,
    );
  }
  // Bound object inputs before cloning. Never invoke accessors or toJSON.
  function inspect(
    value,
    path = "",
    depth = 0,
    budget = { left: limit.bytes },
  ) {
    bound(depth <= limit.depth && --budget.left >= 0, path);
    if (list(value) || object(value)) {
      check(
        list(value) ||
          Object.getPrototypeOf(value) === null ||
          Object.getPrototypeOf(Object.getPrototypeOf(value)) === null,
        path,
      );
      if (list(value)) bound(value.length <= limit.rows, path);
      check(!own(value, "toJSON"), path);
      for (const k of keys(value)) {
        const next = pointer(path, k);
        check(
          !forbidden(k),
          next,
          "PROP_NOT_ALLOWED",
          JSON_TOOLS ? "Reserved key" : undefined,
        );
        const d = Object.getOwnPropertyDescriptor(value, k);
        check(own(d, "value"), next);
        budget.left -= k.length;
        inspect(d.value, next, depth + 1, budget);
      }
    } else {
      check(
        value === null ||
          typeof value === "boolean" ||
          typeof value === "string" ||
          Number.isFinite(value),
        path,
      );
      if (typeof value === "string")
        bound((budget.left -= value.length) >= 0, path);
    }
    return value;
  }
  function size(text, path) {
    bound(text.length <= limit.bytes, path);
    const bytes = new Blob([text]).size;
    bound(bytes <= limit.bytes, path);
    return bytes;
  }
  function validateData(data) {
    inspect(data, "/data");
    return size(JSON.stringify(data), "/data");
  }
  function parse(input) {
    if (typeof input !== "string") input = JSON.stringify(inspect(input));
    size(input, "");
    // Reject excessive nesting before the recursive reviver runs.
    let depth = 0;
    for (const token of input.matchAll(/"(?:[^"\\]|\\.)*"|[{}[\]]/g)) {
      if (token[0][0] !== '"') depth += "[{".includes(token[0]) ? 1 : -1;
      bound(depth <= limit.depth + 1, "");
    }
    const value = JSON.parse(input, (k, v) => {
      check(
        !forbidden(k),
        pointer("", k),
        "PROP_NOT_ALLOWED",
        JSON_TOOLS ? "Reserved key" : undefined,
      );
      return v;
    });
    inspect(value);
    shape(value, "", ["version", "data", "frames"]);
    check(value.version === 1, "/version");
    check(object(value.data), "/data");
    for (const key of keys(value.data))
      check(
        identifier.test(key) && !["frames", "methods"].includes(key),
        pointer("/data", key),
      );
    return value;
  }
  function update(input, config = {}) {
    if (dead) return result;
    try {
      const next = parse(input);
      const host =
        typeof options.el === "string"
          ? document.querySelector(options.el)
          : options.el;
      check(
        host?.nodeType === 1 && !host.closest("form,button,a,label"),
        "/el",
        "INVALID_HOST",
        JSON_TOOLS ? "Choose a neutral container" : undefined,
      );
      if (current && (config.dataMerge ?? options.dataMerge) === "keep") {
        plan(next);
        for (const key of keys(next.data))
          if (
            own(current.data, key) &&
            kind(next.data[key]) === kind(current.data[key])
          )
            next.data[key] = copy(current.data[key]);
      }
      next.bytes = validateData(next.data);
      const tree = plan(next);
      if (!root) {
        root = document.createElement("div");
        root.style.cssText =
          "contain:layout paint;isolation:isolate;overflow:hidden";
        host.append(root);
      }
      commit(next, tree);
      generation++;
    } catch (e) {
      invalid(e);
    }
    return result;
  }
  const approved = new WeakSet();
  function commit(next, tree) {
    reconcile(root, tree);
    current = next;
    result.errors = [];
  }
  const records = new WeakMap();
  function reconcile(parent, tree) {
    const record = records.get(parent);
    if (record?.tree === tree) return;
    const previous = record?.nodes ?? new Map(),
      next = new Map();
    let anchor = parent.firstChild;
    for (const { id, tag, props, children } of tree) {
      const old = previous.get(id);
      const node = old?.node ?? document.createElement(tag);
      if (!old && tag === "form")
        node.addEventListener("submit", (e) => e.preventDefault());
      for (const name of keys(old?.props ?? {}))
        if (!own(props, name)) {
          if (events.includes(name)) node[name] = null;
          else if (name === "textContent" || name === "value") node[name] = "";
          else if (name === "checked") node.checked = false;
          else node.removeAttribute(name);
        }
      for (const [name, value] of entries(props)) {
        if (events.includes(name)) {
          if (approved.has(value)) node[name] = value;
        } else if (name === "style") {
          if (value !== old?.props.style) {
            node.removeAttribute("style");
            Object.assign(node.style, value);
          }
        } else if (
          name === "textContent" ||
          name === "checked" ||
          name === "value"
        ) {
          if (node[name] !== value) node[name] = value;
        } else if (node.getAttribute(name) !== value)
          node.setAttribute(name, value);
      }
      if (children.length || old?.children) reconcile(node, children);
      if (node !== anchor) parent.insertBefore(node, anchor);
      anchor = node.nextSibling;
      next.set(id, { node, props, children: children.length });
    }
    for (const [id, { node }] of previous) if (!next.has(id)) node.remove();
    records.set(parent, { tree, nodes: next });
  }
  function locate(data, name, scope, path, write = false) {
    check(typeof name === "string", path);
    bound(name.length <= limit.expression, path);
    const parts = name.split(".");
    const first = parts[0];
    const local = own(scope, first);
    check(!write || !first.startsWith("$"), path);
    let value = local ? scope : data,
      parent,
      key;
    for (const part of parts) {
      parent = value;
      key = part;
      check(
        !forbidden(part) &&
          /^[$\w]+$/.test(part) &&
          (list(parent) || object(parent)) &&
          own(parent, part) &&
          !(write && list(parent) && part === "length"),
        path,
        "UNKNOWN_DATA_PATH",
        name,
      );
      value = parent[part];
    }
    return { parent, key, value };
  }
  const cache = new Map();
  function evaluate(value, data, scope, path, probe = false) {
    if (typeof value !== "string") return value;
    bound(value.length <= limit.expression, path);
    for (const match of value.matchAll(/{{([^{}]*)}}/g)) {
      const name = match[1].trim();
      if (probe && scope[name.split(".")[0]] === unknown) {
        check(
          !name.split(".").some(forbidden),
          path,
          "UNKNOWN_DATA_PATH",
          name,
        );
        continue;
      }
      locate(data, name, scope, path);
    }
    check(
      !value.replace(/{{[^{}]+}}/g, "").match(/{{|}}/),
      path,
      "INVALID_EXPRESSION",
      JSON_TOOLS ? "Check braces" : undefined,
    );
    try {
      if (!cache.has(value)) {
        if (cache.size >= limit.nodes) cache.clear();
        cache.set(value, api.compile(value));
      }
      if (probe) return;
      const read = cache.get(value);
      const output = read(
        new Proxy(data, {
          get: (target, key) => (own(scope, key) ? scope[key] : target[key]),
          getOwnPropertyDescriptor: (target, key) =>
            Object.getOwnPropertyDescriptor(
              own(scope, key) ? scope : target,
              key,
            ),
        }),
      );
      return output;
    } catch {
      check(
        false,
        path,
        "INVALID_EXPRESSION",
        JSON_TOOLS ? "Check expression syntax" : undefined,
      );
    }
  }
  const unknown = Symbol(),
    remaining = Symbol();
  function actionValue(value, data, scope, path, probe) {
    if (list(value))
      return value.map((v, i) =>
        actionValue(v, data, scope, pointer(path, i), probe),
      );
    if (object(value))
      return Object.fromEntries(
        entries(value).map(([k, v]) => [
          k,
          actionValue(v, data, scope, pointer(path, k), probe),
        ]),
      );
    const output = evaluate(value, data, scope, path, probe);
    if (!probe && typeof output === "string")
      bound((scope[remaining] -= output.length) >= 0, path);
    return output;
  }
  function validateArgs(cap, args, path) {
    shape(args, path, keys(cap.params));
    for (const [name, rule] of entries(cap.params)) {
      const [type, max] = rule.split(":max");
      check(
        kind(args[name]) === type && (!max || args[name].length <= Number(max)),
        pointer(path, name),
        "TYPE_MISMATCH",
        rule,
      );
    }
  }
  function actions(action, path, source, scope, probe = false) {
    const steps = [];
    function add(a, p) {
      check(object(a), p);
      const op = keys(a)[0];
      check(
        operations.includes(op) && level >= (op === "call" ? 3 : 2),
        p,
        "PROP_NOT_ALLOWED",
        JSON_TOOLS ? "Check action level" : undefined,
      );
      shape(a, p, [op], op === "call" ? ["args", "result"] : []);
      const arg = a[op],
        at = pointer(p, op);
      if (op === "sequence") {
        check(list(arg) && arg.length, at);
        arg.forEach((item, i) => add(item, pointer(at, i)));
        return;
      }
      function target(name, sub = at) {
        if (
          probe &&
          typeof name === "string" &&
          scope[name.split(".")[0]] === unknown
        ) {
          check(!name.split(".").some(forbidden), sub);
          return {};
        }
        return locate(source, name, scope, sub, true);
      }
      const expr = (v, sub) => actionValue(v, source, scope, sub, true);
      if (op === "set") {
        check(object(arg) && keys(arg).length, at);
        for (const [name, v] of entries(arg)) {
          const sub = pointer(at, name);
          const dest = target(name, sub);
          expr(v, sub);
          if (!probe && !(typeof v === "string" && v.includes("$event"))) {
            const sample = evaluate(v, source, scope, sub);
            check(kind(dest.value) === kind(sample), sub);
          }
          steps.push({ op, name, v, p: sub });
        }
      } else {
        if (op === "toggle") {
          const dest = target(arg);
          if (!probe) check(typeof dest.value === "boolean", at);
        } else if (op === "call") {
          check(
            typeof arg === "string" &&
              own(caps, arg) &&
              typeof caps[arg].run === "function",
            at,
            "UNKNOWN_CAPABILITY",
            JSON_TOOLS ? "Select a host capability" : undefined,
          );
          const params = caps[arg].params ?? {};
          shape(a.args ?? {}, p, keys(params));
          expr(a.args ?? {}, p);
          if (own(a, "result")) target(a.result);
        } else {
          const key = op === "push" ? "value" : "where";
          shape(arg, at, ["to", key]);
          const dest = target(arg.to);
          if (!probe) check(list(dest.value), at);
          if (key === "where")
            check(object(arg.where) && keys(arg.where).length === 1, at);
          expr(arg[key], at);
        }
        steps.push({ op, arg, a, p: at });
      }
      bound(steps.length <= limit.operations, p);
    }
    add(action, path);
    return steps;
  }
  function findRow(data, location) {
    for (const { parts, key, id } of location) {
      const rows = parts.reduce((value, part) => value?.[part], data);
      data = list(rows)
        ? rows.find((row) => own(row ?? {}, key) && row[key] === id)
        : undefined;
    }
    return data;
  }
  const uid = () =>
    "am-" +
    (globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2));
  async function execute(steps, version, locals, event) {
    if (dead || version !== current) return;
    const revision = generation;
    try {
      const scope = Object.create(null);
      scope[remaining] = limit.bytes;
      scope.$event = {
        value: String(event.currentTarget.value ?? ""),
        checked: !!event.currentTarget.checked,
        key: event.key ?? "",
      };
      bound(scope.$event.value.length <= limit.bytes, "/$event/value");
      const [step] = steps;
      if (
        steps.length === 1 &&
        step.op === "set" &&
        identifier.test(step.name) &&
        !own(locals, step.name) &&
        own(version.data, step.name)
      ) {
        const value = version.data[step.name];
        if (value === null || typeof value !== "object") {
          scope.$uid = uid();
          for (const [name, location] of entries(locals))
            scope[name] =
              name === "$index" ? location : findRow(version.data, location);
          const written = actionValue(
            step.v,
            version.data,
            scope,
            step.p,
            false,
          );
          check(kind(written) === kind(value), step.p);
          inspect(written, step.p, 1);
          const bytes =
            version.bytes +
            size(JSON.stringify(written), step.p) -
            size(JSON.stringify(value), step.p);
          bound(bytes <= limit.bytes, "/data");
          const next = {
            ...version,
            bytes,
            data: { ...version.data, [step.name]: written },
          };
          commit(next, plan(next, step.name));
          return;
        }
      }
      let next = { ...version, data: copy(version.data) };
      let data = next.data;
      for (const [name, location] of entries(locals))
        scope[name] = name === "$index" ? location : findRow(data, location);
      const get = (name, path) => locate(data, name, scope, path, true);
      for (const { op, name, v, arg, a, p } of steps) {
        scope.$uid = uid();
        const resolve = (x) => actionValue(x, data, scope, p, false);
        function assign(name, value) {
          const dest = get(name, p);
          check(kind(value) === kind(dest.value), p);
          dest.parent[dest.key] = value;
        }
        if (op === "set") assign(name, resolve(v));
        else if (op === "toggle") assign(arg, !get(arg, p).value);
        else if (op === "call") {
          const cap = caps[arg],
            args = resolve(a.args ?? {});
          validateArgs({ params: cap.params ?? {} }, args, p);
          let output;
          try {
            output = await cap.run(args);
          } catch {
            check(false, p, "ACTION_FAILED");
          }
          if (dead || generation !== revision) return;
          const changed = current !== version;
          if (changed) {
            if (!own(a, "result")) return;
            next = { ...current, data: copy(current.data) };
            data = next.data;
            const row = a.result.split(".")[0];
            if (own(locals, row)) {
              const live = findRow(data, locals[row]);
              if (live === undefined) return;
              scope[row] = live;
            }
          }
          if (own(a, "result")) {
            inspect(output, p);
            const text = JSON.stringify(output);
            size(text, p);
            assign(a.result, JSON.parse(text));
          }
          if (changed) {
            next.bytes = validateData(data);
            break;
          }
        } else {
          const rows = get(arg.to, p).value;
          check(list(rows), p);
          if (op === "push") rows.push(resolve(arg.value));
          else {
            const [[key, value]] = entries(resolve(arg.where));
            const index = rows.findIndex(
              (row) => object(row) && own(row, key) && row[key] === value,
            );
            if (index >= 0) rows.splice(index, 1);
          }
        }
        next.bytes = validateData(data);
      }
      commit(next, plan(next));
    } catch (e) {
      if (!dead && generation === revision)
        invalid(
          e?.path !== undefined
            ? e
            : {
                path: "",
                code: "ACTION_FAILED",
                hint: JSON_TOOLS ? "Check capability or action" : "",
              },
        );
    }
  }
  const repeatPlans = new WeakMap();
  function plan(version, changed) {
    let previous =
      changed === undefined ? undefined : repeatPlans.get(current);
    const memo = new Map();
    const { frames: specFrames } = version;
    let reads;
    const data = new Proxy(version.data, {
      get(target, key) {
        reads?.add(key);
        return target[key];
      },
    });
    let count = 0,
      outputBudget = limit.bytes;
    function build(frames, path, scope = {}, locals = {}, probe = false) {
      check(object(frames) && keys(frames).length, path);
      const tree = [];
      for (const [name, body] of entries(frames)) {
        const tag = tagRE.exec(name)?.[1],
          at = pointer(path, name);
        check(
          tag,
          at,
          "UNKNOWN_TAG",
          JSON_TOOLS ? "Choose a supported tag" : undefined,
        );
        bound(++count <= limit.nodes, at);
        const props = Object.create(null),
          children = {};
        let repeat;
        if (tag === "button") props.type = "button";
        if (tag === "form" || tag === "input" || tag === "textarea")
          props.autocomplete = "off";
        if (tag === "img" || tag === "a") props.referrerpolicy = "no-referrer";
        const attrs = object(body) ? body : { textContent: body };
        for (const [key, value] of entries(attrs)) {
          const sub = pointer(at, key);
          if (tagRE.test(key)) {
            children[key] = value;
            continue;
          }
          if (key === "$repeat") {
            repeat = value;
            continue;
          }
          if (events.includes(key)) {
            check(key !== "onsubmit" || tag === "form", sub);
            const steps = actions(
              value,
              sub,
              data,
              {
                ...scope,
                $event: { value: "", checked: false, key: "" },
                $uid: "",
              },
              probe,
            );
            const handler = (event) => {
              if (
                current?.frames === specFrames &&
                root.contains(event.currentTarget)
              )
                execute(steps, current, locals, event);
            };
            approved.add(handler);
            props[key] = handler;
            continue;
          }
          check(
            common.includes(key) || extra[tag]?.includes(key),
            sub,
            "PROP_NOT_ALLOWED",
            JSON_TOOLS ? "Remove property" : undefined,
          );
          if (key === "style") {
            check(object(value), sub);
            for (const [property, css] of entries(value))
              check(
                styles.includes(property) &&
                  typeof css === "string" &&
                  /^(?:#[a-f0-9]{3,8}|[a-z]{1,20}|[1-9]00)$/i.test(css),
                pointer(sub, property),
                "PROP_NOT_ALLOWED",
                JSON_TOOLS ? "Use a color or keyword" : undefined,
              );
            props.style = value;
          } else if (key === "class" || key === "className") {
            check(
              typeof value === "string" &&
                value
                  .split(/\s+/)
                  .every(
                    (c) => /^[\w-]+$/.test(c) && options.classes?.includes(c),
                  ),
              sub,
              "PROP_NOT_ALLOWED",
              JSON_TOOLS ? "Use approved classes" : undefined,
            );
            props.class = value;
          } else if (key === "href" || key === "src") {
            check(
              typeof value === "string" &&
                value.length &&
                !/[{}\\\[\]\s]/.test(value) &&
                !value.startsWith("//"),
              sub,
              "URL_NOT_ALLOWED",
              JSON_TOOLS ? "Use a static relative URL" : undefined,
            );
            let url;
            try {
              url = new URL(value, location.href);
            } catch {}
            check(
              url &&
                ["http:", "https:"].includes(url.protocol) &&
                !url.username &&
                !url.password &&
                (url.origin === location.origin ||
                  (options.urls?.origins?.includes(url.origin) &&
                    (key === "href" || options.urls.images === true))),
              sub,
              "URL_NOT_ALLOWED",
              JSON_TOOLS ? "Check origin and image permission" : undefined,
            );
            props[key] = url.href;
          } else if (key === "type") {
            check(
              (tag === "button" ? ["button", "submit"] : types).includes(value),
              sub,
              "PROP_NOT_ALLOWED",
              JSON_TOOLS ? "Check control type" : undefined,
            );
            props.type = value;
          } else {
            check(["string", "number", "boolean"].includes(typeof value), sub);
            const output = evaluate(value, data, scope, sub, probe);
            if (probe) continue;
            if (flags.includes(key)) {
              check(typeof output === "boolean", sub);
              if (key === "checked") props.checked = output;
              else if (key === "show" ? !output : output)
                props[key === "show" ? "hidden" : key.toLowerCase()] = "";
            } else {
              check(
                ["string", "number", "boolean"].includes(typeof output),
                sub,
              );
              if (key === "colSpan")
                check(
                  Number.isInteger(output) && output > 0 && output <= 100,
                  sub,
                );
              props[key] = String(output);
            }
          }
        }
        for (const val of Object.values(props))
          if (typeof val === "string")
            bound((outputBudget -= val.length) >= 0, at);
        const nested = keys(children).length > 0;
        check(
          !(nested && repeat !== undefined) &&
            (!(nested || repeat !== undefined) ||
              (!own(attrs, "textContent") &&
                !["img", "input", "br", "textarea"].includes(tag))),
          at,
        );
        let nodes = [];
        if (repeat !== undefined) {
          const outer = !reads;
          const cached = outer && previous?.get(repeat);
          if (cached && !cached.reads.has(changed)) {
            bound(
              (count += cached.count) <= limit.nodes &&
                (outputBudget -= cached.bytes) >= 0,
              at,
            );
            memo.set(repeat, cached);
            tree.push({ tag, id: name, props, children: cached.nodes });
            continue;
          }
          const startCount = count,
            startBytes = outputBudget;
          if (outer) reads = new Set();
          const sub = pointer(at, "$repeat");
          shape(repeat, sub, ["items", "as", "key", "render"]);
          const { items, as, key, render } = repeat;
          check(
            typeof as === "string" &&
              identifier.test(as) &&
              !forbidden(as) &&
              !own(data, as) &&
              !own(scope, as) &&
              typeof key === "string" &&
              identifier.test(key) &&
              !forbidden(key) &&
              typeof items === "string" &&
              object(render) &&
              keys(render).length === 1,
            sub,
          );
          const parts = items.split(".");
          const rows =
            probe && scope[parts[0]] === unknown
              ? []
              : locate(data, items, scope, sub).value;
          check(list(rows), sub);
          const [parent] = parts;
          const relative = own(locals, parent);
          const base = relative ? locals[parent] : [];
          const listPath = relative ? parts.slice(1) : parts;
          const seen = new Set();
          for (let i = 0; i < Math.max(1, rows.length); i++) {
            const row = rows.length ? rows[i] : unknown;
            const id = row === unknown ? null : row?.[key];
            check(
              row === unknown ||
                (object(row) &&
                  own(row, key) &&
                  ["string", "number"].includes(typeof id) &&
                  !seen.has(id)),
              sub,
              "INVALID_KEY",
              JSON_TOOLS ? "Expected unique row keys" : undefined,
            );
            seen.add(id);
            const [child] = build(
              render,
              sub + "/render",
              { ...scope, [as]: row, $index: i },
              {
                ...locals,
                [as]: [...base, { parts: listPath, key, id }],
                $index: i,
              },
              probe || !rows.length,
            );
            if (rows.length) {
              child.id = JSON.stringify([child.tag, id]);
              nodes.push(child);
            }
          }
          if (outer) {
            memo.set(repeat, {
              reads,
              nodes,
              count: count - startCount,
              bytes: startBytes - outputBudget,
            });
            reads = undefined;
          }
        } else if (nested) nodes = build(children, at, scope, locals, probe);
        tree.push({ tag, id: name, props, children: nodes });
      }
      return tree;
    }
    const tree = build(specFrames, "/frames");
    previous = undefined;
    repeatPlans.set(version, memo);
    return tree;
  }
  return update(spec);
}
api.json = json;

if (JSON_TOOLS) {
  const examples = [
    [{ name: "Ada" }, { p: "Bonjour {{name}}" }],
    [
      { open: true },
      {
        button: { textContent: "Basculer", onclick: { toggle: "open" } },
        p: { show: "{{open}}", textContent: "Détails" },
      },
    ],
    [
      { count: 0 },
      {
        button: {
          textContent: "Total {{count}}",
          onclick: { set: { count: "[{{count}} + 1]" } },
        },
      },
    ],
    [
      { items: [{ id: 1, text: "Lampe" }] },
      {
        ul: {
          $repeat: {
            items: "items",
            as: "item",
            key: "id",
            render: { li: "{{item.text}}" },
          },
        },
      },
    ],
  ].map(([data, frames]) => ({ version: 1, data, frames }));
  api.schema = (options = {}) => {
    const limit = limits(options);
    const text = { type: "string", maxLength: limit.expression };
    const scalar = { anyOf: [text, { type: "boolean" }, { type: "number" }] };
    const ref = (name) => ({ $ref: "#/$defs/" + name });
    const record = (properties, required = keys(properties)) => ({
      type: "object",
      properties,
      required,
      additionalProperties: false,
    });
    const path = { type: "string", pattern: "^[$a-zA-Z_][\\w$]*(?:\\.\\w+)*$" };
    const map = {
      type: "object",
      minProperties: 1,
      maxProperties: limit.operations,
    };
    const args = {
      set: map,
      toggle: path,
      push: record({ to: path, value: {} }),
      remove: record({ to: path, where: { ...map, maxProperties: 1 } }),
      sequence: {
        type: "array",
        minItems: 1,
        maxItems: limit.operations,
        items: ref("action"),
      },
    };
    const choices = operations
      .filter((op) => op !== "call")
      .map((op) => record({ [op]: args[op] }));
    if ((options.level ?? 3) >= 3)
      for (const [name, cap] of entries(options.capabilities ?? {})) {
        const params = cap.params ?? {};
        choices.push(
          record(
            {
              call: { const: name },
              args: record(
                Object.fromEntries(
                  entries(params).map(([k, rule]) => {
                    const [type, max] = rule.split(":max");
                    return [
                      k,
                      {
                        type: type === "string" ? ["string"] : [type, "string"],
                        ...(max ? { maxLength: Number(max) } : {}),
                      },
                    ];
                  }),
                ),
              ),
              result: path,
            },
            keys(params).length ? ["call", "args"] : ["call"],
          ),
        );
      }
    const patterns = {};
    const classes = (options.classes ?? [])
      .filter((name) => /^[\w-]+$/.test(name))
      .join("|");
    const special = {
      class: {
        type: "string",
        pattern: "^(?:" + classes + ")(?:\\s+(?:" + classes + "))*$",
      },
      style: ref("style"),
      href: { type: "string", pattern: "^(?!//|javascript:|data:)[^{}\\s]+$" },
    };
    special.src = special.href;
    special.className = special.class;
    const css = {
      type: "string",
      pattern: "^(?:#[a-fA-F0-9]{3,8}|[a-zA-Z]{1,20}|[1-9]00)$",
    };
    const safeKey = { not: { enum: [...reserved, "toJSON"] } };
    const definitions = {
      scalar,
      action: { oneOf: choices },
      style: record(Object.fromEntries(styles.map((k) => [k, css])), []),
      value: {
        anyOf: [
          { type: ["null", "boolean", "number", "string"] },
          { type: "array", maxItems: limit.rows, items: ref("value") },
          {
            type: "object",
            propertyNames: safeKey,
            additionalProperties: ref("value"),
          },
        ],
      },
    };
    for (const tag of tags) {
      const props = {};
      for (const key of [...common, ...(extra[tag] ?? [])]) {
        if (key === "type")
          props.type = {
            enum: tag === "button" ? ["button", "submit"] : types,
          };
        else if (key === "class" || key === "className") {
          if (options.classes?.length) props[key] = special[key];
        } else props[key] = special[key] ?? ref("scalar");
      }
      if ((options.level ?? 3) >= 2)
        for (const event of events)
          if (event !== "onsubmit" || tag === "form")
            props[event] = ref("action");
      const branch = record(props, []);
      if (!["img", "br", "input", "textarea"].includes(tag)) {
        props.$repeat = record({
          items: path,
          as: text,
          key: text,
          render: { ...ref("frames"), maxProperties: 1 },
        });
        delete branch.additionalProperties;
        branch.allOf = [ref("children")];
        branch.unevaluatedProperties = false;
      }
      definitions[tag] = { anyOf: [ref("scalar"), branch] };
      patterns["^" + tag + "(?:[A-Z0-9][A-Za-z0-9_]*)?$"] = ref(tag);
    }
    definitions.children = { type: "object", patternProperties: patterns };
    definitions.frames = {
      type: "object",
      minProperties: 1,
      maxProperties: limit.nodes,
      patternProperties: patterns,
      additionalProperties: false,
    };
    return {
      $schema: "https://json-schema.org/draft/2020-12/schema",
      ...record({
        version: { const: 1 },
        data: {
          type: "object",
          propertyNames: {
            pattern: identifier.source,
            not: { enum: [...reserved, "frames", "methods", "toJSON"] },
          },
          additionalProperties: ref("value"),
        },
        frames: ref("frames"),
      }),
      $defs: definitions,
    };
  };
  api.promptGuide = (options = {}) =>
    JSON.stringify({
      format:
        "JSON v1 {version:1,data,frames}. Use {{path}}, [{{n}} + 1], $repeat {items,as,key,render}. Only declared paths. No code, HTML or dynamic URLs.",
      tags,
      common,
      extra,
      types,
      styles,
      classes: options.classes ?? [],
      events: options.level === 1 ? [] : events,
      actions: operations.slice(0, [0, 0, 5, 6][options.level ?? 3]),
      capabilities: entries(options.capabilities ?? {}).map(([name, cap]) => [
        name,
        cap.params ?? {},
      ]),
      limits: limits(options),
      examples:
        options.level === 1
          ? [
              examples[0],
              examples[3],
              {
                version: 1,
                data: { ok: true },
                frames: { p: { show: "{{ok}}", textContent: "OK" } },
              },
              { version: 1, data: { n: 2 }, frames: { strong: "[{{n}} * 3]" } },
            ]
          : examples,
    });
}
