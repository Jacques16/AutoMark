const markupTags = new Set("A B STRONG I EM BR SPAN P CODE SMALL U".split(" "));
const discardTags = new Set(
  "SCRIPT STYLE TEMPLATE IFRAME OBJECT EMBED SVG MATH".toLowerCase().split(" "),
);
const urlNames = new Set(
  "href src action formaction poster xlink:href cite background longdesc usemap lowsrc dynsrc profile itemid".split(
    " ",
  ),
);
const blockedNames = new Set(
  "srcdoc outerhtml innerhtml outertext is ping srcset imagesrcset attributionsrc insertadjacenthtml constructor prototype __proto__".split(
    " ",
  ),
);
const cssFunctions = new Set(
  "rgb rgba hsl hsla hwb lab lch oklab oklch color color-mix calc min max clamp repeat minmax fit-content translate translatex translatey translate3d scale scalex scaley scale3d rotate rotatex rotatey skew skewx skewy matrix matrix3d perspective linear-gradient radial-gradient conic-gradient repeating-linear-gradient repeating-radial-gradient repeating-conic-gradient cubic-bezier steps".split(
    " ",
  ),
);

export function allowed(name, value) {
  name = name.toLowerCase();
  if (name.startsWith("on") || blockedNames.has(name)) return false;
  if (!urlNames.has(name) || value == null) return true;
  try {
    return ["http:", "https:", "mailto:", "tel:"].includes(
      new URL(value, "https://local.invalid").protocol,
    );
  } catch {
    return false;
  }
}

export function safeStyle(value) {
  const css = String(value ?? "");
  // Escapes, comments and indirect substitutions can hide resource references.
  if (/[\\@]|\/\*/.test(css)) return "";
  for (const [, name] of css.matchAll(/([\w-]+)\s*\(/g))
    if (!cssFunctions.has(name.toLowerCase())) return "";
  return css;
}

export function markup(node, html, warn) {
  const template = document.createElement("template");
  // Preserve the browser brand. The application owns its Trusted Types policy.
  template.innerHTML = globalThis.trustedTypes?.isHTML(html)
    ? html
    : String(html ?? "");
  for (const child of [...template.content.querySelectorAll("*")].reverse()) {
    if (!markupTags.has(child.tagName)) {
      warn?.("Removed element " + child.tagName);
      if (discardTags.has(child.localName)) child.remove();
      else child.replaceWith(...child.childNodes);
      continue;
    }
    for (const a of [...child.attributes])
      if (
        !["title", "class", "href", "target"].includes(a.name) ||
        (["href", "target"].includes(a.name) && child.tagName !== "A") ||
        !allowed(a.name, a.value)
      ) {
        warn?.("Removed attribute " + a.name);
        child.removeAttribute(a.name);
      }
    if (child.tagName === "A") child.rel = "noopener noreferrer";
  }
  node.replaceChildren(template.content);
}

// Only clone the branches consulted by a synchronous action.
export function actionSnapshot(data = {}) {
  const copies = new WeakMap();
  const snapshot = Object.create(null);
  for (const key of Object.keys(data)) {
    Object.defineProperty(snapshot, key, {
      enumerable: true,
      get() {
        const value = data[key];
        if (typeof value === "function") throw new TypeError("ACTION_FUNCTION " + key);
        if (value === null || typeof value !== "object") return value;
        if (!copies.has(value)) copies.set(value, copyBranch(value));
        return copies.get(value);
      },
    });
  }
  return Object.freeze(snapshot);
}

function copyBranch(value) {
  const copy = structuredClone(value);
  if (typeof SharedArrayBuffer !== "undefined") {
    const seen = new WeakSet();
    const pending = [copy];
    while (pending.length) {
      const value = pending.pop();
      if (!value || typeof value !== "object" || seen.has(value)) continue;
      seen.add(value);
      if (
        value instanceof SharedArrayBuffer ||
        (ArrayBuffer.isView(value) && value.buffer instanceof SharedArrayBuffer)
      )
        throw new TypeError("SHARED_ACTION_DATA");
      const children =
        value instanceof Map || value instanceof Set
          ? value.entries()
          : Object.values(value);
      for (const child of children) pending.push(child);
    }
  }
  return copy;
}
