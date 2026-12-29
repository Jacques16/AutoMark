import { writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const [entry, destination] = process.argv.slice(2);
if (!entry || !destination) {
  throw new Error('Usage: node prototype/frames/build.mjs <page.mjs> <output-directory>');
}

const pagePath = resolve(entry);
const outputDirectory = resolve(destination);
const { default: page } = await import(pathToFileURL(pagePath).href);
const { lang, title, description, styles = [] } = page.head;
const corePath = fileURLToPath(new URL('../../res/AutoMark.js', import.meta.url));

await build({
  stdin: {
    resolveDir: dirname(pagePath),
    sourcefile: 'frames-entry.js',
    contents: [
      `import ${JSON.stringify(corePath)};`,
      ...styles.map((path) => `import ${JSON.stringify(path)};`),
      `import page from ${JSON.stringify(pagePath)};`,
      'const { head, ...options } = page;',
      'new window.AutoMark({ ...options, el: "#app" });',
    ].join('\n'),
  },
  bundle: true,
  outfile: join(outputDirectory, 'app.js'),
});

const escapes = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const escapeHtml = (value) => String(value).replace(/[&<>"]/g, (character) => escapes[character]);

await writeFile(join(outputDirectory, 'index.html'), `<!doctype html>
<html lang="${escapeHtml(lang)}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}</title>
${description ? `  <meta name="description" content="${escapeHtml(description)}">\n` : ''}${styles.length ? '  <link rel="stylesheet" href="./app.css">\n' : ''}  <script defer src="./app.js"></script>
</head>
<body>
  <div id="app"></div>
</body>
</html>
`);

console.log(`Built ${join(outputDirectory, 'index.html')}`);
