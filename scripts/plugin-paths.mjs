/**
 * One place for the plugin file layout, so the build, the export map, the registry and the file
 * scanners cannot drift apart:
 *
 *   plugins/<file>               readable source (kept in the source tree)
 *   dist/plugins/<file>          the runtime mirror (readable scripts, assets, manifest, registry)
 *   dist/plugins/<file>.min.js   the minified twin of a script
 *   plugins/<file>.esm.js        the generated browser ES module entry (source tree, not mirrored)
 *
 * `file` is the manifest's `file` value, e.g. `toc/aurora-toc.js`. Paths are relative to the
 * project root and use forward slashes.
 */
export const PLUGIN_DIR = 'plugins';
export const DIST_PLUGIN_DIR = 'dist/plugins';

/** Project-relative path of a readable plugin file in the source tree. */
export function sourcePluginPath(file) {
  return PLUGIN_DIR + '/' + file;
}

/** Project-relative path of the same file in the built distribution. */
export function runtimePluginPath(file) {
  return DIST_PLUGIN_DIR + '/' + file;
}

/** Project-relative path of the minified twin under dist/plugins/. */
export function minPluginPath(file) {
  return DIST_PLUGIN_DIR + '/' + file.replace(/\.js$/, '.min.js');
}

/** Project-relative path of the generated browser ES module entry in the source folder. */
export function esmPluginPath(file) {
  return PLUGIN_DIR + '/' + file.replace(/\.js$/, '.esm.js');
}
