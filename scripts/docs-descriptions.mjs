// The description a page gives search engines and link previews, taken from its opening sentence.
// Kept apart from the build so a check reads the same rule the pages are written with: one sentence,
// cut between words at 160 characters, and no two pages that share one.
export const DESCRIPTION_MAX = 160;

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: ' ', mdash: '—',
  ndash: '–', hellip: '…', rarr: '→', times: '×' };

/**
 * The page's description: its first paragraph of prose, after the heading and the contents list. A
 * long one is cut between words, so a preview never ends with half an option name.
 */
export function descriptionOf(body) {
  // The contents list is page furniture, not an opening sentence; so is its own title paragraph.
  const afterHeading = String(body).replace(/<nav class="toc"[\s\S]*?<\/nav>/g, ' ')
    .replace(/^[\s\S]*?<\/h1>/, ' ');
  for (const para of afterHeading.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g)) {
    const text = para[1].replace(/<[^>]+>/g, ' ')
      .replace(/&#(\d+);/g, (match, code) => String.fromCharCode(Number(code)))
      .replace(/&(\w+);/g, (match, name) => ENTITIES[name] ?? match)
      .replace(/\s+/g, ' ').trim();
    if (text.length < 20) continue;
    if (text.length <= DESCRIPTION_MAX) return text;
    const cut = text.slice(0, DESCRIPTION_MAX - 1);
    const space = cut.lastIndexOf(' ');
    return (space > 60 ? cut.slice(0, space) : cut).replace(/[,;:.\s]+$/, '') + '…';
  }
  return '';
}

/** Problems with the descriptions a build would write: a short one, an over-long one, a repeat. */
export function descriptionProblems(entries) {
  const problems = [];
  const first = new Map();
  for (const { target, description } of entries) {
    const text = String(description || '');
    if (text.length < 20) {
      problems.push(target + ': the description has ' + text.length + ' characters, under 20');
    }
    if (text.length > DESCRIPTION_MAX) {
      problems.push(target + ': the description has ' + text.length + ' characters, over ' + DESCRIPTION_MAX);
    }
    const other = first.get(text);
    if (other) problems.push(target + ': the same description as ' + other);
    else first.set(text, target);
  }
  return problems;
}
