# Guía rápida en español

AuroraDocs incluye una traducción completa de la interfaz al español (`lang/es.json`). Esta página
resume cómo crear un editor en español y qué opciones conviene conocer.

## Crear un editor en español

Carga los archivos del editor y pasa `lang: 'es'`. La carpeta `langPath` debe poder servir
`es.json`.

```html
<link rel="stylesheet" href="dist/auroradocs.min.css">
<div id="editor"><p>Escribe aquí.</p></div>
<script src="dist/auroradocs.min.js"></script>
<script>
  AuroraDocs.create('#editor', {
    lang: 'es',
    langPath: 'lang/'
  });
</script>
```

La interfaz sigue siendo de izquierda a derecha, porque el español se escribe así. La dirección se
puede forzar con la opción `direction` (`'ltr'`, `'rtl'` o `'auto'`).

## Textos y complementos

- Los textos de la interfaz están en `lang/es.json`. Se pueden sobrescribir con la opción `strings`
  o ampliar con claves de complementos; consulta [cómo traducir](TRANSLATING.md).
- Los complementos traen sus propios textos en inglés y alemán. Una clave de `es.json` tiene
  prioridad sobre la tabla del complemento, así que se pueden traducir sin tocar el código.
- Las opciones del editor están en la [referencia de opciones](OPTIONS.md).
- Si falta una clave o un archivo de idioma, el editor usa el texto en inglés.

## Comprobar la traducción

```bash
node test/i18n-keys.mjs
node test/lang-template.mjs
node test/lang-new.mjs
```

Las dos primeras comprueban claves y marcadores en todos los archivos de idioma. `lang-new.mjs`
inicia el editor con `lang: 'es'` y comprueba los textos y la dirección.
