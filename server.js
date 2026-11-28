// Tiny zero-dependency dev/prod server: serves /public and POST /api/chat
// Run:  node server.js     (Node 18+)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { askGuide } from './lib/chat.js';

const root = path.dirname(fileURLToPath(import.meta.url));
const pub = path.join(root, 'public');

// load .env (KEY=value per line)
try {
  for (const line of fs.readFileSync(path.join(root, '.env'), 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
} catch {}

const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.glb': 'model/gltf-binary', '.ico': 'image/x-icon', '.woff2': 'font/woff2',
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');

  if (url.pathname === '/api/chat') {
    if (req.method !== 'POST') { res.writeHead(405); return res.end(); }
    let body = '';
    for await (const c of req) { body += c; if (body.length > 20000) break; }
    try {
      const { messages } = JSON.parse(body || '{}');
      const reply = await askGuide(messages, req.socket.remoteAddress);
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ reply }));
    } catch (e) {
      res.writeHead(500, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: e.message }));
    }
    return;
  }

  let p = decodeURIComponent(url.pathname);
  if (p.endsWith('/')) p += 'index.html';
  const file = path.normalize(path.join(pub, p));
  if (!file.startsWith(pub)) { res.writeHead(403); return res.end('Forbidden'); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  });
});

const port = process.env.PORT || 3000;
server.listen(port, () => {
  console.log(`Portfolio running → http://localhost:${port}`);
  if (!process.env.ANTHROPIC_API_KEY) console.log('Note: no ANTHROPIC_API_KEY set — chat will use offline answers.');
});
