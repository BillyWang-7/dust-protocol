import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { networkInterfaces } from 'node:os';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';

const INDEX = new URL('../index.html', import.meta.url);
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const CODE = /^[0-9A-HJKMNP-TV-Z]{10}$/;
const MAX_SNAPSHOT = 48 * 1024;
const MAX_INPUT = 2048;
const MAX_QUEUE = 128 * 1024;
const ROOM_IDLE_MS = 15 * 60_000;
const CONNECTION_IDLE_MS = 30_000;
const MAX_ROOM_AGE_MS = 6 * 60 * 60_000;
const PLAY = '/play?online=1';
const PLAY_INVITE = /^\/play\?online=1&room=[0-9A-HJKMNP-TV-Z]{10}$/i;
const PHASES = new Set(['buy','live','planted','roundEnd','matchEnd']);
const privateV4 = (ip) => /^10\.|^192\.168\.|^172\.(?:1[6-9]|2\d|3[01])\./.test(ip);
const lanCandidates = () => [...new Set(Object.values(networkInterfaces()).flat().filter(x =>
  x && x.family === 'IPv4' && !x.internal && privateV4(x.address)).map(x => x.address))];

function publicOrigin(input) {
  if (!input) return null;
  const url = new URL(input);
  if (url.protocol !== 'https:' || url.origin !== input || url.username || url.password) {
    throw Error('DUST_PUBLIC_ORIGIN must be a single HTTPS origin, without a trailing slash or path');
  }
  return url.origin;
}
function safeJSON(value, depth = 0) {
  if (value === null || typeof value === 'boolean') return true;
  if (typeof value === 'number') return Number.isFinite(value);
  if (typeof value === 'string') return value.length <= 512;
  if (depth >= 8 || !value || typeof value !== 'object') return false;
  if (Array.isArray(value)) return value.length <= 128 && value.every(x => safeJSON(x, depth + 1));
  const entries = Object.entries(value);
  return entries.length <= 96 && entries.every(([k,v]) =>
    k.length < 48 && !['__proto__', 'constructor', 'prototype'].includes(k) && safeJSON(v, depth + 1));
}
const object = (m) => !!m && typeof m === 'object' && !Array.isArray(m);
const integer = (v, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(v) && v >= 0 && v <= max;
const bounded = (v, max) => typeof v === 'number' && Math.abs(v) <= max;
function validInput(m) {
  const spot=Object.hasOwn(m,'spot');
  return Object.keys(m).length === (spot?9:8) && (!spot||typeof m.spot==='boolean') && integer(m.seq) && bounded(m.forward,1) && bounded(m.strafe,1) &&
    bounded(m.yaw,Math.PI + .001) && bounded(m.pitch,1.5) && typeof m.fire === 'boolean' && typeof m.reload === 'boolean';
}
function validSnapshot(m) {
  return integer(m.rev) && bounded(m.time,48 * 3600) && m.time >= 0 && integer(m.round,999) &&
    (m.state === 'playing' || m.state === 'matchEnd') && PHASES.has(m.phase) &&
    bounded(m.phaseTime,600) && bounded(m.roundDuration,600) &&
    integer(m.score?.CT,999) && integer(m.score?.T,999) && typeof m.selfId === 'string' && m.selfId.length <= 32 &&
    object(m.self) && Array.isArray(m.actors) && m.actors.length <= 10 && m.actors.some(a => a?.id === m.selfId) &&
    Array.isArray(m.events) && m.events.length <= 16 && (m.bomb === null || object(m.bomb)) &&
    (m.result === null || object(m.result));
}
const normalizeCode = (v) => typeof v === 'string' && v.length < 32 ? v.toUpperCase().replace(/[- ]/g, '') : '';
const codeCandidate = () => Array.from(randomBytes(10), b => ALPHABET[b & 31]).join('');

export async function startRoomServer({port = 8787, lan = false, address, publicURL, clientFile = INDEX,
  connectionLimit = 96, connectionsPerIP = 16, roomLimit = 48} = {}) {
  const external = publicOrigin(publicURL);
  if (lan && external) throw Error('LAN binding and a public reverse proxy are separate modes');
  const candidates = lanCandidates();
  if (address && (!lan || !candidates.includes(address))) throw Error('LAN address must be an IPv4 private address assigned to this computer');
  const host = lan ? (address || candidates[0]) : '127.0.0.1';
  if (!host) throw Error('No private LAN IPv4 address found. Connect to your local network or start in loopback mode.');
  const page = await readFile(clientFile);
  const rooms = new Map();
  const ipCounts = new Map();
  const server = createServer({maxHeaderSize:8192, headersTimeout:6000, requestTimeout:7000, keepAliveTimeout:2500}, onRequest);
  server.maxConnections = connectionLimit * 2;
  const wss = new WebSocketServer({ noServer:true, maxPayload:MAX_SNAPSHOT, perMessageDeflate:false,
    maxBufferedChunks:1024, maxFragments:64, maxPendingAutoPongs:8, closeTimeout:2500 });
  let selectedPort;

  function originFor(req) {
    if (external) return req.headers.host === new URL(external).host ? external : null;
    const authorities = lan ? [host] : [host, 'localhost'];
    const name = authorities.find(h => req.headers.host === h + ':' + selectedPort ||
      (selectedPort === 80 && req.headers.host === h));
    return name ? 'http://' + name + (selectedPort === 80 ? '' : ':' + selectedPort) : null;
  }
  function onRequest(req, res) {
    const origin = originFor(req);
    const headers = {
      'Cache-Control':'no-store',
      'X-Content-Type-Options':'nosniff',
      'Referrer-Policy':'no-referrer',
      'X-Frame-Options':'DENY',
    };
    if (!origin) { res.writeHead(403, headers).end(); return; }
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, {...headers,Allow:'GET, HEAD'}).end(); return; }
    if (req.url === '/') { res.writeHead(302, {...headers,Location:PLAY}).end(); return; }
    if (req.url !== PLAY && !PLAY_INVITE.test(req.url)) { res.writeHead(404, headers).end(); return; }
    const socketOrigin = origin.replace(/^http/, 'ws');
    headers['Content-Security-Policy'] = [
      "default-src 'none'", "script-src 'unsafe-inline'", "style-src 'unsafe-inline'",
      "img-src data: blob:", "media-src data: blob:", "font-src data:",
      "connect-src " + socketOrigin, "worker-src blob:", "base-uri 'none'",
      "form-action 'none'", "frame-ancestors 'none'"
    ].join('; ');
    res.writeHead(200, {...headers,'Content-Type':'text/html; charset=utf-8','Content-Length':page.length});
    res.end(req.method === 'HEAD' ? undefined : page);
  }
  function rejectUpgrade(socket, status, reason) {
    socket.end('HTTP/1.1 ' + status + ' ' + reason + '\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
  }
  server.on('upgrade', (req, socket, head) => {
    const origin = originFor(req);
    if (req.method !== 'GET' || req.url !== '/ws') return rejectUpgrade(socket,404,'Not Found');
    if (!origin || req.headers.origin !== origin) return rejectUpgrade(socket,403,'Forbidden');
    const ip = socket.remoteAddress || '';
    if (wss.clients.size >= connectionLimit || (ipCounts.get(ip) || 0) >= connectionsPerIP) {
      return rejectUpgrade(socket,429,'Too Many Requests');
    }
    wss.handleUpgrade(req, socket, head, ws => wss.emit('connection', ws, ip));
  });

  function send(ws, message) {
    if (ws?.readyState !== WebSocket.OPEN) return;
    if (ws.bufferedAmount > MAX_QUEUE) { ws.terminate(); return; }
    ws.send(typeof message === 'string' ? message : JSON.stringify(message), err => { if (err) ws.terminate(); });
  }
  const peer = (ws, present) => send(ws, {type:'peer',present});
  const fail = (ws,code,message) => send(ws,{type:'error',code,message});
  function removeRoom(room) {
    rooms.delete(room.code);
    for (const member of [room.host, room.guest]) if (member?.ctx.room === room) {
      member.ctx.room = null;
      member.ctx.role = null;
      member.ctx.waitSince = Date.now();
    }
  }
  function detach(ws) {
    const {room,role} = ws.ctx;
    if (!room) return;
    if (role === 'host') {
      peer(room.guest,false);
      removeRoom(room);
    } else {
      room.guest = null;
      room.waitSince = Date.now();
      ws.ctx.room = null;
      ws.ctx.role = null;
      peer(room.host,false);
    }
  }
  function enter(ws,room,role) {
    ws.ctx.room = room;
    ws.ctx.role = role;
    send(ws,{type:'room',code:room.code,role});
  }
  function bad(ws,code,message) {
    fail(ws,code,message);
    if (++ws.ctx.strikes >= 3) ws.close(1008,'Invalid messages');
  }

  wss.on('connection',(ws, ip) => {
    const now = Date.now();
    ws.ctx = {room:null, role:null, alive:true, waitSince:now, strikes:0,
      tokens:160, bytes:384 * 1024, lastAt:now, ip};
    ipCounts.set(ip, (ipCounts.get(ip) || 0) + 1);
    ws.on('pong', () => { ws.ctx.alive = true; });
    ws.on('error', () => {});
    ws.on('close', () => {
      detach(ws);
      const count = (ipCounts.get(ip) || 1) - 1;
      if (count) ipCounts.set(ip, count);
      else ipCounts.delete(ip);
    });
    ws.on('message',(raw,binary) => {
      const ctx = ws.ctx, now = Date.now(), elapsed = Math.max(0,now - ctx.lastAt) / 1000;
      ctx.lastAt = now;
      ctx.tokens = Math.min(160,ctx.tokens + elapsed * 90) - 1;
      ctx.bytes = Math.min(384 * 1024,ctx.bytes + elapsed * 256 * 1024) - raw.length;
      if (ctx.tokens < 0 || ctx.bytes < 0) { ws.close(1008,'Message limit'); return; }
      if (binary) { bad(ws,'INVALID_MESSAGE','Expected text JSON'); return; }
      let msg;
      try { msg = JSON.parse(raw.toString()); }
      catch { bad(ws,'INVALID_MESSAGE','Invalid JSON'); return; }
      if (!object(msg) || !safeJSON(msg)) { bad(ws,'INVALID_MESSAGE','Invalid message shape'); return; }
      if (msg.type === 'create' || msg.type === 'join') {
        if (ctx.room) { fail(ws,'ALREADY_SEATED','Already in a room'); return; }
        if (ctx.lastLobbyAt && now - ctx.lastLobbyAt < 350) { fail(ws,'TRY_LATER','Try again shortly'); return; }
        ctx.lastLobbyAt = now;
        if (msg.type === 'create') {
          if (rooms.size >= roomLimit) { fail(ws,'ROOM_LIMIT','No free rooms'); return; }
          let code;
          do { code = codeCandidate(); } while (rooms.has(code));
          const room = {code, host:ws, guest:null, created:now, waitSince:now};
          rooms.set(code,room);
          enter(ws,room,'host');
          peer(ws,false);
        } else {
          const code = normalizeCode(msg.code);
          const room = CODE.test(code) && rooms.get(code);
          if (!room || room.host.readyState !== WebSocket.OPEN) { fail(ws,'ROOM_NOT_FOUND','Room not found'); return; }
          if (room.guest) { fail(ws,'ROOM_FULL','Room already has a guest'); return; }
          room.guest = ws;
          enter(ws,room,'guest');
          peer(ws,true);
          peer(room.host,true);
        }
        return;
      }
      const {room,role} = ctx;
      if (!room || (msg.type !== 'snapshot' && msg.type !== 'input')) {
        bad(ws,'INVALID_STATE','Message is not accepted in this state'); return;
      }
      if ((msg.type === 'snapshot') !== (role === 'host')) { bad(ws,'WRONG_ROLE','Role cannot send this message'); return; }
      if (msg.type === 'input' ? raw.length > MAX_INPUT || !validInput(msg) : !validSnapshot(msg)) {
        bad(ws,'INVALID_MESSAGE','Invalid game packet'); return;
      }
      // Entity and authority details are also validated by the game receiver.
      send(role === 'host' ? room.guest : room.host, raw.toString());
    });
  });

  const heartbeat = setInterval(() => {
    const now = Date.now();
    for (const room of rooms.values()) {
      if (now - room.created > MAX_ROOM_AGE_MS || (!room.guest && now - room.waitSince > ROOM_IDLE_MS)) {
        for (const ws of [room.host, room.guest]) ws?.close(1008,'Room expired');
        removeRoom(room);
      }
    }
    for (const ws of wss.clients) {
      if (ws.readyState !== WebSocket.OPEN) continue;
      if (!ws.ctx.alive) { ws.terminate(); continue; }
      if (!ws.ctx.room && now - ws.ctx.waitSince > CONNECTION_IDLE_MS) { ws.close(1008,'No room selected'); continue; }
      ws.ctx.alive = false;
      ws.ping();
    }
  },15_000);
  heartbeat.unref();
  try {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(port,host,() => { server.off('error',reject); selectedPort = server.address().port; resolve(); });
    });
  } catch (err) { clearInterval(heartbeat); wss.close(); throw err; }
  return {
    url:(external || 'http://' + host + (selectedPort === 80 ? '' : ':' + selectedPort)) + PLAY,
    address:server.address(),
    async close() {
      clearInterval(heartbeat);
      for (const ws of wss.clients) ws.terminate();
      await Promise.all([new Promise(resolve => wss.close(resolve)), new Promise(resolve => server.close(resolve))]);
    }
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const args = process.argv.slice(2);
    let port = 8787, lan = false, address;
    while (args.length) {
      const key = args.shift();
      if (key === '--lan' || key === '-LAN') {
        lan = true;
        if (args[0] && !args[0].startsWith('-')) address = args.shift();
      } else if (key === '--port' && /^\d+$/.test(args[0] || '')) {
        port = Number(args.shift());
        if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Port must be between 1 and 65535');
      } else {
        throw Error('Usage: node online/server.mjs [--port 8787] [--lan [private-IPv4]]');
      }
    }
    const app = await startRoomServer({port,lan,address,publicURL:process.env.DUST_PUBLIC_ORIGIN});
    console.log('DUST private rooms: ' + app.url);
    console.log('Only share the displayed address and your room code with your invited player.');
    for (const signal of ['SIGINT','SIGTERM']) process.once(signal, () => void app.close());
  } catch (error) {
    console.error('DUST private rooms: ' + error.message);
    process.exitCode = 1;
  }
}
