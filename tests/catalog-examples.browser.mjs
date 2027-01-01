import assert from 'node:assert/strict';
import { openCatalog } from './helpers/catalog-page.mjs';

// Render the actual copyable snippets with just the public stylesheet.
const { browser, page, close } = await openCatalog({ port: 4268, path: '/docs/#nav-tabs' });
try {
  const clean = await browser.newPage({ reducedMotion: 'reduce' });
  const labelExample = '.tg-grid:has(#demo-label-start)';
  const cases = [
    '.tg-tabs--segmented', '.tg-tabs--vertical', '.tg-tabs--collapsed-labels', '.tg-tabs--underline',
    'fieldset:has([name="notify"])', 'fieldset:has([name="plan"])',
    '.tg-row:has(> .tg-field #demo-guests)', '.tg-row:has(> #demo-ring)',
    '.pricing-card > .tg-card__body', '.tg-glass > .tg-header', '#demo-banner-maintenance',
    labelExample
  ];
  const snippets = await page.evaluate(selectors => selectors.map(selector => {
    const el = document.querySelector(selector);
    const container = el.closest('td, .example-panel');
    return container.querySelector(':scope > details.example-code code').textContent;
  }), cases);
  // Keep the catalog origin so external SVG <use> references load in both engines.
  const url = new URL('standalone.html', page.url()).href;
  await clean.route(url, route => route.fulfill({
    contentType: 'text/html; charset=utf-8',
    body: `<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="../dist/t-design-system.min.css">
      ${snippets.map(code => `<section>${code}</section>`).join('')}`
  }));
  await clean.goto(url);
  const labels = '.tg-tabs--segmented > .tg-tab';
  assert.deepEqual(await clean.locator(labels).allTextContents(), await page.locator(labels).allTextContents());
  const geometry = selectors => selectors.map(selector => {
    const el = document.querySelector(selector);
    const style = getComputedStyle(el);
    const child = el.querySelector('.tg-tab, legend');
    return { selector, gap: style.gap, padding: style.padding, border: style.borderWidth,
      align: style.alignItems, inset: child && getComputedStyle(child).paddingInline,
      legendGap: child?.matches('legend') ? getComputedStyle(child).marginBlockEnd : null };
  });
  for (const width of [390, 700, 701, 1440]) {
    for (const tab of [page, clean]) await tab.setViewportSize({ width, height: 900 });
    const standalone = await clean.evaluate(geometry, cases);
    assert.deepEqual(standalone, await page.evaluate(geometry, cases), 'Copied HTML at ' + width);
    // Both the viewport (responsive text size) and the available column width matter.
    const available = await page.locator(labelExample).evaluate(el => el.getBoundingClientRect().width);
    await clean.locator(labelExample).evaluate((el, width) => el.style.inlineSize = width + 'px', available);
    const labelMetrics = grid => Array.from(grid.querySelectorAll('label'), el => {
      const { direction, textOverflow } = getComputedStyle(el);
      return [direction, textOverflow, el.clientWidth, el.clientHeight, el.scrollWidth];
    });
    assert.deepEqual(await clean.locator(labelExample).evaluate(labelMetrics),
      await page.locator(labelExample).evaluate(labelMetrics), 'Copied single-line labels at ' + width);
    const [regular, vertical, collapsed, underline] = standalone;
    for (const tab of [regular, vertical, collapsed, underline]) {
      const gap = width <= 700 ? '4px' : tab === underline ? '20px' : '8px';
      const inset = width <= 700 || tab === collapsed ? '12px' : tab === underline ? '0px' : '16px';
      assert.equal(tab.gap, gap, tab.selector);
      assert.equal(tab.inset, inset, tab.selector);
    }
    if (width === 390) {
      const selector = cases[0];
      const available = await page.locator(selector).first().evaluate(el => el.getBoundingClientRect().width);
      const overflow = await clean.locator(selector).evaluate((el, available) => {
        el.style.inlineSize = available + 'px';
        const overflow = el.scrollWidth - el.clientWidth;
        el.style.removeProperty('inline-size');
        return overflow;
      }, available);
      assert.equal(overflow, 0, 'Mobile tabs fit the same width outside the catalog');
    }
  }
  console.log('Copied examples match the catalog on both sides of the mobile tabs breakpoint.');
} finally { await close(); }
