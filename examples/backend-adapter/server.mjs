#!/usr/bin/env node
/**
 * Minimal Node server that mounts the AuroraDocs backend adapter.
 *
 *   node examples/backend-adapter/server.mjs                          # http://127.0.0.1:8112
 *   AURORA_BACKEND_DIR=/var/lib/aurora node examples/backend-adapter/server.mjs
 *   AURORA_BACKEND_CSRF=change-me ALLOWED_ORIGIN=http://127.0.0.1:8112 node examples/backend-adapter/server.mjs
 *
 * The adapter handles /save, /revisions, /forms and /uploads. This example has no login: add
 * `authenticate` and `authorize` callbacks from your own session layer before exposing it;
 * see README.md and examples/production-backend/server.mjs for a full account example.
 */
import http from 'node:http';
import { createAuroraBackend } from '../../server/aurora-backend.mjs';

const PORT = Number(process.env.PORT || 8112);
const HOST = (process.env.HOST || '127.0.0.1').trim();

function isLoopbackHost(host) {
  const value = String(host || '').toLowerCase();
  return value === 'localhost' || value === '::1' || value === '[::1]' || /^127\.\d+\.\d+\.\d+$/.test(value);
}
if (!isLoopbackHost(HOST) && process.env.AURORA_ALLOW_REMOTE !== '1') {
  console.error('AuroraDocs backend example refuses to listen on non-loopback HOST=' + HOST
    + '. Set AURORA_ALLOW_REMOTE=1 only behind your own TLS and access control.');
  process.exit(1);
}

const csrfToken = (process.env.AURORA_BACKEND_CSRF || '').trim();
const allowedOrigin = (process.env.ALLOWED_ORIGIN || '').trim();
const storageDir = (process.env.AURORA_BACKEND_DIR || '').trim();

const backend = createAuroraBackend({
  storageDir: storageDir || undefined,
  allowedOrigin: allowedOrigin || undefined,
  csrf: csrfToken ? { token: csrfToken } : null
  // authenticate: async (request) => lookupUser(request.headers.authorization),
  // authorize: async (action, user, context) => checkAccess(action, user, context)
});

const server = http.createServer(backend.httpHandler);
server.listen(PORT, HOST, () => {
  console.log('AuroraDocs backend adapter example on http://' + HOST + ':' + PORT
    + ' (storage ' + backend.storageDir + ')');
});
