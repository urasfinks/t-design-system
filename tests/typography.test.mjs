import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import test from 'node:test';

const textSizes = ['xs', 'sm', 'base', 'lg', 'display'];

test('components leave font size and weight to the shared typography utilities', async () => {
  const directory = new URL('../src/components/', import.meta.url);
  for (const file of await readdir(directory)) {
    if (!file.endsWith('.scss')) continue;
    const source = await readFile(new URL(file, directory), 'utf8');
    assert.doesNotMatch(source, /\bfont-(size|weight)\s*:/, file);
    assert.doesNotMatch(source, /\bfont:\s*(?!inherit\s*;)[^\s]/, file);
  }
  const css = await readFile(new URL('../dist/t-design-system.css', import.meta.url), 'utf8');
  for (const size of textSizes) {
    assert.match(css, new RegExp(`\\.tg-text-${size} \\{\\s*font-size:`));
  }
  assert.match(css, /\.tg-fw-bold \{\s*font-weight: var\(--fw-bold\)/);
});

test('badge examples in the README and catalog leave text size to the parent', async () => {
  const pages = (await readdir('docs')).filter(name => name.endsWith('.html'));
  const violations = [];
  for (const file of ['README.md', ...pages.map(name => 'docs/' + name)]) {
    const source = await readFile(file, 'utf8');
    for (const [, , value] of source.matchAll(/\bclass\s*=\s*(["'])(.*?)\1/gs)) {
      const classes = value.split(/\s+/);
      if (classes.includes('tg-badge') && textSizes.some(size => classes.includes('tg-text-' + size))) {
        violations.push(`${file}: ${value}`);
      }
    }
  }
  assert.deepEqual(violations, []);
});
