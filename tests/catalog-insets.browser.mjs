import assert from 'node:assert/strict';
import { openCatalog } from './helpers/catalog-page.mjs';

const { page, length, close } = await openCatalog({ port: 4267, path: '/docs/#empty' });
try {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    for (const theme of ['light', 'dark', 'ios-dark']) {
      await page.selectOption('#theme', theme);
      const result = await page.evaluate(() => {
        const start = el => {
          const range = document.createRange();
          range.selectNodeContents(el);
          return range.getBoundingClientRect().left;
        };
        const pairs = [...document.querySelectorAll('.example-panel > .example-rule + .example-code > summary')];
        const empty = document.querySelector('#empty .example-code > summary');
        const offsets = summary => [start(summary.parentElement.previousElementSibling), start(summary)];
        return {
          count: pairs.length,
          empty: offsets(empty),
          shifted: pairs.filter(el => {
            const [rule, label] = offsets(el);
            return Math.abs(rule - label) > 0.5;
          }).length
        };
      });
      console.log(width, theme, result);
      assert.ok(result.count > 50);
      assert.equal(result.shifted, 0);
    }
  }
  // A local gap can look identical to the layout token until the token changes.
  const violations = [];
  for (const file of ['index.html', 'workspace.html', 'compositions.html', 'bottom-panel.html']) {
    if (file !== 'index.html') await page.goto(new URL(file, page.url()).href);
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      const step = await length('var(--layout-gap)');
      const result = await page.evaluate(step => {
        const root = document.documentElement;
        const layouts = [...document.querySelectorAll('.tg-row, .tg-col, .tg-grid')];
        // Other steps are intentional, e.g. compact options and widely spaced demos.
        const standard = layouts.filter(el => {
          const { rowGap, columnGap } = getComputedStyle(el);
          return rowGap === step + 'px' || columnGap === step + 'px';
        });
        const next = (step + 5) + 'px';
        root.style.setProperty('--layout-gap', next);
        const errors = [];
        for (const el of standard) {
          const { rowGap, columnGap } = getComputedStyle(el);
          if (rowGap !== next || columnGap !== next) {
            const owner = el.closest('[data-catalog-example], [id]');
            errors.push({ owner: owner?.dataset.catalogExample || owner?.id, classes: el.className, rowGap, columnGap, next });
          }
        }
        root.style.removeProperty('--layout-gap');
        return { count: standard.length, errors };
      }, step);
      assert.ok(result.count > 0, file);
      console.log(file, width, result.count, 'layouts checked,', result.errors.length, 'incorrect gaps');
      violations.push(...result.errors.map(error => ({ file, width, ...error })));
    }
  }
  assert.deepEqual(violations, []);
} finally { await close(); }
