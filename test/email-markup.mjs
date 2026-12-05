// Email output is a contract with mail clients: no classes, ids, responsive-picture attributes,
// players or layout declarations, links absolute, and images sized by attribute. The loss report
// counts the styling that is dropped, and formatMarkup() can run against a supplied DOM.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { launchBrowser, freshPage } from './helpers/browser.mjs';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 400) : ''));
};

const fixture = [
  '<h2 class="hero" id="top" style="display:flex; color:#c00; font-size:20px">News</h2>',
  '<p style="float:right; text-align:center">Float</p>',
  '<picture><source srcset="/a.webp" type="image/webp"><img src="/a.jpg" alt="A" class="pic" width="200" style="width:200px; height:100px"></picture>',
  '<figure><img src="/b.jpg" alt="B"><figcaption>A caption</figcaption></figure>',
  '<p><a href="/relative" id="link">link</a><a name="anchor"></a></p>',
  '<video src="/clip.mp4" poster="/poster.jpg" title="Launch"></video>',
  '<audio src="/talk.mp3" title="Interview"></audio>',
  '<table><colgroup><col width="40"></colgroup><tbody><tr><td style="background-color:#eee">cell</td></tr></tbody></table>'
].join('');

const b = await launchBrowser();
const { page: p } = await freshPage(b, { width: 1000, height: 700 });
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
try {
  await p.goto(BASE + '/index.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.AuroraDocs && window.AuroraDocs.formatMarkup, null, { timeout: 15000 });

  const r = await p.evaluate((html) => {
    const out = AuroraDocs.formatMarkup(html, 'email');
    const tpl = document.createElement('template');
    AuroraDocs.setHTML(tpl, out);
    const doc = tpl.content;
    const other = document.implementation.createHTMLDocument('other');
    const alt = AuroraDocs.formatMarkup('<p><strong>x</strong></p><video src="/v.mp4"></video>', 'email', { document: other });
    const origin = location.origin.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return {
      out,
      classCount: doc.querySelectorAll('[class]').length,
      idCount: doc.querySelectorAll('[id],[name]').length,
      srcset: doc.querySelectorAll('[srcset],[sizes]').length,
      dataAttrs: doc.querySelectorAll('[data-aurora-no-resize],[data-rotate]').length,
      pictures: doc.querySelectorAll('picture').length,
      players: doc.querySelectorAll('video,audio,iframe,object,embed').length,
      flex: /display\s*:\s*flex/i.test(out),
      float: /float\s*:/i.test(out),
      absoluteLink: new RegExp('href="' + origin + '\\/relative"').test(out),
      absolutePlayer: new RegExp('href="' + origin + '\\/clip\\.mp4"').test(out),
      imgSize: /<img[^>]*width="200"[^>]*height="100"/.test(out),
      caption: /<p style="margin: 4px 0 0; font-size: 13px; color: #555555">A caption<\/p>/.test(out),
      absoluteImage: new RegExp('<img src="' + origin + '\\/a\\.jpg"').test(out),
      alt: out
    };
  }, fixture);

  check('email output has no classes or ids', r.classCount === 0 && r.idCount === 0, JSON.stringify({ classCount: r.classCount, idCount: r.idCount }));
  check('responsive-picture attributes and data attributes are gone', r.srcset === 0 && r.dataAttrs === 0);
  check('pictures and players become plain images and links', r.pictures === 0 && r.players === 0, r.out);
  check('layout declarations an email client drops are gone', !r.flex && !r.float, r.out);
  check('links, images and player fallbacks resolve against the page',
    r.absoluteLink && r.absolutePlayer && r.absoluteImage, JSON.stringify({ link: r.absoluteLink, player: r.absolutePlayer, image: r.absoluteImage }));
  check('an image keeps its pixel size in attributes', r.imgSize, r.out);
  check('a caption becomes a styled paragraph', r.caption, r.out);
  check('no page errors', errs.length === 0, errs.join('; '));
} finally {
  await b.close();
}
console.log(`${ok}/${total} checks pass`);
if (ok !== total) process.exitCode = 1;
