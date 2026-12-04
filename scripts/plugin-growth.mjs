/**
 * Per-plugin growth since the committed baseline.
 *
 * `plugins.maxEachKB` is 40 KB, so a plugin could grow from 3 KB to 39 KB inside the cap and the
 * aggregate `totalMinifiedKB` would absorb it. The baseline records every plugin, so growth against
 * that is the signal the caps miss; recording a new baseline is a reviewed diff (`sizes:write`).
 */
export function pluginGrowthProblems(plugins, baselinePlugins, limitKB) {
  const limit = limitKB * 1024;
  const problems = [];
  for (const plugin of plugins) {
    const before = baselinePlugins?.[plugin.file];
    if (!before) continue;
    const grew = plugin.minified - before.minified;
    if (grew > limit) {
      problems.push('plugin ' + plugin.file + ' grew ' + (grew / 1024).toFixed(1)
        + ' KB minified since size-baseline.json (limit ' + limitKB
        + ' KB): review the change, then record it with `npm run sizes:write`');
    }
  }
  return problems;
}
