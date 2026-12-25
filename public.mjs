// 公网演示进程仅提供模拟数据，不导入本地账号、数据库和联调代理。
import { createServer } from 'node:http';
import { readFileSync, readdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { WebSocketServer } from 'ws';
const assets = new Map();
for (const path of [
  '/index.html',
  ...readdirSync('dist/assets').map((name) => '/assets/' + name),
]) {
  const raw = readFileSync('dist' + path);
  assets.set(path, {
    raw,
    gzip: gzipSync(raw),
    type: path.endsWith('.js')
      ? 'text/javascript'
      : path.endsWith('.css')
        ? 'text/css'
        : 'text/html',
  });
}
const guest = {
  name: '访客',
  guest: true,
  role: 'viewer',
  permissions: ['read'],
};
const server = createServer((req, res) => {
  const path = req.url.split('?')[0];
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; object-src 'none'; base-uri 'none'",
  );
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET' && req.method !== 'HEAD')
    return res.writeHead(405).end();
  if (['/health', '/control/me', '/control/changes'].includes(path)) {
    res.setHeader('Content-Type', 'application/json');
    return res.end(
      JSON.stringify(
        path === '/health' ? { ok: true } : path.endsWith('me') ? guest : [],
      ),
    );
  }
  const item = assets.get(path === '/' ? '/index.html' : path);
  if (!item) return res.writeHead(404).end();
  if (path.startsWith('/assets/'))
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.setHeader('Content-Type', item.type + '; charset=utf-8');
  res.setHeader('Vary', 'Accept-Encoding');
  if (req.headers['accept-encoding']?.includes('gzip')) {
    res.setHeader('Content-Encoding', 'gzip');
    return res.end(item.gzip);
  }
  res.end(item.raw);
});
const sockets = new WebSocketServer({ noServer: true, maxPayload: 128 });
const rows = [];
let seq = 0;
server.on('upgrade', (req, socket, head) => {
  if (
    req.url !== '/telemetry' ||
    sockets.clients.size >= 100 ||
    req.headers.origin !==
      (process.env.PUBLIC_ORIGIN || 'http://' + req.headers.host)
  )
    return socket.destroy();
  sockets.handleUpgrade(req, socket, head, (ws) => {
    ws.on('error', () => ws.terminate());
    ws.on('message', () => ws.close());
    ws.alive = true;
    ws.on('pong', () => (ws.alive = true));
    ws.send(JSON.stringify({ type: 'snapshot', rows }));
  });
});
setInterval(() => {
  seq++;
  const row = {
    seq,
    time: Date.now(),
    value: +(
      5 +
      Math.sin(seq / 9) * 0.34 +
      Math.cos(seq / 3) * 0.08 +
      (seq % 37 === 0 ? 1 : 0)
    ).toFixed(3),
  };
  rows.push(row);
  if (rows.length > 120) rows.shift();
  const message = JSON.stringify({ type: 'sample', row });
  for (const ws of sockets.clients) {
    if (ws.readyState !== 1) continue;
    if (ws.bufferedAmount > 65536 || (!ws.alive && seq % 10 === 0)) {
      ws.terminate();
      continue;
    }
    if (seq % 10 === 0) {
      ws.alive = false;
      ws.ping();
    }
    ws.send(message);
  }
}, 1000);
server.listen(
  Number(process.env.PORT || 8080),
  process.env.HOST || '127.0.0.1',
);
