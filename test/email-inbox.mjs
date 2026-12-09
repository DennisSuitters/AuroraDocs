// The opt-in SMTP harness never sends without configuration, refuses a file that is not an .eml,
// and hands curl the right arguments when it is configured. A fake curl on PATH records the call.
import { mkdtempSync, writeFileSync, readFileSync, chmodSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = join(ROOT, 'scripts', 'email-inbox.mjs');
let ok = 0, total = 0;
const check = (name, pass, detail) => { total++; if (pass) ok++; console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : '')); };
const run = (args, env) => spawnSync(process.execPath, [SCRIPT].concat(args), { encoding: 'utf8', env: { ...process.env, ...env } });

const dir = mkdtempSync(join(tmpdir(), 'ad-inbox-'));
try {
  const eml = join(dir, 'message.eml');
  writeFileSync(eml, 'Subject: Test\r\nMIME-Version: 1.0\r\nContent-Type: multipart/alternative; boundary="x"\r\n\r\n--x--\r\n');
  const missing = run([eml], { AD_SMTP_URL: '', AD_MAIL_FROM: '', AD_MAIL_TO: '' });
  check('an unconfigured harness sends nothing and says what to set', missing.status === 2
    && /AD_SMTP_URL/.test(missing.stderr) && /double-click/.test(missing.stderr), missing.stderr.split('\n')[0]);

  const notEml = join(dir, 'message.txt');
  writeFileSync(notEml, 'not a message');
  const refused = run([notEml], { AD_SMTP_URL: 'smtp://127.0.0.1:1025', AD_MAIL_FROM: 'a@example.com', AD_MAIL_TO: 'b@example.com' });
  check('a file that is not a multipart .eml is refused', refused.status === 2 && /multipart/.test(refused.stderr), refused.stderr.trim());

  const bin = join(dir, 'bin');
  const record = join(dir, 'curl-args.txt');
  writeFileSync(join(dir, 'placeholder'), '');
  spawnSync('mkdir', ['-p', bin]);
  const fake = join(bin, 'curl');
  writeFileSync(fake, '#!/bin/sh\nprintf "%s\\n" "$@" > ' + JSON.stringify(record) + '\nexit 0\n');
  chmodSync(fake, 0o755);
  const sent = run([eml], {
    PATH: bin + ':' + process.env.PATH,
    AD_SMTP_URL: 'smtps://smtp.example.com:465',
    AD_SMTP_USER: 'user',
    AD_SMTP_PASS: 'secret',
    AD_MAIL_FROM: 'from@example.com',
    AD_MAIL_TO: 'one@example.com, two@example.com'
  });
  const args = readFileSync(record, 'utf8').trim().split('\n');
  check('the configured harness uploads the file to every recipient', sent.status === 0
    && args.includes('smtps://smtp.example.com:465') && args.includes('from@example.com')
    && args.includes('one@example.com') && args.includes('two@example.com')
    && args.includes('--upload-file') && args.includes('user:secret'), sent.stdout.trim());
} finally {
  rmSync(dir, { recursive: true, force: true });
}
console.log(ok + '/' + total + ' email-inbox checks pass');
process.exit(ok === total ? 0 : 1);
