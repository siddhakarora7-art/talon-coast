// Tiny static server for local play: node serve.js, then open http://localhost:5178
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const root = import.meta.dirname;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg' };
http.createServer((q, r) => {
  const p = path.normalize(path.join(root, decodeURIComponent(q.url.split('?')[0])));
  const f = p.endsWith(path.sep) ? p + 'index.html' : p;
  if (!f.startsWith(root + path.sep)) { r.writeHead(403).end(); return; }
  fs.readFile(f, (e, d) => {
    if (e) { r.writeHead(404).end('not found'); return; }
    r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }).end(d);
  });
}).listen(process.env.PORT || 5178, '127.0.0.1');
