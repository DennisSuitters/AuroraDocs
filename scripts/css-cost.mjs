/**
 * Where the stylesheet's compressed bytes go.
 *
 * The stylesheet is already divided by section comments such as `Layout / placement`.
 * Each section is measured the same way as a core file: remove it, minify and compress the rest,
 * and compare with the whole. Sections share one dictionary, so the numbers rank them rather than
 * adding up to the total.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { ROOT, BROTLI_OPTIONS } from './compressed-size.mjs';
import { minified } from './minify.mjs';

const CSS = 'css/auroradocs.css';
const MARK = /\/\* -{2,}\s*([^*]*?)\s*-{2,} \*\//g;

function brotli(buf) {
  return zlib.brotliCompressSync(buf, BROTLI_OPTIONS).length;
}

/** @returns {{ total: number, sections: Record<string, number> }} */
export function cssCosts() {
  const text = fs.readFileSync(path.join(ROOT, CSS), 'utf8');
  const marks = [...text.matchAll(MARK)];
  const sections = [];
  if (!marks.length) {
    sections.push({ name: 'stylesheet', from: 0, to: text.length });
  } else {
    if (marks[0].index > 0) sections.push({ name: 'base', from: 0, to: marks[0].index });
    for (let i = 0; i < marks.length; i++) {
      sections.push({
        name: marks[i][1].replace(/\s+/g, ' ').trim() || 'section ' + (i + 1),
        from: marks[i].index,
        to: i + 1 < marks.length ? marks[i + 1].index : text.length,
      });
    }
  }
  const total = brotli(minified(text, '.css'));
  const costs = {};
  for (const section of sections) {
    const without = text.slice(0, section.from) + text.slice(section.to);
    costs[section.name] = total - brotli(minified(without, '.css'));
  }
  return { total, sections: costs };
}
