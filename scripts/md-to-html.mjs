// A small Markdown renderer for the documentation pages of the built site. It handles exactly the
// syntax README.md and docs/API.md use: headings with anchors, fenced code, GFM tables, lists,
// blockquotes, rules, paragraphs, and inline code, bold, italic, links and images.
//
// It is not a general Markdown implementation, and it does not need to be: the input is the two
// files in this repository, and `test/docs-site.mjs` checks the output. A full parser would mean a
// dependency, and the editor ships none.

const escapeHtml = (s) => String(s)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

export function slugify(text) {
  return String(text)
    .toLowerCase()
    .replace(/<[^>]+>/g, '')
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .trim()
    .replace(/\s+/g, '-');
}

/** Inline spans. `link` rewrites a destination; return the destination to keep as-is. */
function inline(text, link) {
  const codes = [];
  let out = escapeHtml(text);
  // Inline code first, so its contents are not treated as emphasis or links.
  out = out.replace(/`([^`]+)`/g, (m, code) => {
    codes.push('<code>' + code + '</code>');
    return '\u0000' + (codes.length - 1) + '\u0000';
  });
  out = out.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (m, alt, href) => '<img src="' + escapeHtml(link(href)) + '" alt="' + alt + '">');
  out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, label, href) => {
    const url = link(href);
    const external = /^https?:/i.test(url);
    return '<a href="' + escapeHtml(url) + '"' + (external ? ' rel="noopener"' : '') + '>' + label + '</a>';
  });
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/(^|[\s(])\*([^*\n]+)\*/g, '$1<em>$2</em>');
  out = out.replace(/\u0000(\d+)\u0000/g, (m, i) => codes[Number(i)]);
  return out;
}

// A pipe inside a cell is written `\|` (GFM); splitting on every pipe turned `a \| b` into two
// cells, so the escaped ones are skipped and then unescaped.
function cells(row) {
  return row.replace(/^\s*\|/, '').replace(/\|\s*$/, '')
    .split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'));
}

/**
 * Renders Markdown to an HTML fragment.
 * options.link(href) rewrites a link destination and options.anchor(text, level) makes a heading id.
 */
export function renderMarkdown(markdown, options = {}) {
  const link = options.link || ((href) => href);
  const anchor = options.anchor || ((text) => slugify(text));
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const html = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (!line.trim()) { i++; continue; }

    // Fenced code.
    const fence = /^\s*```(\w*)\s*$/.exec(line);
    if (fence) {
      const lang = fence[1];
      const body = [];
      i++;
      while (i < lines.length && !/^\s*```\s*$/.test(lines[i])) body.push(lines[i++]);
      i++; // closing fence
      // tabindex makes a horizontally scrolling code block reachable by keyboard, which is what
      // the scrollable-region-focusable rule checks.
      html.push('<pre tabindex="0"><code' + (lang ? ' class="language-' + escapeHtml(lang) + '"' : '') + '>' + escapeHtml(body.join('\n')) + '</code></pre>');
      continue;
    }

    // Heading.
    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    if (heading) {
      const level = heading[1].length;
      const text = heading[2].replace(/\s+#+\s*$/, '');
      const id = anchor(text, level);
      html.push('<h' + level + (id ? ' id="' + escapeHtml(id) + '"' : '') + '>' + inline(text, link) + '</h' + level + '>');
      i++;
      continue;
    }

    // Horizontal rule.
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) { html.push('<hr>'); i++; continue; }

    // Table: a header row, a separator row, then body rows.
    if (/^\s*\|/.test(line) && i + 1 < lines.length && /^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1])) {
      const head = cells(line);
      i += 2;
      const body = [];
      while (i < lines.length && /^\s*\|/.test(lines[i])) body.push(cells(lines[i++]));
      html.push('<div class="table-wrap" tabindex="0"><table><thead><tr>' +
        head.map((c) => '<th scope="col">' + inline(c, link) + '</th>').join('') +
        '</tr></thead><tbody>' +
        body.map((r) => '<tr>' + r.map((c) => '<td>' + inline(c, link) + '</td>').join('') + '</tr>').join('') +
        '</tbody></table></div>');
      continue;
    }

    // Blockquote.
    if (/^\s*>\s?/.test(line)) {
      const body = [];
      while (i < lines.length && /^\s*>\s?/.test(lines[i])) body.push(lines[i++].replace(/^\s*>\s?/, ''));
      html.push('<blockquote>' + renderMarkdown(body.join('\n'), options) + '</blockquote>');
      continue;
    }

    // Lists. One nesting level is enough for these documents.
    const listItem = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/.exec(line);
    if (listItem) {
      const ordered = /\d/.test(listItem[2]);
      const items = [];
      let current = null;
      while (i < lines.length) {
        const m = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/.exec(lines[i]);
        if (!m) {
          // A wrapped line belongs to the item above it.
          if (current && lines[i].trim() && !/^\s*$/.test(lines[i])) { current.text += ' ' + lines[i].trim(); i++; continue; }
          break;
        }
        if (current) items.push(current);
        current = { text: m[3], nested: [] };
        i++;
        while (i < lines.length && /^\s{2,}([-*+]|\d+[.)])\s+/.test(lines[i])) {
          current.nested.push(lines[i].replace(/^\s+([-*+]|\d+[.)])\s+/, ''));
          i++;
        }
      }
      if (current) items.push(current);
      const tag = ordered ? 'ol' : 'ul';
      html.push('<' + tag + '>' + items.map((item) =>
        '<li>' + inline(item.text, link) + (item.nested.length ? '<ul>' + item.nested.map((n) => '<li>' + inline(n, link) + '</li>').join('') + '</ul>' : '') + '</li>'
      ).join('') + '</' + tag + '>');
      continue;
    }

    // Paragraph: consecutive plain lines.
    const para = [];
    while (i < lines.length && lines[i].trim() &&
      !/^\s*(#{1,6}\s|```|>|\||([-*+]|\d+[.)])\s)/.test(lines[i]) &&
      !/^\s*([-*_])(\s*\1){2,}\s*$/.test(lines[i])) {
      para.push(lines[i].trim());
      i++;
    }
    if (para.length) html.push('<p>' + inline(para.join(' '), link) + '</p>');
    else i++; // defensive: never loop forever on an unhandled line
  }

  return html.join('\n');
}

// The page shell's CSS, kept readable here and compacted into every page below. The readable form is
// the source the docs-structure check parses and compares the compacted copy against.
export const PAGE_CSS = `
  :root { color-scheme: light dark; --fg: #1b1f24; --muted: #5b646e; --bg: #fff; --line: #e3e6ea; --code: #f3f4f6; --accent: #4f46e5; }
  @media (prefers-color-scheme: dark) { :root { --fg: #e8ebef; --muted: #9aa4b0; --bg: #14171b; --line: #2a3037; --code: #1d2228; --accent: #a5b4fc; } }
  body { margin: 0; font: 16px/1.6 system-ui, sans-serif; background: var(--bg); color: var(--fg); }
  .skip { position: absolute; left: -9999px; top: 0; z-index: 10; background: var(--bg); color: var(--fg); padding: .6rem 1rem; border: 1px solid var(--line); border-radius: 0 0 8px 0; }
  .skip:focus { left: 0; }
  body > nav { position: sticky; top: 0; z-index: 1; display: flex; flex-wrap: wrap; gap: .35rem 1rem; align-items: center; padding: .6rem 1.25rem; background: var(--bg); border-bottom: 1px solid var(--line); }
  body > nav a { color: var(--fg); text-decoration: none; font-size: 14px; white-space: nowrap; }
  body > nav a[aria-current] { color: var(--accent); font-weight: 600; }
  body > nav .brand { margin-right: auto; font-weight: 700; }
  body > nav details { position: relative; }
  body > nav summary { cursor: pointer; font-size: 14px; white-space: nowrap; }
  body > nav summary[aria-current] { color: var(--accent); font-weight: 600; }
  body > nav details > div { position: absolute; top: calc(100% + .5rem); right: 0; z-index: 5; display: flex; flex-direction: column; gap: .15rem; min-width: 11rem; padding: .4rem; background: var(--bg); border: 1px solid var(--line); border-radius: 10px; box-shadow: 0 10px 28px rgba(0, 0, 0, .14); }
  body > nav details:not([open]) > div { display: none; }
  main { max-width: 900px; margin: 0 auto; padding: 1.5rem 1.25rem 5rem; overflow-wrap: anywhere; }
  h1 { font-size: 2rem; line-height: 1.2; margin: 1.5rem 0 .75rem; }
  h2 { font-size: 1.4rem; margin: 2.25rem 0 .5rem; padding-top: 1rem; border-top: 1px solid var(--line); }
  h3 { font-size: 1.1rem; margin: 1.5rem 0 .4rem; }
  a { color: var(--accent); }
  a:focus-visible, button:focus-visible, input:focus-visible, summary:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
  code { background: var(--code); padding: .1em .3em; border-radius: 4px; font-size: .9em; }
  pre { background: var(--code); padding: .75rem 1rem; border-radius: 8px; overflow-x: auto; }
  pre:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
  pre code { background: none; padding: 0; }
  blockquote { margin: 1rem 0; padding: .25rem 0 .25rem 1rem; border-left: 3px solid var(--line); color: var(--muted); }
  .table-wrap { overflow-x: auto; }
  .table-wrap:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
  table { border-collapse: collapse; font-size: 14px; margin: 1rem 0; width: 100%; }
  th, td { border: 1px solid var(--line); padding: .35rem .55rem; text-align: left; vertical-align: top; }
  /* An index row can be a bookmark target: a moved section's old anchor lands on it, so say which row. */
  tbody tr[id] { scroll-margin-top: 5rem; }
  tbody tr[id]:target > td { background: rgba(79, 70, 229, .14); }
  img { max-width: 100%; height: auto; }
  .lead { color: var(--muted); }
  .toc { border: 1px solid var(--line); border-radius: 10px; padding: .75rem 1rem; margin: 1.25rem 0 2rem; font-size: 14px; }
  .toc-title { margin: 0 0 .4rem; font-weight: 600; }
  .toc ol { margin: 0; padding-left: 1.1rem; columns: 2; column-gap: 2rem; }
  .toc li { break-inside: avoid; margin: .15rem 0; }
  .toc ol ol { columns: 1; padding-left: 1rem; }
  .toc a { text-decoration: none; }
  .toc a:hover { text-decoration: underline; }
  .prev-next { display: flex; justify-content: space-between; gap: 1rem; margin: 3rem 0 0; padding-top: 1rem; border-top: 1px solid var(--line); font-size: 14px; flex-wrap: wrap; }
  .prev-next a { text-decoration: none; border: 1px solid var(--line); border-radius: 8px; padding: .5rem .75rem; max-width: 48%; }
  .prev-next a:hover { border-color: var(--accent); }
  .prev-next span { display: block; color: var(--muted); font-size: 12px; }
  .prev-next .next { margin-left: auto; text-align: right; }
  .cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: .75rem; padding: 0; list-style: none; }
  .cards li { border: 1px solid var(--line); border-radius: 10px; padding: .75rem .9rem; }
  .cards a { font-weight: 600; }
  .cards p { margin: .25rem 0 0; color: var(--muted); font-size: 14px; }
  .tag { font-size: 12px; color: var(--muted); }
  .search-form { display: flex; gap: .5rem; margin: 1rem 0 1.5rem; }
  .search-form input { flex: 1; min-width: 0; font: inherit; padding: .5rem .7rem; border: 1px solid var(--line); border-radius: 8px; background: var(--bg); color: var(--fg); }
  .search-form button { font: inherit; padding: .5rem .9rem; border-radius: 8px; border: 1px solid var(--line); background: var(--code); color: inherit; cursor: pointer; }
  .search-results { list-style: none; padding: 0; }
  .search-results li { border-top: 1px solid var(--line); padding: .6rem 0; }
  .search-results a { font-weight: 600; }
  .search-results p { margin: .15rem 0 0; color: var(--muted); font-size: 14px; }
  .search-meta { color: var(--muted); font-size: 14px; }
  .doc-meta { margin: 2.5rem 0 0; padding-top: .75rem; border-top: 1px solid var(--line); color: var(--muted); font-size: 13px; }
  mark { background: #fde68a; color: #1f2328; }
  /* The library ships no tooltip CSS so a CMS keeps its own; these docs pages show the editor's
     data-tooltip labels themselves. */
  [data-tooltip] { position: relative; }
  [data-tooltip]:hover::after, [data-tooltip]:focus-visible::after { content: attr(data-tooltip); position: absolute; left: 50%; top: calc(100% + 6px); transform: translateX(-50%); padding: .25rem .45rem; border-radius: 5px; background: #111827; color: #fff; font-size: 12px; line-height: 1.3; white-space: nowrap; z-index: 50; pointer-events: none; }
  @media (max-width: 640px) {
    body > nav { gap: .35rem .9rem; }
    body > nav .brand { margin-right: 0; }
    /* A menu stays in the page flow here: an absolutely placed panel would be cut off at the edge. */
    body > nav details > div { position: static; margin-top: .4rem; box-shadow: none; }
    .toc ol { columns: 1; }
    .prev-next a { max-width: 100%; }
  }
  /* An open menu can be longer than a short window, so the panel scrolls instead of running off
     the bottom of the screen. */
  @media (min-width: 641px) {
    body > nav details > div { max-height: calc(100vh - 5rem); overflow-y: auto; }
  }
  @media print {
    nav, .toc, .prev-next, .skip, .search-form { display: none !important; }
    .doc-meta { color: #000; }
    body { background: #fff; color: #000; font-size: 11pt; }
    main { max-width: none; margin: 0; padding: 0; }
    a { color: #000; text-decoration: underline; }
    h1, h2, h3 { break-after: avoid; }
    pre, table, figure, blockquote { break-inside: avoid; }
    .table-wrap, pre { overflow: visible; }
  }
`;

/**
 * Compacts CSS for the page shell: comments go, whitespace collapses, and the spaces next to a rule
 * character go. A quoted value is copied as it is, so `content: "A, B"` keeps its spaces and
 * punctuation, and `calc()` keeps the spaces around its operator.
 */
export function compactCss(source) {
  let out = '';
  let space = false;
  let tight = false;
  for (let i = 0; i < source.length;) {
    const ch = source[i];
    if (ch === '/' && source[i + 1] === '*') {
      const end = source.indexOf('*/', i + 2);
      i = end === -1 ? source.length : end + 2;
      continue;
    }
    if (ch === '"' || ch === "'") {
      if (space && out && !tight) out += ' ';
      space = false;
      tight = false;
      let j = i + 1;
      while (j < source.length && source[j] !== ch) j += source[j] === '\\' ? 2 : 1;
      j = Math.min(j + 1, source.length);
      out += source.slice(i, j);
      i = j;
      continue;
    }
    if (/\s/.test(ch)) { space = true; i++; continue; }
    if ('{};:,'.includes(ch)) { out += ch; space = false; tight = true; i++; continue; }
    if (space && out && !tight) out += ' ';
    space = false;
    tight = false;
    out += ch;
    i++;
  }
  return out.trim();
}

/** Wraps rendered document HTML in the documentation shell. */
export function documentPage({ title, description = '', body, nav, toc = '', prevNext = '', meta = '', base = '', head = '', main = '' }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">${description ? '\n<meta name="description" content="' + escapeHtml(description) + '">' : ''}
<title>${escapeHtml(title)} · AuroraDocs</title>
<link rel="icon" href="${base}favicon.svg" type="image/svg+xml">${head ? '\n' + head : ''}
<style>
${compactCss(PAGE_CSS)}
</style>
</head>
<body>
<a class="skip" href="#main">Skip to documentation content</a>
<nav aria-label="Documentation">${nav}</nav>
<main id="main"${main}>
${toc}
${body}
${prevNext}
${meta ? '<footer class="doc-meta">' + meta + '</footer>' : ''}
</main>
</body>
</html>`;
}

export { escapeHtml };
