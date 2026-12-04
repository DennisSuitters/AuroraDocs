# Translating AuroraDocs

The editor's interface strings live in `lang/`. English is built into `js/auroradocs.js`, so
the editor works without any language file; every other language is one JSON file.

## Add a language

1. Copy `lang/_template.json` to `lang/<code>.json` (for example `fr.json`). Use the code you
   will pass to the `lang` option.
2. Translate the values. Keep the keys exactly as they are, and keep placeholders such as
   `{n}`, `{words}` and `{name}` — they are replaced at run time.
3. Translate any plugin keys you want. A plugin ships its own English and German tables, and
   a key in the language file wins over the plugin's table, so you do not have to edit plugin
   source to translate it. The keys are the ones a plugin passes to `editor.t()`, or the
   `strings.en` table near the top of its file.
4. Run `node test/i18n-keys.mjs` and `node test/lang-template.mjs`. The first checks key and
   placeholder parity; the second checks every key is known.

```js
AuroraDocs.create('#editor', { lang: 'fr', langPath: '/lang/' });
```

Missing keys fall back to English, so a partial file is safe to ship. `lang/_template.json`
starts as the English text: replacing keys you have not translated yet leaves them in English,
which is easier to review than blank strings.

## What not to translate

- Keys (`bold`, `insertRowAbove`, …) and `lang` codes.
- Placeholder names inside `{}`.
- HTML entity text and CSS values.

## Checking a translation

```bash
node test/i18n-keys.mjs        # parity and placeholders across lang/ and plugin tables
node test/lang-template.mjs    # the template covers every key; no unknown keys
npm test                       # the editor under each language it ships
```

`test/i18n-keys.mjs` reads plugin string tables directly, so a plugin that adds an `en` key
without a `de` one fails there. Add the key to the plugin's table (or to your language file
instead) and rerun.
