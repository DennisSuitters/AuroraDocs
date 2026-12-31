// Local static server for the demo pages. It serves this folder at `/` and maps `/AuroraToasts/`
// to the sibling AuroraToasts project, so a fresh checkout needs no filesystem symlink.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { ROOT, TOASTS_MOUNT, TOASTS_ROOT } from './toasts-project.mjs';
import { securityHeaders } from './security-headers.mjs';

const MOUNT = TOASTS_MOUNT;
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/plain; charset=utf-8',
  '.ts': 'text/plain; charset=utf-8',
  '.php': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.wasm': 'application/wasm',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.zip': 'application/zip',
  '.pdf': 'application/pdf'
};

function usage() {
  return [
    'Usage: node scripts/serve.mjs [--port 8080] [--host 127.0.0.1]',
    '',
    `Serves AuroraDocs at / and maps ${TOASTS_MOUNT}/ to the sibling AuroraToasts project.`,
    'Set AURORA_TOASTS to use another AuroraToasts folder.'
  ].join('\n');
}

function parseArgs(argv) {
  let host = '127.0.0.1';
  let port = 8080;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      console.log(usage());
      process.exit(0);
    }
    if (arg === '--port' || arg === '-p') {
      port = Number(argv[++i]);
    } else if (arg.startsWith('--port=')) {
      port = Number(arg.slice('--port='.length));
    } else if (arg === '--host') {
      host = argv[++i] || '';
    } else if (arg.startsWith('--host=')) {
      host = arg.slice('--host='.length);
    } else {
      throw new Error(`unknown option: ${arg}`);
    }
  }
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('port must be a whole number from 1 to 65535');
  }
  if (!host) throw new Error('host must not be empty');
  return { host, port };
}

function blockedPath(relative) {
  if (!relative || relative.includes('\0') || relative.includes('\\')) return true;
  return relative.split('/').some((part) => part.startsWith('.') || part === 'node_modules');
}

function insideRoot(base, file) {
  return file === base || file.startsWith(base + path.sep);
}

function resolveFile(root, relative) {
  if (blockedPath(relative)) return null;
  let base;
  try {
    base = fs.realpathSync(path.resolve(root));
  } catch {
    return null;
  }
  const candidate = path.resolve(base, relative.replace(/^\/+/, ''));
  if (!insideRoot(base, candidate)) return null;
  let file;
  let stat;
  try {
    file = fs.realpathSync(candidate);
    if (!insideRoot(base, file)) return null;
    stat = fs.statSync(file);
  } catch {
    return null;
  }
  if (stat.isDirectory()) {
    const index = path.join(file, 'index.html');
    try {
      file = fs.realpathSync(index);
      if (!insideRoot(base, file)) return null;
      stat = fs.statSync(file);
    } catch {
      return null;
    }
  }
  return stat.isFile() ? file : null;
}

function send(res, status, body, headers = {}) {
  const data = Buffer.from(body);
  res.writeHead(status, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Content-Length': data.length,
    ...securityHeaders('.txt'),
    ...headers
  });
  res.end(data);
}

function serveFile(req, res, file) {
  let stat;
  try {
    stat = fs.statSync(file);
  } catch {
    send(res, 404, 'Not found\n');
    return;
  }
  const extension = path.extname(file).toLowerCase();
  res.writeHead(200, {
    'Content-Type': TYPES[extension] || 'application/octet-stream',
    'Content-Length': stat.size,
    'Cache-Control': 'no-cache',
    ...securityHeaders(extension)
  });
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  const stream = fs.createReadStream(file);
  stream.on('error', () => {
    if (!res.headersSent) send(res, 500, 'Read error\n');
    else res.destroy();
  });
  stream.pipe(res);
}

let options;
try {
  options = parseArgs(process.argv.slice(2));
} catch (error) {
  console.error(`serve: ${error.message}\n\n${usage()}`);
  process.exit(2);
}

const toastsFound = fs.existsSync(path.join(TOASTS_ROOT, 'auroratoasts.js'));

const server = http.createServer((req, res) => {
  let url;
  try {
    url = new URL(req.url || '/', 'http://localhost');
  } catch {
    send(res, 400, 'Bad request\n');
    return;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    send(res, 405, 'Method not allowed\n', { Allow: 'GET, HEAD' });
    return;
  }
  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    send(res, 400, 'Bad request\n');
    return;
  }
  if (pathname === MOUNT) {
    res.writeHead(302, { Location: MOUNT + '/', ...securityHeaders('.txt') });
    res.end();
    return;
  }
  let root = ROOT;
  let localPath = pathname;
  if (pathname.startsWith(MOUNT + '/')) {
    root = TOASTS_ROOT;
    localPath = pathname.slice(MOUNT.length) || '/';
  }
  const file = resolveFile(root, localPath);
  if (!file) {
    send(res, 404, 'Not found\n');
    return;
  }
  serveFile(req, res, file);
});

server.on('error', (error) => {
  console.error(`serve: ${error.code === 'EADDRINUSE' ? `port ${options.port} is already in use` : error.message}`);
  process.exit(1);
});

server.listen(options.port, options.host, () => {
  console.log(`Serving ${ROOT} at http://${options.host}:${options.port}`);
  if (toastsFound) {
    console.log(`Mounted ${TOASTS_ROOT} at ${MOUNT}/`);
  } else {
    console.log(`Warning: AuroraToasts was not found at ${TOASTS_ROOT}; ${MOUNT}/ returns 404.`);
  }
});
