# Framework integration

AuroraDocs is a client-side library, not a React/Vue/Svelte component. It needs a real element to
build in and a DOM to run, and it owns that element until `destroy()` is called. The rules below are
the whole contract; the snippets show the same three rules in each framework.

- **Create once per mount, not once per render.** `AuroraDocs.create()` is asynchronous and moves the
  container's content into the editor. Calling it on every render loses the selection and the undo
  history, and leaves the previous instance attached.
- **Create after the element exists.** In React that means an effect, not render; in Vue `onMounted`;
  in Svelte `onMount`.
- **Destroy on unmount.** `destroy()` removes listeners, timers, drafts, autosave and plugins. Without
  it a single-page app leaks an editor per navigation.
- **Do not use `setHTML()` as a change feed.** Setting the value the editor already has still rewrites
  the document. Compare first, and skip the update when it matches.

The editor is also available without a framework: `AuroraDocs.create('#editor', options)` from a
`<script>` tag is the shortest path and the one every example page uses.

## React

```jsx
import { useEffect, useRef } from 'react';

export function Editor({ value, onChange, options = {}, className }) {
  const host = useRef(null);
  const editor = useRef(null);
  const latest = useRef(value);

  useEffect(() => {
    let cancelled = false;
    AuroraDocs.create(host.current, {
      ...options,
      initialContent: latest.current,
      onChange: (ed) => {
        latest.current = ed.getHTML();
        onChange?.(latest.current, ed);
      }
    }).then((ed) => {
      if (cancelled) { ed.destroy(); return; }   // unmounted before create() finished
      editor.current = ed;
    });
    return () => {
      cancelled = true;
      editor.current?.destroy();
      editor.current = null;
    };
  }, []);   // mount only: options changes are applied separately

  // External value changes (a save, a reset, a different document).
  useEffect(() => {
    const ed = editor.current;
    if (!ed || value == null) return;
    if (value !== ed.getHTML()) ed.setHTML(value);
  }, [value]);

  return <div ref={host} className={className} />;
}
```

Apply option changes with the instance methods (`setTheme()`, `setLocked()`, `setLanguage()`) rather
than recreating the editor. Several plugins expose their own API through `getPlugin(name)`.

For display-only pages use `AuroraDocs.render()` instead of mounting an editor:

```jsx
export function Document({ html }) {
  const host = useRef(null);
  useEffect(() => {
    if (!host.current) return;
    host.current.replaceChildren();                 // clear the previous document
    AuroraDocs.render(host.current, html);
  }, [html]);
  return <article ref={host} />;
}
```

## Vue 3

```vue
<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';

const props = defineProps({ value: String, options: Object });
const emit = defineEmits(['change']);
const host = ref(null);
let editor = null;

onMounted(async () => {
  editor = await AuroraDocs.create(host.value, {
    ...props.options,
    initialContent: props.value,
    onChange: (ed) => emit('change', ed.getHTML())
  });
});

watch(() => props.value, (value) => {
  if (editor && value != null && value !== editor.getHTML()) editor.setHTML(value);
});

onBeforeUnmount(() => { editor?.destroy(); editor = null; });
</script>

<template><div ref="host" /></template>
```

Keep the host out of `v-if` toggles that would remove it while the editor is alive; use
`v-show`, or destroy the editor in the same handler that removes the element.

## Svelte

```svelte
<script>
  import { onMount, onDestroy } from 'svelte';
  export let value = '';
  export let options = {};
  let host;
  let editor;
  let initial = value;

  onMount(async () => {
    editor = await AuroraDocs.create(host, {
      ...options,
      initialContent: initial,
      onChange: (ed) => { value = ed.getHTML(); }
    });
  });

  $: if (editor && value != null && value !== editor.getHTML()) editor.setHTML(value);

  onDestroy(() => { editor?.destroy(); editor = null; });
</script>

<div bind:this={host}></div>
```

The reactive statement runs on the echo of the editor's own change, which is why the equality check
matters: without it, every keystroke would rewrite the document and move the caret.

## Server-side rendering

The library touches `window` and `document` at load, so import it only where a DOM exists. The same
applies to the plugin ES module entries (`aurora-<name>.esm.js`): import them in client code, not in
server rendering.

```js
// Next.js client component
'use client';
import { useEffect } from 'react';

useEffect(() => {
  import('auroradocs').then(({ default: AuroraDocs }) => { /* create */ });
}, []);
```

Render the stored, already-sanitised HTML on the server if you need content in the first paint, then
mount the editor over it on the client. Do not send editor HTML from an untrusted source without the
sanitiser: the server copy is the security boundary (see [Saving and serving](SAVE-ENDPOINTS.md)).

## Sizing

Every plugin is optional. [Build a bundle](../builder.html) picks a set, shows its real minified size,
and copies the `<script>` tags in the right order.
