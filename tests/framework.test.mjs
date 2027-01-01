import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir, access } from 'node:fs/promises';
import * as sass from 'sass';

const css = async () => readFile(new URL('../dist/t-design-system.css', import.meta.url), 'utf8');
test('original classes remain available except explicitly removed size modifiers', async () => {
  const original = JSON.parse(await readFile(new URL('fixtures/source-tg-classes.json', import.meta.url), 'utf8'));
  const current = new Set([...(await css()).matchAll(/\.(tg-[\w-]+)/g)].map(match => match[1]));
  assert.equal(current.has('tg-btn-s0'), false, 'zero-padding button utility was intentionally removed');
  assert.deepEqual(original.filter(name => !/^tg-(?:btn|tabs)-s[0-3]$/.test(name) && !/^tg-.*--(?:xs|sm|md|lg|xl|xxl)$/.test(name) && !current.has(name)), []);
});
test('main stylesheet declares a predictable cascade without specificity escapes', async () => {
  const text = await css();
  assert.match(text, /@layer tds\.reset, tds\.tokens, tds\.themes, tds\.base, tds\.components, tds\.utilities/);
  assert.doesNotMatch(text, /!important|:host|\.cdk-|#btn-/);
});
test('layout containers and matching edge spacing use one layout token', async () => {
  const text = await css();
  assert.match(text, /--layout-gap:\s*var\(--space-3\)/);
  assert.match(text, /\.tg-row,\s*\.tg-col,\s*\.tg-grid,\s*\.tg-gap-layout\s*\{\s*gap:\s*var\(--layout-gap\)/);
  assert.match(text, /\.tg-p-layout\s*\{\s*padding:\s*var\(--layout-gap\)/);
  assert.match(text, /\.tg-mt-layout\s*\{\s*margin-block-start:\s*var\(--layout-gap\)/);
  assert.match(text, /\.tg-mb-layout\s*\{\s*margin-block-end:\s*var\(--layout-gap\)/);
});
test('card padding and field gap have one default each in the core token layer', async () => {
  const core = await readFile('dist/modules/core.css', 'utf8');
  const root = core.match(/@layer tds\.tokens\s*\{\s*:root\s*\{([^}]*)/)?.[1];
  assert.ok(root, 'core must define the shared tokens on :root');
  const text = await css();
  for (const [role, step] of [['--card-padding', 4], ['--field-gap', 2]]) {
    assert.ok(root.includes(`${role}: var(--space-${step});`), `${role} must default to --space-${step} on :root`);
    const declarations = text.match(new RegExp(`^\\s*${role}\\s*:`, 'gm'));
    assert.equal(declarations?.length, 1, `${role} must not be reset by a component`);
  }
  assert.match(text, /\.tg-card\s*\{[^}]*padding:\s*var\(--card-padding\)/);
  assert.match(text, /\.tg-field\s*\{[^}]*gap:\s*var\(--field-gap\)/);
});
test('catalog layouts do not override shared spacing with utilities', async () => {
  const violations = [];
  for (const file of (await readdir('docs')).filter(name => name.endsWith('.html'))) {
    const html = await readFile('docs/' + file, 'utf8');
    for (const match of html.matchAll(/\bclass\s*=\s*(["'])(.*?)\1/gs)) {
      const classes = match[2].split(/\s+/);
      const layout = classes.some(name => ['tg-row', 'tg-col', 'tg-grid'].includes(name));
      if ((layout && classes.some(name => ['tg-gap-3', 'tg-gap-space-3'].includes(name))) ||
          (classes.includes('tg-gap-layout') && classes.some(name => /^tg-gap-(?:space-)?\d+$/.test(name))) ||
          (classes.includes('tg-card') && classes.some(name => /^tg-p-(?:layout|\d+)$/.test(name))) ||
          (classes.includes('tg-field') && (layout || classes.some(name => name.startsWith('tg-gap-'))))) {
        violations.push(`${file}:${html.slice(0, match.index).split('\n').length} ${match[2]}`);
      }
    }
  }
  assert.deepEqual(violations, []);
});
test('height utilities distinguish minimum, viewport and parent height', async () => {
  const text = await css();
  assert.match(text, /\.tg-h-full\s*\{\s*min-block-size: 100vh;\s*min-block-size: 100dvh;/);
  assert.match(text, /\.tg-h-viewport\s*\{\s*block-size: 100vh;\s*block-size: 100dvh;/);
  assert.match(text, /\.tg-h-fill\s*\{\s*block-size: 100%;\s*min-block-size: 0;/);
});
test('card links render without underlines', async () => {
  assert.match(await css(), /a\.tg-card\s*\{\s*text-decoration:\s*none;/);
});
test('image viewer close icon uses the overlay text role', async () => {
  assert.match(await css(), /\.tg-image-viewer \.tg-image-viewer__close\s*\{\s*--control-color: var\(--overlay-text\)/);
});
test('long image viewer captions can wrap on narrow screens', async () => {
  const stylesheet = await css();
  assert.match(stylesheet, /\.tg-image-viewer__caption\s*\{[^}]*color: var\(--overlay-text\)/);
  assert.match(stylesheet, /\.tg-image-viewer__caption\s*\{[^}]*overflow-wrap: anywhere/);
});
test('all referenced core custom properties have defaults', async () => {
  const text = await css();
  const defined = new Set([...text.matchAll(/(--[\w-]+)\s*:/g)].map(m => m[1]));
  const used = [...text.matchAll(/var\((--[\w-]+)\s*\)/g)].map(m => m[1]);
  assert.deepEqual([...new Set(used.filter(name => !defined.has(name)))], []);
});
test('distribution includes all stylesheets and module exports compile independently', async () => {
  for (const name of ['t-design-system', 'telegram']) {
    const expanded = await readFile(`dist/${name}.css`, 'utf8');
    const minified = await readFile(`dist/${name}.min.css`, 'utf8');
    assert.ok(minified.length < expanded.length);
    assert.ok(!expanded.includes('/Users/'));
  }
  const pkg = JSON.parse(await readFile('package.json', 'utf8'));
  for (const path of Object.values(pkg.exports).filter(p => !p.includes('*'))) await access(path);
  for (const path of ['tokens', 'themes', 'base', 'utilities', 'components/icons', 'components/buttons', 'components/menu', 'components/overlays', 'components/content', 'components/progress', 'components/pickers', 'components/carousel', 'components/app-nav', 'components/calendar', 'components/charts', 'components/editor', 'components/forms', 'components/surfaces', 'components/navigation', 'components/bottom-panel', 'components/patterns', 'components/feedback', 'components/avatar', 'components/upload', 'components/effects', 'components/extensions', 'components/control-hover']) {
    const result = sass.compileString(`@use "${path}";`, { loadPaths: ['src'] });
    assert.ok(result.css.length > 0, path);
  }
});

test('all component colors use canonical roles and operators', async () => {
  const { inventory } = await import('../scripts/audit-colors.mjs');
  assert.ok(inventory.length > 300);
  assert.deepEqual(inventory.filter(item => item.property === '--avatar-group-ring').map(item => item.roles[0]).sort(), ['--background-main', '--background-muted', '--background-panel'], 'all avatar ring surface roles are documented');
  const manifest = JSON.parse(await readFile('docs/color-consumers.json', 'utf8'));
  assert.deepEqual(manifest.consumers, inventory, 'documented consumers match all component sources');
  const source = await readFile('src/tokens/_index.scss', 'utf8');
  assert.match(source, /color\.panel\(var\(--bg-color\)\)/);
  assert.match(source, /color\.tone\(var\(--background-panel\), var\(--surface-lightness-step\)\)/);
  assert.match(source, /--switch-track-color: var\(--background-muted\)/);
  assert.doesNotMatch(source, /srgb-linear|surface-muted-contrast/);
});

test('component size modifiers are removed while typography remains public', async () => {
  const text = await css();
  assert.doesNotMatch(text, /\.tg-[\w-]+--(?:xs|sm|md|lg|xl|xxl)\b|\.tg-(?:btn|tabs)-s[0-3]\b/);
  for (const name of ['tg-text-xs', 'tg-text-sm', 'tg-text-base', 'tg-text-lg', 'tg-text-display', 'tg-fw-regular', 'tg-fw-medium', 'tg-fw-semibold', 'tg-fw-bold']) {
    assert.ok(text.includes('.' + name), name);
  }
});
