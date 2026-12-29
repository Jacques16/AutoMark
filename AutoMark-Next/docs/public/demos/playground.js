const editor = document.querySelector('#code')
const preview = document.querySelector('#preview')
const output = document.querySelector('#html')
const error = document.querySelector('#error')
const runtime = new URL('../runtime/automark.js', location.href).href
const stylesheet = new URL('demo.css', location.href).href
let runId = 0

function run() {
  runId++
  output.textContent = ''
  error.textContent = ''
  const source = JSON.stringify(editor.value).replaceAll('<', '\\u003c')
  preview.srcdoc = `<!doctype html><html lang="fr"><meta charset="utf-8">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src ${new URL(runtime).origin} 'unsafe-inline' 'unsafe-eval'; style-src ${new URL(stylesheet).origin} 'unsafe-inline'; base-uri 'none'; form-action 'none'">
    <link rel="stylesheet" href="${stylesheet}"><main id="app"></main>
    <script src="${runtime}"></script>
    <script>
      const report = (type, value) => parent.postMessage({ runId: ${runId}, type, value }, '*')
      const app = document.querySelector('#app')
      const update = () => report('html', app.innerHTML)
      new MutationObserver(update).observe(app, {
        subtree: true, childList: true, characterData: true, attributes: true
      })
      addEventListener('error', event => report('error', event.message))
      addEventListener('unhandledrejection', event => report('error', String(event.reason)))
      try { Function(${source})() } catch (failure) { report('error', failure.message) }
      update()
    <\/script></html>`
}

addEventListener('message', ({ source, data }) => {
  if (source !== preview.contentWindow || data?.runId !== runId || typeof data.value !== 'string') return
  if (data.type === 'html') output.textContent = data.value
  if (data.type === 'error') error.textContent = data.value
})
document.querySelector('#run').addEventListener('click', run)
run()
