// Expressions are closures over paths, never source assembled from application data.
export function pathOf(name) {
  const parts = name.trim().split(".");
  if (
    parts.some(
      (k) =>
        !/^[\w$]+$/.test(k) ||
        ["constructor", "__proto__", "prototype"].includes(k),
    )
  )
    throw new SyntaxError("INVALID_PATH: " + name);
  return parts;
}
function reference(name) {
  if (name.endsWith("()")) return () => "{{" + name + "}}";
  const path = pathOf(name);
  if (["methods", "frames"].includes(path[0])) return () => undefined;
  return (ctx) => {
    let value = ctx;
    for (const key of path) {
      if (value == null || !Object.hasOwn(value, key)) return undefined;
      value = value[key];
      if (typeof value === "function") return undefined;
    }
    return value && typeof value === "object" ? undefined : value;
  };
}
const ops = {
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
  "<=": (a, b) => a <= b,
};
const priorities = {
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
  "%": 6,
};
function expression(source) {
  const tokens =
    /\s*(\{\{[^{}]+\}\}|"[^"]*"|'[^']*'|\d+(?:\.\d+)?|true|false|null|===|!==|>=|<=|&&|\|\||\?\?|[!?():+*/%<>-])/y;
  const input = source.trim();
  let pos = 0,
    token;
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
    let result = atom();
    while (Object.hasOwn(priorities, token) && priorities[token] > level) {
      const operator = next(),
        left = result,
        right = parse(priorities[operator]);
      if (operator === "&&") result = (c) => left(c) && right(c);
      else if (operator === "||") result = (c) => left(c) || right(c);
      else if (operator === "??") result = (c) => left(c) ?? right(c);
      else result = (c) => ops[operator](left(c), right(c));
    }
    if (!level && token === "?") {
      next();
      const yes = parse();
      if (next() !== ":") throw new SyntaxError("EXPECTED :");
      const no = parse();
      return (c) => (result(c) ? yes(c) : no(c));
    }
    return result;
  }
  next();
  const result = parse();
  if (token) throw new SyntaxError("UNEXPECTED " + token);
  return result;
}
export function compile(value) {
  if (typeof value === "function") return (c) => value.call(c, c);
  if (typeof value !== "string") return () => value;
  return template(value);
}
function template(value, quoted = false) {
  const parts = [];
  let offset = 0;
  const tokens = quoted
    ? /\\[\[\]\\]|\{\{([^{}]+)\}\}/g
    : /\\[\[\]\\]|\{\{([^{}]+)\}\}|\[(?:"[^"]*"|'[^']*'|[^\[\]"'])*\]/g;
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
  return (c) => parts.map((p) => (typeof p === "function" ? p(c) : p)).join("");
}
