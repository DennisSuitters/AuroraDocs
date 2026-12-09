// Checks scripts/publish-worker.mjs against a local endpoint: due items only, one request
// each, a ledger that makes a rerun idempotent, failures reported without stopping, auth.
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// The suite runs each check from test/, so resolve the worker from this file, not the cwd.
const WORKER = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'scripts/publish-worker.mjs');
let ok = true;
const note = (name, pass, extra = '') => {
  if (!pass) { ok = false; process.exitCode = 1; }
  console.log((pass ? 'PASS' : 'FAIL') + '  ' + name + (extra ? '  ' + extra : ''));
};

const posts = [];
const server = createServer((req, res) => {
  let raw = '';
  req.on('data', (chunk) => { raw += chunk; });
  req.on('end', () => {
    let body = {};
    try { body = JSON.parse(raw); } catch (error) { body = {}; }
    posts.push({ url: req.url, authorization: req.headers.authorization, body });
    if (body.id === 'fail') {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: false, error: 'nope' }));
    } else {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
    }
  });
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const endpoint = 'http://127.0.0.1:' + server.address().port + '/api/publish';

const dir = await mkdtemp(path.join(tmpdir(), 'ad-publish-'));
const queuePath = path.join(dir, 'queue.json');
const statePath = path.join(dir, 'state.json');
const queue = [
  { id: 'due', title: 'Due page', publishAt: '2020-01-01T00:00:00Z', status: 'scheduled', url: '/due/' },
  { id: 'fail', title: 'Failing page', publishAt: '2020-02-01T00:00:00Z', status: 'scheduled', url: '/fail/' },
  { id: 'future', title: 'Future page', publishAt: '2035-01-01T00:00:00Z', status: 'scheduled', url: '/future/' },
  { id: 'published', title: 'Old page', publishAt: '2020-01-01T00:00:00Z', status: 'published', url: '/old/' },
  { id: 'Bad Id', title: 'Bad id', publishAt: '2020-01-01T00:00:00Z', status: 'scheduled' }
];
await writeFile(queuePath, JSON.stringify(queue));

function run(extra) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [WORKER,
      '--queue', queuePath, '--endpoint', endpoint, '--state', statePath,
      '--now', '2026-01-01T00:00:00Z', '--token', 'secret', ...extra],
    { stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '', stderr = '';
    child.stdout.on('data', (chunk) => { stdout += chunk; });
    child.stderr.on('data', (chunk) => { stderr += chunk; });
    const timer = setTimeout(() => child.kill('SIGKILL'), 20000);
    child.on('close', (status, signal) => {
      clearTimeout(timer);
      resolve({ status, signal, stdout, stderr });
    });
  });
}

const first = await run([]);
const firstIds = posts.map((post) => post.body.id);
note('the first run publishes the due item and reports the failing one', first.status === 1
  && firstIds.indexOf('due') >= 0 && firstIds.indexOf('fail') >= 0, 'exit=' + first.status);
note('future, published and invalid entries are not sent',
  firstIds.indexOf('future') < 0 && firstIds.indexOf('published') < 0 && firstIds.indexOf('Bad Id') < 0,
  JSON.stringify(firstIds));
note('the request carries the bearer token and a publish time',
  posts.length === 2 && posts.every((post) => post.authorization === 'Bearer secret')
  && posts.every((post) => post.body.publishedAt === '2026-01-01T00:00:00.000Z'),
  JSON.stringify(posts.map((post) => post.authorization)));
const saved = JSON.parse(await readFile(statePath, 'utf8'));
note('the ledger records the successful id and not the failed one',
  !!saved.published.due && !saved.published.fail && saved.published.due === '2026-01-01T00:00:00.000Z',
  JSON.stringify(saved));

// The second run uses the object form of the queue. Only the failed item is retried.
await writeFile(queuePath, JSON.stringify({ items: queue }));
const before = posts.length;
const second = await run([]);
const secondIds = posts.slice(before).map((post) => post.body.id);
note('a rerun skips the published item and retries only the failure',
  second.status === 1 && secondIds.length === 1 && secondIds[0] === 'fail',
  JSON.stringify(secondIds));
note('the due item was posted exactly once across both runs',
  posts.filter((post) => post.body.id === 'due').length === 1);

const dry = await run(['--dry-run']);
note('a dry run makes no request and exits zero', dry.status === 0 && posts.length === before + 1
  && /would publish/.test(dry.stdout), 'exit=' + dry.status);

await new Promise((resolve) => server.close(resolve));
await rm(dir, { recursive: true, force: true });
console.log(ok ? 'PASS  publish worker' : 'FAIL  publish worker');
