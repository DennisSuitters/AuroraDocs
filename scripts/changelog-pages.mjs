/**
 * Splitting CHANGELOG.md into one page per release.
 *
 * The changelog is the longest document in the repository and only grows. Rendering all of it into
 * one page means the payload of `changelog.html` rises with every release, and a reader who wants
 * the current one downloads every older one. This module does the split; `build-docs.mjs` renders
 * the newest release on the main page, puts each older release on its own page, and links them
 * from a short index.
 *
 * A heading inside a fenced code block is not a release heading, so fences are tracked. The text
 * before the first `##` (the changelog's introduction) is returned separately.
 *
 *   splitReleases(markdown) -> { preamble, releases: [{ title, version, slug, markdown }] }
 */
import { slugify } from './md-to-html.mjs';

export function splitReleases(markdown) {
  const lines = String(markdown).split('\n');
  const starts = [];
  let fence = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const open = /^\s*(```+|~~~+)/.exec(line);
    if (open) {
      if (!fence) fence = open[1][0];
      else if (line.trim().startsWith(fence)) fence = null;
      continue;
    }
    if (fence) continue;
    const heading = /^##\s+(.+?)\s*$/.exec(line);
    if (heading) starts.push({ index: i, title: heading[1] });
  }

  const preamble = (starts.length ? lines.slice(0, starts[0].index) : lines).join('\n').trim() + '\n';
  const releases = starts.map((start, i) => {
    const end = i + 1 < starts.length ? starts[i + 1].index : lines.length;
    const version = (/^v?(\d+\.\d+\.\d+)/.exec(start.title) || [])[1] || null;
    return {
      title: start.title,
      version,
      // The file name is the version when there is one, so a link survives a retitled heading.
      slug: version || slugify(start.title),
      markdown: lines.slice(start.index, end).join('\n').trim() + '\n',
    };
  });
  return { preamble, releases };
}
