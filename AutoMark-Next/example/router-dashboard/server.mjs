import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { pathToFileURL } from 'node:url';

const assets = new Map([
  ['/AutoMark.js', [new URL('../.generated/router/AutoMark.js', import.meta.url), 'text/javascript']],
  ['/store.js', [new URL('store.js', import.meta.url), 'text/javascript']],
  ['/dashboard.js', [new URL('dashboard.js', import.meta.url), 'text/javascript']],
  ['/dashboard.css', [new URL('dashboard.css', import.meta.url), 'text/css']],
]);
const index = new URL('index.html', import.meta.url);

export function createDashboardServer() {
  return createServer((request, response) => {
    const pathname = new URL(request.url, 'http://localhost').pathname;
    const moduleDirectory = /^\/(?:pages|components)\//.test(pathname);
    const moduleAsset = /^\/(?:pages|components)\/[a-zA-Z0-9-]+\.js$/.test(pathname);
    if (moduleDirectory && !moduleAsset) {
      response.writeHead(404).end();
      return;
    }
    const [file, contentType] = moduleAsset
      ? [new URL('.' + pathname, import.meta.url), 'text/javascript']
      : assets.get(pathname) ?? [index, 'text/html'];
    const stream = createReadStream(file);
    stream.once('error', (error) => {
      if (moduleAsset && error.code === 'ENOENT') response.writeHead(404).end();
      else response.writeHead(500).end('Fichier indisponible. Exécutez npm run build:router.');
    });
    stream.once('open', () => {
      response.setHeader('Content-Type', contentType + '; charset=utf-8');
      stream.pipe(response);
    });
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const server = createDashboardServer();
  server.listen(Number(process.env.PORT ?? 4173), '127.0.0.1', () => {
    console.log('Tableau de bord AutoMark · http://127.0.0.1:' + server.address().port);
  });
}
