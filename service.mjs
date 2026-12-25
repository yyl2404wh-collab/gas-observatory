import { DatabaseSync } from 'node:sqlite';
import {
  randomBytes,
  scryptSync,
  timingSafeEqual,
  randomUUID,
} from 'node:crypto';
import { WebSocketServer } from 'ws';
import { mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
const grants = {
  admin: ['read', 'repair', 'export', 'audit', 'manage'],
  operator: ['read', 'repair', 'export', 'audit'],
  viewer: ['read'],
};
export function attach(server) {
  const root = process.env.GAS_TEST_DIR || join(homedir(), '.gas-observatory');
  mkdirSync(root, { recursive: true });
  const db = new DatabaseSync(join(root, 'demo.sqlite'));
  db.exec(
    'CREATE TABLE IF NOT EXISTS users(name TEXT PRIMARY KEY,salt TEXT,hash BLOB,role TEXT);CREATE TABLE IF NOT EXISTS logs(id INTEGER PRIMARY KEY,at TEXT,actor TEXT,action TEXT,ids TEXT);CREATE TABLE IF NOT EXISTS repaired(id TEXT PRIMARY KEY)',
  );
  const user = (name) =>
    db.prepare('SELECT * FROM users WHERE name=?').get(name);
  if (!user('admin')) {
    const credentials = [];
    for (const [name, role] of Object.entries({
      admin: 'admin',
      operator: 'operator',
      viewer: 'viewer',
    })) {
      const pass = randomBytes(12).toString('base64url'),
        salt = randomUUID();
      db.prepare('INSERT INTO users VALUES(?,?,?,?)').run(
        name,
        salt,
        scryptSync(pass, salt, 32),
        role,
      );
      credentials.push(name + ' ' + pass);
    }
    writeFileSync(join(root, 'accounts.txt'), credentials.join('\n'), {
      mode: 0o600,
    });
  }
  const sessions = new Map(),
    attempts = new Map();
  const token = (req) =>
    req.headers.cookie?.match(/(?:^|; *)gas_session=([a-f0-9]+)/)?.[1];
  function current(req) {
    const session = sessions.get(token(req));
    if (session && session.until > Date.now()) return user(session.name);
  }
  function same(req) {
    return req.headers.origin === 'http://' + req.headers.host;
  }
  const info = (u) => ({
    name: u.name,
    role: u.role,
    permissions: grants[u.role],
  });
  const log = (u, action, ids) =>
    db
      .prepare('INSERT INTO logs(at,actor,action,ids) VALUES(?,?,?,?)')
      .run(new Date().toISOString(), u.name, action, JSON.stringify(ids));
  const cookie = '; Path=/; HttpOnly; SameSite=Strict';
  server.middlewares.use('/control', async (req, res, next) => {
    const path = req.url.split('?')[0];
    res.setHeader('Cache-Control', 'no-store');
    const send = (data, status = 200) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(data));
    };
    const fail = (error, status = 400) => send({ error }, status);
    try {
      const post = req.method === 'POST';
      if (!post && req.method !== 'GET') return fail('方法错误', 405);
      let body = {};
      if (post) {
        if (
          !same(req) ||
          !req.headers['content-type']?.startsWith('application/json')
        )
          return fail('来源错误', 403);
        let raw = '';
        for await (const chunk of req) {
          raw += chunk;
          if (raw.length > 16000) return fail('内容过长', 413);
        }
        body = JSON.parse(raw);
      }
      if (post && path === '/login') {
        const ip = req.socket.remoteAddress;
        const last = (attempts.get(ip) || []).filter(
          (n) => Date.now() - n < 60000,
        );
        if (last.length >= 10) return fail('请稍后再试', 429);
        const u = user(String(body.name));
        if (
          !u ||
          !timingSafeEqual(
            scryptSync(String(body.password), u.salt, 32),
            u.hash,
          )
        ) {
          attempts.set(ip, [...last, Date.now()]);
          return fail('账号或密码错误', 401);
        }
        const id = randomBytes(32).toString('hex');
        sessions.delete(token(req));
        sessions.set(id, { name: u.name, until: Date.now() + 8 * 3600000 });
        res.setHeader('Set-Cookie', 'gas_session=' + id + cookie);
        return send(info(u));
      }
      if (post && path === '/logout') {
        sessions.delete(token(req));
        res.setHeader('Set-Cookie', 'gas_session=; Max-Age=0' + cookie);
        return send(true);
      }
      const u = current(req);
      if (!u) return fail('请登录', 401);
      const can = (permission) => grants[u.role].includes(permission);
      if (!post && path === '/me') return send(info(u));
      if (!post && path === '/changes')
        return send(
          db
            .prepare('SELECT id FROM repaired')
            .all()
            .map((r) => r.id),
        );
      if (!post && path === '/logs' && can('audit'))
        return send(
          db
            .prepare('SELECT * FROM logs ORDER BY id DESC')
            .all()
            .map((l) => ({ ...l, ids: JSON.parse(l.ids) })),
        );
      if (!post && path === '/users' && can('manage'))
        return send(db.prepare('SELECT name,role FROM users').all());
      if (post && path === '/role' && can('manage')) {
        if (
          !['viewer', 'operator', 'admin'].includes(body.role) ||
          body.name === u.name ||
          !user(body.name)
        )
          return fail('角色或账号无效');
        db.prepare('UPDATE users SET role=? WHERE name=?').run(
          body.role,
          body.name,
        );
        log(u, '角色调整', [body.name, body.role]);
        for (const [k, v] of sessions)
          if (v.name === body.name) sessions.delete(k);
        return send(true);
      }
      if (post && path === '/export' && can('export')) {
        log(u, '导出目录', []);
        return send(true);
      }
      if (post && path === '/repair' && can('repair')) {
        const ids = body.ids;
        if (
          !Array.isArray(ids) ||
          !ids.length ||
          ids.length > 10 ||
          !ids.every(valid)
        )
          return fail('无效的修复记录');
        db.exec('BEGIN IMMEDIATE');
        try {
          const insert = db.prepare('INSERT OR IGNORE INTO repaired VALUES(?)');
          const added = ids.filter((id) => insert.run(id).changes);
          if (added.length) log(u, '邻点插值', added);
          db.exec('COMMIT');
          return send(added.length);
        } catch (e) {
          db.exec('ROLLBACK');
          throw e;
        }
      }
      fail('权限不足', 403);
    } catch {
      fail('请求失败');
    }
  });
  const wss = new WebSocketServer({ noServer: true, maxPayload: 1024 });
  server.httpServer.on('upgrade', (req, socket, head) => {
    if (req.url !== '/telemetry') return;
    if (!same(req) || !current(req)) return socket.destroy();
    wss.handleUpgrade(req, socket, head, (ws) => {
      ws.req = req;
      ws.alive = true;
      ws.on('pong', () => (ws.alive = true));
      ws.on('error', () => ws.terminate());
      ws.send(JSON.stringify({ type: 'snapshot', rows: buffer }));
    });
  });
  // 同一进程只生成一份数据。重新连接时重发最近 120 秒，覆盖断线缺口。
  let seq = 0;
  function tick() {
    seq++;
    return {
      seq,
      time: Date.now(),
      value: +(
        5 +
        Math.sin(seq / 9) * 0.34 +
        Math.cos(seq / 3) * 0.08 +
        (seq % 37 === 0 ? 1 : 0)
      ).toFixed(3),
    };
  }
  const buffer = [];
  const timer = setInterval(() => {
    const row = tick();
    buffer.push(row);
    if (buffer.length > 120) buffer.shift();
    for (const ws of wss.clients) {
      if (!current(ws.req)) {
        ws.close(4001);
        continue;
      }
      if ((!ws.alive && seq % 10 === 0) || ws.bufferedAmount > 65536) {
        ws.terminate();
        continue;
      }
      if (seq % 10 === 0) {
        ws.alive = false;
        ws.ping();
      }
      if (ws.readyState === 1) ws.send(JSON.stringify({ type: 'sample', row }));
    }
    if (seq % 60 === 0)
      for (const [k, v] of sessions)
        if (v.until <= Date.now()) sessions.delete(k);
  }, 1000);
  server.httpServer.once('close', () => {
    clearInterval(timer);
    wss.close();
    db.close();
  });
}
// 从模拟批次规则推导合法待修复记录，拒绝伪造的点号或时间。
function valid(id) {
  if (typeof id !== 'string') return false;
  const i = Number(id.slice(3, 7)) - 1;
  if (i < 0 || i >= 765 || i % 3) return false;
  for (let k = 0; k < (i === 0 ? 10 : 1); k++) {
    const n = 1432 - ((i * 53 + k * 137) % 1420);
    const time = new Date(Date.UTC(2026, 10, 1, 0, n))
      .toISOString()
      .slice(0, 16)
      .replace('T', ' ');
    if (
      (i + k) % 4 === 0 &&
      id === 'GM-' + String(i + 1).padStart(4, '0') + '|' + time
    )
      return true;
  }
  return false;
}
