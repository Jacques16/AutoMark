import { assembleRouterBundle } from "./assemble.mjs";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";

const root = new URL("../../", import.meta.url);
const generated = new URL("example/.generated/router/", root);

function replaceOnce(source, original, replacement) {
  if (source.split(original).length !== 2)
    throw new Error("Experimental integration needs updating: " + original);
  return source.replace(original, () => replacement);
}

const core = await readFile(new URL("res/AutoMark.js", root), "utf8");
await mkdir(generated, { recursive: true });
await writeFile(
  new URL("AutoMark.js", generated),
  await assembleRouterBundle(core),
);
await copyFile(
  new URL("example/routes/data.router.js", root),
  new URL("data.router.js", generated),
);
for (const file of ["routes.html", "routes.params.html"]) {
  const html = await readFile(new URL("example/routes/" + file, root), "utf8");
  const fixture = replaceOnce(
    html,
    '<script src="../.generated/page.js"></script>',
    "",
  );
  await writeFile(
    new URL(file, generated),
    replaceOnce(fixture, "../../res/AutoMark.js", "./AutoMark.js"),
  );
}
