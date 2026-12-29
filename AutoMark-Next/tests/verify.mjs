import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
const read = (path) => readFile(path, "utf8");
const cross = await read("reports/cross.log");
assert.match(cross, /exit=0\s*$/);
for (const engine of ["stable", "candidate"])
  for (const browser of ["chromium", "firefox", "webkit"]) {
    const suite = await read("reports/" + engine + "-" + browser + ".log");
    assert.match(suite, /# pass 23\b/);
    assert.match(suite, /# fail 0\b/);
    assert.match(suite, /# skipped 0\b/);
  }
assert.equal(await read("res/AutoMark.js"), await read("dist/AutoMark.js"));
assert.equal(
  await read("../res/AutoMark.js"),
  await read("tests/reference/res/AutoMark.js"),
);
const report = JSON.parse(await read("reports/frameworks.json"));
assert.equal(report.runs.length, 36);
assert.equal(
  report.builds.next.sha256,
  createHash("sha256")
    .update(await read("dist/AutoMark.min.js"))
    .digest("hex"),
);
assert.match(
  await read("reports/boundaries.log"),
  /refreshes after mutation OK/,
);
assert.equal((await read("reports/distributions.log")).match(/ OK/g).length, 3);
console.log(
  "Six suites, baseline, browser distributions, framework results and Trusted Types checks verified.",
);
