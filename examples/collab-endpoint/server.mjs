#!/usr/bin/env node
/**
 * Reference WebSocket relay for the AuroraDocs collaboration plugin.
 *
 * This is a small, dependency-free relay (Node 22, no `ws` package). It accepts WebSocket
 * connections on a room URL, checks the Origin header and optional token, then relays valid
 * JSON messages to the other sockets in the same room. It stores nothing.
 *
 *   AURORA_DEMO_COLLAB=1 node examples/collab-endpoint/server.mjs
 *   # open examples/collab.html with pluginOptions.collab = { room: 'docs', url: 'ws://127.0.0.1:8097/' }
 *
 * Environment:
 *   HOST                     bind address (default 127.0.0.1)
 *   PORT                     listen port (default 8097)
 *   AURORA_DEMO_COLLAB=1     enable this demo (AURORA_DEMO_ENABLED=1 also works)
 *   AURORA_COLLAB_TOKEN      optional shared token; clients send it in the
 *                            `aurora-token.<base64url>` WebSocket subprotocol, never ?token=
 *   AURORA_DEMO_ALLOW_REMOTE=1  allow a non-loopback HOST (still needs room auth before exposure)
 *   ALLOWED_ORIGIN           exact page origin allowed to connect (default: http(s)://<Host>)
 *
 * The demo gate is a guard against accidents, not authentication. A real relay still needs
 * room authorisation, TLS (wss://), connection limits and a durable snapshot store.
 */
import http from 'node:http';
import crypto from 'node:crypto';
import { SECURITY_HEADERS, JSON_CSP } from '../../scripts/security-headers.mjs';

const HOST = (process.env.HOST || '127.0.0.1').trim();
const PORT = Number(process.env.PORT || 8097);
function isLoopbackHost(host) {
  const value = String(host || '').toLowerCase();
  return value === 'localhost' || value === '::1' || value === '[::1]' || /^127\.\d+\.\d+\.\d+$/.test(value);
}
if (!isLoopbackHost(HOST) && process.env.AURORA_DEMO_ALLOW_REMOTE !== '1') {
  console.error('AuroraDocs collaboration relay refuses to listen on non-loopback HOST=' + HOST
    + '. Set AURORA_DEMO_ALLOW_REMOTE=1 only behind your own access control.');
  process.exit(1);
}
const ENABLED = process.env.AURORA_DEMO_COLLAB === '1' || process.env.AURORA_DEMO_ENABLED === '1';
const TOKEN = (process.env.AURORA_COLLAB_TOKEN || '').trim();
const ALLOWED_ORIGIN = (process.env.ALLOWED_ORIGIN || '').trim();
const MAX_MESSAGE_BYTES = 256 * 1024;
const MAX_CLIENTS = 200;
const MAX_ROOM_CLIENTS = 50;
const MAX_ROOM_LENGTH = 128;
const MAX_CLIENT_ID = 128;
const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const ALLOWED_TYPES = new Set(['hello', 'presence', 'markup', 'patch', 'request', 'snapshot']);
const STATUS = {
  400: 'Bad Request', 401: 'Unauthorized', 403: 'Forbidden', 404: 'Not Found',
  426: 'Upgrade Required', 500: 'Internal Server Error', 503: 'Service Unavailable'
};

const clients = new Set();
const rooms = new Map();

function sendJson(res, status, body) {
  const text = JSON.stringify(body);
  res.writeHead(status, {
    ...SECURITY_HEADERS,
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Security-Policy': JSON_CSP,
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(text)
  });
  res.end(text);
}

function constantTimeEqual(left, right) {
  const a = Buffer.from(String(left == null ? '' : left), 'utf8');
  const b = Buffer.from(String(right == null ? '' : right), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function decodeBase64Url(value) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]+$/.test(value)) return null;
  const padded = value.replace(/-/g, '+').replace(/_/g, '/');
  try {
    return Buffer.from(padded, 'base64').toString('utf8');
  } catch (err) {
    return null;
  }
}

function rejectUpgrade(socket, status, message) {
  const body = message + '\n';
  socket.end(
    'HTTP/1.1 ' + status + ' ' + (STATUS[status] || 'Error') + '\r\n' +
    'Connection: close\r\n' +
    'Content-Type: text/plain; charset=utf-8\r\n' +
    'Referrer-Policy: strict-origin-when-cross-origin\r\n' +
    'Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()\r\n' +
    'X-Content-Type-Options: nosniff\r\n' +
    "Content-Security-Policy: default-src 'none'\r\n" +
    'Content-Length: ' + Buffer.byteLength(body) + '\r\n\r\n' + body
  );
}

function encodeFrame(opcode, payload) {
  const data = Buffer.isBuffer(payload) ? payload : Buffer.from(String(payload == null ? '' : payload), 'utf8');
  const len = data.length;
  let header;
  if (len < 126) {
    header = Buffer.from([0x80 | opcode, len]);
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeUInt32BE(0, 2);
    header.writeUInt32BE(len, 6);
  }
  return Buffer.concat([header, data]);
}

function cleanup(client) {
  if (!client || client.removed) return;
  client.removed = true;
  client.alive = false;
  clients.delete(client);
  const set = rooms.get(client.room);
  if (set) {
    set.delete(client);
    if (!set.size) rooms.delete(client.room);
  }
}

function closeClient(client, code, reason) {
  if (!client || !client.alive) return;
  client.alive = false;
  cleanup(client);
  try {
    const text = Buffer.from(String(reason || ''), 'utf8').subarray(0, 120);
    const payload = Buffer.alloc(2 + text.length);
    payload.writeUInt16BE(code || 1000, 0);
    if (text.length) text.copy(payload, 2);
    client.socket.write(encodeFrame(0x8, payload));
    client.socket.end();
    const timer = setTimeout(function () { try { client.socket.destroy(); } catch (err) {} }, 250);
    if (timer.unref) timer.unref();
  } catch (err) {
    try { client.socket.destroy(); } catch (e) {}
  }
}

function validRelayMessage(msg, room) {
  if (!msg || typeof msg !== 'object' || Array.isArray(msg)) return false;
  if (typeof msg.type !== 'string' || !ALLOWED_TYPES.has(msg.type)) return false;
  if (typeof msg.client !== 'string' || !msg.client || msg.client.length > MAX_CLIENT_ID) return false;
  if (msg.room !== undefined && msg.room !== room) return false;
  return true;
}

function handleText(client, payload) {
  let text;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(payload);
  } catch (err) {
    closeClient(client, 1007, 'Invalid UTF-8');
    return;
  }
  let msg;
  try {
    msg = JSON.parse(text);
  } catch (err) {
    return; // Invalid JSON is dropped, not relayed.
  }
  if (!validRelayMessage(msg, client.room)) return;
  const peers = rooms.get(client.room);
  if (!peers) return;
  const frame = encodeFrame(0x1, payload);
  peers.forEach(function (other) {
    if (other === client || !other.alive) return;
    try {
      if (other.socket.writableLength > MAX_MESSAGE_BYTES * 8) {
        closeClient(other, 1008, 'Slow consumer');
        return;
      }
      other.socket.write(frame);
    } catch (err) {
      cleanup(other);
    }
  });
}

function feed(client, chunk) {
  if (!client.alive || !chunk || !chunk.length) return;
  client.buffer = client.buffer.length ? Buffer.concat([client.buffer, chunk]) : Buffer.from(chunk);
  if (client.buffer.length > MAX_MESSAGE_BYTES + 64) {
    closeClient(client, 1009, 'Message too large');
    return;
  }
  while (client.alive && client.buffer.length >= 2) {
    const b0 = client.buffer[0];
    const b1 = client.buffer[1];
    const fin = (b0 & 0x80) !== 0;
    const rsv = b0 & 0x70;
    const opcode = b0 & 0x0f;
    const masked = (b1 & 0x80) !== 0;
    let len = b1 & 0x7f;
    let offset = 2;
    if (rsv) { closeClient(client, 1002, 'Reserved bits set'); return; }
    if (!masked) { closeClient(client, 1002, 'Client frames must be masked'); return; }
    if (len === 126) {
      if (client.buffer.length < 4) return;
      len = client.buffer.readUInt16BE(2);
      offset = 4;
    } else if (len === 127) {
      if (client.buffer.length < 10) return;
      const high = client.buffer.readUInt32BE(2);
      const low = client.buffer.readUInt32BE(6);
      if (high !== 0) { closeClient(client, 1009, 'Message too large'); return; }
      len = low;
      offset = 10;
    }
    if (opcode >= 0x8 && (!fin || len > 125)) { closeClient(client, 1002, 'Invalid control frame'); return; }
    if (len > MAX_MESSAGE_BYTES) { closeClient(client, 1009, 'Message too large'); return; }
    if (client.buffer.length < offset + 4 + len) return;
    const mask = client.buffer.subarray(offset, offset + 4);
    const raw = client.buffer.subarray(offset + 4, offset + 4 + len);
    const payload = Buffer.alloc(len);
    for (let i = 0; i < len; i++) payload[i] = raw[i] ^ mask[i % 4];
    client.buffer = client.buffer.subarray(offset + 4 + len);

    if (opcode === 0x8) {
      let code = 1000;
      if (len === 1) { closeClient(client, 1002, 'Invalid close frame'); return; }
      if (len >= 2) code = payload.readUInt16BE(0);
      closeClient(client, (code === 1005 || code === 1006) ? 1000 : code, '');
      return;
    }
    if (opcode === 0x9) {
      try { client.socket.write(encodeFrame(0xA, payload)); } catch (err) { cleanup(client); }
      continue;
    }
    if (opcode === 0xA) continue;
    if (opcode === 0x2) { closeClient(client, 1003, 'Text messages only'); return; }
    if (opcode === 0x1) {
      if (client.fragments) { closeClient(client, 1002, 'Protocol error'); return; }
      if (fin) {
        handleText(client, payload);
      } else {
        client.fragments = [payload];
        client.fragmentBytes = len;
      }
      continue;
    }
    if (opcode === 0x0) {
      if (!client.fragments) { closeClient(client, 1002, 'Protocol error'); return; }
      if (client.fragmentBytes + len > MAX_MESSAGE_BYTES) { closeClient(client, 1009, 'Message too large'); return; }
      client.fragments.push(payload);
      client.fragmentBytes += len;
      if (fin) {
        const all = Buffer.concat(client.fragments);
        client.fragments = null;
        client.fragmentBytes = 0;
        handleText(client, all);
      }
      continue;
    }
    closeClient(client, 1002, 'Protocol error');
    return;
  }
}

const server = http.createServer(function (req, res) {
  if (!ENABLED) {
    sendJson(res, 403, {
      ok: false,
      error: 'This collaboration demo is disabled. Set AURORA_DEMO_COLLAB=1 only for local use.'
    });
    return;
  }
  let pathname = '/';
  try {
    pathname = new URL(req.url || '/', 'http://localhost').pathname;
  } catch (err) {
    sendJson(res, 400, { ok: false, error: 'Bad request' });
    return;
  }
  if (req.method === 'GET' && pathname === '/health') {
    sendJson(res, 200, { ok: true, service: 'aurora-collab', clients: clients.size });
    return;
  }
  sendJson(res, 426, { ok: false, error: 'Use a WebSocket connection with ?room=<name>' });
});

server.on('upgrade', function (req, socket, head) {
  socket.on('error', function () {});
  if (!ENABLED) {
    rejectUpgrade(socket, 403, 'This collaboration demo is disabled. Set AURORA_DEMO_COLLAB=1 only for local use.');
    return;
  }
  const connection = String(req.headers.connection || '').toLowerCase().split(',')
    .map(function (part) { return part.trim(); });
  if (req.method !== 'GET' || String(req.headers.upgrade || '').toLowerCase() !== 'websocket'
      || connection.indexOf('upgrade') < 0 || req.headers['sec-websocket-version'] !== '13'
      || typeof req.headers['sec-websocket-key'] !== 'string'
      || !/^[A-Za-z0-9+/=]{16,}$/.test(req.headers['sec-websocket-key'])) {
    rejectUpgrade(socket, 400, 'Bad WebSocket handshake');
    return;
  }
  let url;
  try {
    url = new URL(req.url || '/', 'http://localhost');
  } catch (err) {
    rejectUpgrade(socket, 400, 'Bad request URL');
    return;
  }
  const room = (url.searchParams.get('room') || '').trim();
  if (!room || room.length > MAX_ROOM_LENGTH || /[\u0000-\u001F\u007F]/.test(room)) {
    rejectUpgrade(socket, 400, 'A room query parameter is required (1 to ' + MAX_ROOM_LENGTH + ' characters)');
    return;
  }
  const origin = typeof req.headers.origin === 'string' ? req.headers.origin : '';
  const host = req.headers.host || ('127.0.0.1:' + PORT);
  const allowedOrigin = ALLOWED_ORIGIN || ('http://' + host);
  const originOk = !!origin && (origin === allowedOrigin
    || (!ALLOWED_ORIGIN && origin === 'https://' + host));
  if (!originOk) {
    rejectUpgrade(socket, 403, 'Origin is not allowed');
    return;
  }
  const offered = String(req.headers['sec-websocket-protocol'] || '').split(',')
    .map(function (part) { return part.trim(); }).filter(Boolean);
  // Tokens come from the subprotocol list, never from the URL query string.
  const tokenProto = offered.find(function (value) { return value.indexOf('aurora-token.') === 0; });
  if (TOKEN) {
    const sent = tokenProto ? decodeBase64Url(tokenProto.slice('aurora-token.'.length)) : null;
    if (sent === null || !constantTimeEqual(sent, TOKEN)) {
      rejectUpgrade(socket, 401, 'Invalid token');
      return;
    }
  }
  if (clients.size >= MAX_CLIENTS) {
    rejectUpgrade(socket, 503, 'Too many connections');
    return;
  }
  const roomSet = rooms.get(room) || new Set();
  if (roomSet.size >= MAX_ROOM_CLIENTS) {
    rejectUpgrade(socket, 503, 'Room is full');
    return;
  }
  const key = req.headers['sec-websocket-key'];
  const accept = crypto.createHash('sha1').update(key + WS_GUID).digest('base64');
  const chosen = offered.indexOf('aurora-collab') >= 0 ? 'aurora-collab' : (offered[0] || null);
  const lines = [
    'HTTP/1.1 101 Switching Protocols',
    'Upgrade: websocket',
    'Connection: Upgrade',
    'Sec-WebSocket-Accept: ' + accept
  ];
  if (chosen) lines.push('Sec-WebSocket-Protocol: ' + chosen);
  socket.write(lines.join('\r\n') + '\r\n\r\n');
  socket.setNoDelay(true);

  const client = {
    socket: socket, room: room, buffer: Buffer.alloc(0), fragments: null,
    fragmentBytes: 0, alive: true, removed: false
  };
  clients.add(client);
  roomSet.add(client);
  rooms.set(room, roomSet);
  socket.on('data', function (chunk) { feed(client, chunk); });
  socket.on('close', function () { cleanup(client); });
  socket.on('end', function () { cleanup(client); });
  socket.on('error', function () { cleanup(client); try { socket.destroy(); } catch (err) {} });
  if (head && head.length) feed(client, head);
});

server.on('error', function (err) {
  console.error('collab relay: ' + err.message);
  process.exit(1);
});

server.listen(PORT, HOST, function () {
  const shown = HOST.indexOf(':') >= 0 ? '[' + HOST + ']' : HOST;
  console.log('AuroraDocs collaboration relay on ws://' + shown + ':' + PORT
    + ' (room required; token ' + (TOKEN ? 'required via aurora-token subprotocol' : 'not set') + ')');
  if (!isLoopbackHost(HOST)) {
    console.warn('Warning: collaboration relay is listening on non-loopback ' + HOST
      + '; keep AURORA_DEMO_ALLOW_REMOTE=1 only behind access control.');
  }
});
