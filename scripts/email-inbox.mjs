#!/usr/bin/env node
// Sends an exported .eml to a real inbox through the local curl binary, so the message can be
// opened in Gmail, Outlook, Apple Mail or Thunderbird. Opt-in: no credentials live in the repo,
// and nothing is sent unless every variable below is set.
//
//   AD_SMTP_URL   smtps://smtp.example.com:465  or  smtp://127.0.0.1:1025 (Mailpit/MailHog)
//   AD_SMTP_USER  optional; AD_SMTP_PASS too, for servers that authenticate
//   AD_MAIL_FROM  the sender address the server accepts
//   AD_MAIL_TO    the test inbox (comma-separated for more than one)
//
//   node scripts/email-inbox.mjs message.eml
//
// This is a delivery harness, not a renderer: the rendering check is still opening the copy in
// the client you send with.
import { readFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const file = process.argv[2];
if (!file || !existsSync(file)) {
  console.error('usage: node scripts/email-inbox.mjs <message.eml>');
  process.exit(2);
}
const body = readFileSync(file);
if (!/^Subject:/m.test(body.toString('utf8')) || !/multipart\/alternative/i.test(body.toString('utf8'))) {
  console.error('email-inbox: the file does not look like a multipart .eml message');
  process.exit(2);
}
const env = process.env;
const url = env.AD_SMTP_URL || '';
const from = env.AD_MAIL_FROM || '';
const to = (env.AD_MAIL_TO || '').split(',').map((s) => s.trim()).filter(Boolean);
if (!url || !from || !to.length) {
  console.error('email-inbox: set AD_SMTP_URL, AD_MAIL_FROM and AD_MAIL_TO to send a copy. ' +
    'Without them, open the .eml by double-clicking it in your mail client.');
  process.exit(2);
}
const args = ['--silent', '--show-error', '--url', url, '--mail-from', from, '--upload-file', file];
for (const address of to) args.push('--mail-rcpt', address);
if (env.AD_SMTP_USER) args.push('--user', env.AD_SMTP_USER + ':' + (env.AD_SMTP_PASS || ''));
const result = spawnSync('curl', args, { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' });
if (result.error && result.error.code === 'ENOENT') {
  console.error('email-inbox: curl is not installed');
  process.exit(2);
}
if (result.status !== 0) {
  console.error('email-inbox: SMTP delivery failed: ' + (result.stderr || result.stdout || '').trim());
  process.exit(1);
}
console.log('email-inbox: sent ' + file + ' to ' + to.join(', '));
