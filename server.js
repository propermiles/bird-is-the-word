// Zero-dependency game server. Run `node server.js`, then open the printed address.
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const Engine = require('./public/engine.js');

const PORT = Number(process.env.PORT) || 3000;
const DATA = process.env.DATA_FILE || path.join(__dirname, 'games.json');
const EXPIRE_MS = 24 * 3600e3;
const MAX_GAMES = 2000;
const env = { random: Math.random, token: () => crypto.randomBytes(9).toString('base64url') };

const games = new Map();   // game id -> { game, touched, timer, streams: Map(playerId -> Set(res)) }
const tokens = new Map();  // player token -> { room, playerId }

// ---------- saving, so that a restart doesn't end the party ----------
let saveTimer = null;
function save() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    const out = [...games].map(([id, r]) => ({ id, touched: r.touched, game: r.game }));
    fs.writeFile(DATA + '.tmp', JSON.stringify(out), (e) => {
      if (e) return console.error('Could not save games:', e.message);
      fs.rename(DATA + '.tmp', DATA, (e2) => e2 && console.error('Could not save games:', e2.message));
    });
  }, 500);
}
function load() {
  let saved;
  try { saved = JSON.parse(fs.readFileSync(DATA, 'utf8')); } catch (e) {
    if (e.code !== 'ENOENT') console.error('Ignoring unreadable save file:', e.message);
    return;
  }
  for (const { id, touched, game } of saved) {
    for (const p of game.players) p.online = false;
    addRoom(id, game, touched);
  }
}

function addRoom(id, game, touched = Date.now()) {
  const room = { id, game, touched, timer: null, streams: new Map() };
  games.set(id, room);
  index(room);
  schedule(room);
  return room;
}
function index(room) {
  for (const p of room.game.players) tokens.set(p.token, { room, playerId: p.id });
}
function dropRoom(room) {
  clearTimeout(room.timer);
  games.delete(room.id);
  for (const [t, v] of tokens) if (v.room === room) tokens.delete(t);
  for (const set of room.streams.values()) for (const res of set) res.end();
}
setInterval(() => {
  for (const r of games.values()) if (Date.now() - r.touched > EXPIRE_MS) dropRoom(r);
  save();
}, 600e3).unref();

// ---------- live updates ----------
const send = (res, data) => res.write(`data: ${JSON.stringify(data)}\n\n`);
function broadcast(room) {
  const now = Date.now();
  for (const [playerId, set] of room.streams) {
    const view = Engine.viewFor(room.game, playerId, now);
    for (const res of set) {
      send(res, view || { gone: true });
      if (!view) res.end();
    }
  }
}
function schedule(room) {
  clearTimeout(room.timer);
  if (room.game.deadline === null) return;
  room.timer = setTimeout(() => {
    Engine.tick(room.game, env, Date.now());
    changed(room);
  }, Math.max(0, room.game.deadline - Date.now()) + 5);
}
function changed(room) {
  room.touched = Date.now();
  const live = new Set(room.game.players.map((p) => p.token));
  for (const [t, v] of tokens) if (v.room === room && !live.has(t)) tokens.delete(t);
  index(room);
  broadcast(room);
  schedule(room);
  save();
}
setInterval(() => {
  for (const r of games.values()) for (const s of r.streams.values()) for (const res of s) res.write(': hi\n\n');
}, 20e3).unref();

function openStream(req, res, { room, playerId }) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store',
    'X-Accel-Buffering': 'no', Connection: 'keep-alive',
  });
  if (!room.streams.has(playerId)) room.streams.set(playerId, new Set());
  const set = room.streams.get(playerId);
  set.add(res);
  Engine.setOnline(room.game, playerId, true, env, Date.now());
  changed(room);
  req.on('close', () => {
    set.delete(res);
    if (set.size || !games.has(room.id)) return;
    Engine.setOnline(room.game, playerId, false, env, Date.now());
    changed(room);
  });
}

// ---------- http ----------
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const STATIC = new Map(fs.readdirSync(path.join(__dirname, 'public')).map((f) => ['/' + f, path.join(__dirname, 'public', f)]));
function sendFile(res, file) {
  res.writeHead(200, { 'Content-Type': `${TYPES[path.extname(file)] || 'application/octet-stream'}; charset=utf-8`, 'Cache-Control': 'no-cache', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff' });
  fs.createReadStream(file).pipe(res);
}
function json(res, code, body) {
  res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let s = '';
    req.setEncoding('utf8');
    req.on('data', (c) => { s += c; if (s.length > 5000) { reject(new Engine.GameError('Too much text.')); req.destroy(); } });
    req.on('end', () => { try { resolve(JSON.parse(s)); } catch { reject(new Engine.GameError('Bad request.')); } });
    req.on('error', reject);
  });
}
function lanAddress() {
  const all = Object.entries(os.networkInterfaces()).flatMap(([name, list]) => list.map((a) => ({ name, ...a })))
    .filter((a) => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.'));
  const rank = (a) => (/^(en|eth|wl)/i.test(a.name) ? 0 : 1);
  return all.sort((a, b) => rank(a) - rank(b))[0]?.address || null;
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    const seg = url.pathname.split('/').filter(Boolean);
    if (seg[0] === 'api') {
      if (req.method === 'GET' && seg[1] === 'info') {
        const ip = lanAddress();
        return json(res, 200, { lan: ip ? `http://${ip}:${PORT}` : null });
      }
      if (req.method === 'POST' && seg[1] === 'games') {
        if (games.size >= MAX_GAMES) return json(res, 503, { error: 'Too many games right now. Try again later.' });
        const game = Engine.create((await readBody(req)) || {}, env);
        addRoom(env.token(), game);
        save();
        return json(res, 200, { token: game.players[0].token });
      }
      const seat = seg[1] === 'p' && tokens.get(seg[2]);
      if (!seat) return json(res, 404, { error: 'This link doesn’t match a game. Ask the host for a new one.' });
      if (req.method === 'GET' && seg[3] === 'events') return openStream(req, res, seat);
      if (req.method === 'GET' && !seg[3]) return json(res, 200, { ok: true });
      if (req.method === 'POST' && seg[3] === 'act') {
        const action = await readBody(req);
        Engine.act(seat.room.game, seat.playerId, action, env, Date.now());
        changed(seat.room);
        return json(res, 200, { ok: true });
      }
      return json(res, 404, { error: 'Not found.' });
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, 405, { error: 'Not allowed.' });
    if (url.pathname === '/') return sendFile(res, STATIC.get('/home.html'));
    if (url.pathname === '/new' || seg[0] === 'p') return sendFile(res, STATIC.get('/index.html'));
    const file = STATIC.get(url.pathname);
    return file ? sendFile(res, file) : json(res, 404, { error: 'Not found.' });
  } catch (e) {
    if (res.headersSent) return res.end();
    if (e instanceof Engine.GameError) return json(res, 400, { error: e.message });
    console.error(e);
    json(res, 500, { error: 'Something broke on our side.' });
  }
});

load();
server.listen(PORT, () => {
  const ip = lanAddress();
  console.log(`${Engine.NAME} is running.\n  On this computer: http://localhost:${PORT}`);
  if (ip) console.log(`  On phones on the same wifi: http://${ip}:${PORT}`);
});
