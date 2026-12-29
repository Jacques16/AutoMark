import { execFileSync } from 'node:child_process'
import { copyFile } from 'node:fs/promises'
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../../', import.meta.url))

await build({
  absWorkingDir: root,
  entryPoints: {
    automark: 'src/browser.js',
    router: 'prototype/router/automark-router.js',
  },
  outdir: 'docs/public/runtime',
  bundle: true,
  platform: 'browser',
  format: 'iife',
  minify: true,
})

execFileSync(process.execPath, ['build-global.mjs', '--minify'], { cwd: root, stdio: 'inherit' })
await copyFile(
  new URL('../../dist/automark.global.js', import.meta.url),
  new URL('../public/runtime/automark.global.js', import.meta.url),
)

execFileSync(process.execPath, ['build-json.mjs'], { cwd: root, stdio: 'inherit' })
for (const name of ['automark-json.js', 'automark-json.runtime.js', 'automark-json.d.ts', 'automark.schema.json']) {
  await copyFile(new URL('../../dist/' + name, import.meta.url), new URL('../public/runtime/' + name, import.meta.url))
}
