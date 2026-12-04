/**
 * Workflow annotations for a check that fails, without changing what the script prints.
 *
 * A failing size check used to be a line in a log; an annotation puts the same sentence on the
 * pull request's checks page, next to the files it names. Annotations are only emitted inside
 * Actions (`GITHUB_ACTIONS`), so local output is unchanged, and they go to stderr because a
 * script's stdout may be redirected into a Markdown comment.
 *
 * GitHub reads `::error file=...,title=...::message` from either stream and unescapes `%`, CR and
 * LF in the message and those plus `:` and `,` in a property.
 */
const escapeData = (text) => String(text).replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A');
const escapeProperty = (text) => escapeData(text).replaceAll(':', '%3A').replaceAll(',', '%2C');

export function annotate(level, message, { file, title } = {}) {
  if (!process.env.GITHUB_ACTIONS) return;
  const properties = [];
  if (file) properties.push('file=' + escapeProperty(file));
  if (title) properties.push('title=' + escapeProperty(title));
  process.stderr.write('::' + level + (properties.length ? ' ' + properties.join(',') : '')
    + '::' + escapeData(message) + '\n');
}

export const annotateError = (message, options) => annotate('error', message, options);
export const annotateNotice = (message, options) => annotate('notice', message, options);

/** The repo-relative file a problem message starts with, when it names one. */
export function fileIn(message) {
  const match = String(message).match(/^(docs\/[\w.-]+|README\.md|CHANGELOG\.md|build-stamp\.json|size-[\w.-]+\.json|size-history\.jsonl)/);
  return match ? match[1] : undefined;
}
