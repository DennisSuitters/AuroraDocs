#!/usr/bin/env node
/**
 * Command-line example for server/export.mjs.
 *
 *   node examples/server-export.mjs input.html out.docx --format docx --title "Report" --author "Ada"
 *   node examples/server-export.mjs input.html out.epub --format epub --lang en --chapter-level 1
 *   node examples/server-export.mjs input.html out.odt --format odt
 *   node examples/server-export.mjs input.html mail.html --format email --subject "News" --preheader "Hello"
 *
 * The format defaults to the output extension (.docx, .epub, .odt, .html/.eml).
 * The input is sanitised with the shared server policy before export. Remote pictures are not
 * fetched; a data: URL (or the --assets folder mapped by file name) is embedded.
 */
import fs from 'node:fs';
import path from 'node:path';
import { exportBuffer, toEmailHtml, DOCX_MIME, EPUB_MIME, ODT_MIME } from '../server/export.mjs';

const args = process.argv.slice(2);
if (args.length < 2 || args.includes('--help') || args.includes('-h')) {
  console.error('usage: node examples/server-export.mjs <input.html> <output> [--format docx|epub|odt|email] [--title T] [--author A] [--lang en] [--subject S] [--preheader P] [--date ISO]');
  process.exit(2);
}
function option(name) {
  const at = args.indexOf('--' + name);
  return at >= 0 && args[at + 1] ? args[at + 1] : '';
}
const input = args[0];
const output = args[1];
const ext = path.extname(output).toLowerCase();
const format = (option('format') || ({ '.docx': 'docx', '.epub': 'epub', '.odt': 'odt', '.html': 'email', '.htm': 'email', '.eml': 'email' })[ext] || '').toLowerCase();
if (!['docx', 'epub', 'odt', 'email'].includes(format)) {
  console.error('server-export: pick --format docx, epub, odt or email (or use a matching extension)');
  process.exit(2);
}
const html = fs.readFileSync(input, 'utf8');
const assetsDir = option('assets');
const assets = {};
if (assetsDir) {
  for (const name of fs.readdirSync(assetsDir)) {
    const file = path.join(assetsDir, name);
    if (fs.statSync(file).isFile()) assets[name] = fs.readFileSync(file);
  }
}
const options = {
  title: option('title') || path.basename(input, path.extname(input)),
  author: option('author'),
  lang: option('lang') || 'en',
  subject: option('subject'),
  preheader: option('preheader'),
  date: option('date') || undefined,
  chapterLevel: Number(option('chapter-level')) || undefined,
  assets
};
const result = await exportBuffer(format, html, options);
const content = format === 'email' ? (option('subject') ? result : toEmailHtml(html, options)) : result;
if (format === 'email') fs.writeFileSync(output, String(content));
else fs.writeFileSync(output, content);
const mime = format === 'docx' ? DOCX_MIME : format === 'epub' ? EPUB_MIME : format === 'odt' ? ODT_MIME : 'text/html';
console.log('wrote ' + output + ' (' + format + ', ' + fs.statSync(output).size + ' bytes, ' + mime + ')');
