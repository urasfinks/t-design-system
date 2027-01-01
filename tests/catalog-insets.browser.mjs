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
    for (const width of [1440, 390, 375]) {
      await page.setViewportSize({ width, height: 900 });
      const step = await length('var(--layout-gap)');
      const result = await page.evaluate(step => {
        const root = document.documentElement;
        const layouts = [...document.querySelectorAll('.tg-row, .tg-col, .tg-grid, .tg-gap-layout')];
        const edges = document.querySelectorAll('.tg-p-layout, .tg-mt-layout, .tg-mb-layout');
        const errors = [];
        for (const control of document.querySelectorAll('.tg-label + :is(.tg-input, .tg-select, .tg-textarea, .tg-search, .tg-input-group)')) {
          if (!control.parentElement.matches('.tg-field')) {
            errors.push({ classes: control.className, parent: control.parentElement.className, expected: 'tg-field' });
          }
        }
        for (const wrapper of document.querySelectorAll('.tg-card > :is(.tg-field, :has(> .tg-field))')) {
          if ([...wrapper.classList].some(name => /^tg-p-(?:layout|[1-6])$/.test(name))) {
            errors.push({ classes: wrapper.className, expected: 'only the card supplies the inset' });
          }
        }
        // Choose the expected role from the markup, never from the observed gap.
        // An explicit spacing step must follow its own token when the scale changes.
        const probe = document.createElement('div');
        document.body.append(probe);
        const check = (selector, property, expected) => {
          for (const el of document.querySelectorAll(selector)) {
            const actual = getComputedStyle(el)[property];
            if (actual !== expected) errors.push({ classes: el.className, property, actual, expected });
          }
        };
        for (const gap of [step, step + 7]) {
          if (gap !== step) {
            root.style.setProperty('--layout-gap', gap + 'px');
            root.style.setProperty('--card-padding', '23px');
            root.style.setProperty('--field-gap', '11px');
            for (let i = 1; i <= 6; i++) root.style.setProperty('--space-' + i, (i * 4 + 1) + 'px');
          }
          const steps = ['0px'];
          for (let i = 1; i <= 6; i++) {
            probe.style.gap = 'var(--space-' + i + ')';
            steps.push(getComputedStyle(probe).rowGap);
          }
          const inset = gap === step ? steps[4] : '23px';
          check('.tg-card:not(.tg-card--disclosure), .tg-card--disclosure > .tg-disclosure__trigger', 'padding', inset);
          check('.tg-card:not(.tg-card--overlay) > .tg-card__media', 'margin', `-${inset} -${inset} 0px`);
          check('.tg-card--disclosure', 'padding', '0px');
          for (const side of ['paddingLeft', 'paddingRight', 'paddingBottom']) {
            check('.tg-card--disclosure > :is(.tg-disclosure__content, .tg-card__body)', side, inset);
          }
          check('.tg-field', 'gap', gap === step ? steps[2] : '11px');
          for (const el of layouts) {
            const explicit = el.className.match(/\btg-gap-(?:space-)?([0-6])\b/);
            const expected = explicit ? steps[explicit[1]] : gap + 'px';
            const { rowGap, columnGap } = getComputedStyle(el);
            if (rowGap !== expected || columnGap !== expected) {
              const owner = el.closest('[data-catalog-example], [id]');
              errors.push({ owner: owner?.dataset.catalogExample || owner?.id, classes: el.className, rowGap, columnGap, expected });
            }
          }
          for (const el of edges) {
            const css = getComputedStyle(el);
            for (const [name, property] of [['tg-p-layout', 'padding'], ['tg-mt-layout', 'marginBlockStart'], ['tg-mb-layout', 'marginBlockEnd']]) {
              if (el.classList.contains(name) && css[property] !== gap + 'px') {
                errors.push({ classes: el.className, property, actual: css[property], expected: gap + 'px' });
              }
            }
          }
        }
        probe.remove();
        root.style.removeProperty('--layout-gap');
        root.style.removeProperty('--card-padding');
        root.style.removeProperty('--field-gap');
        for (let i = 1; i <= 6; i++) root.style.removeProperty('--space-' + i);
        return { count: layouts.length, edges: edges.length, errors };
      }, step);
      assert.ok(result.count > 0, file);
      console.log(file, width, result.count, 'layouts,', result.edges, 'edge utilities,', result.errors.length, 'errors');
      violations.push(...result.errors.map(error => ({ file, width, ...error })));
    }
  }
  assert.deepEqual(violations, []);
} finally { await close(); }
