import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chromium, webkit } from 'playwright';
const server = spawn(process.execPath, ['scripts/serve.mjs'], { env: { ...process.env, PORT: '4197' }, stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((resolve, reject) => { server.stdout.once('data', resolve); server.once('error', reject); });
let browser;
try {
  browser = await (process.argv.includes('--webkit') ? webkit : chromium).launch();
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  await page.goto('http://127.0.0.1:4197/docs/');
  const collections = '.tg-menu, .tg-menu [role="group"], .tg-listbox, .tg-nav-menu__group, .tg-command__list, .tg-command__group, .tg-segmented';
  for (const gap of [2, 8]) {
    if (gap === 8) await page.evaluate(() => document.documentElement.style.setProperty('--option-gap', '8px'));
    const styles = await page.locator(collections).evaluateAll(nodes => nodes.map(el => ({ name: el.className || el.getAttribute('role'), gap: getComputedStyle(el).rowGap, display: getComputedStyle(el).display })));
    assert.ok(styles.length > 5);
    const distances = await page.locator('.tg-segmented').evaluateAll(groups => groups.map(group => {
      const [a, b] = Array.from(group.querySelectorAll(':scope > .tg-segmented__item'), item => item.getBoundingClientRect());
      return getComputedStyle(group).flexDirection === 'column' ? b.top - a.bottom : b.left - a.right;
    }));
    assert.ok(distances.length > 0);
    for (const distance of distances) assert.equal(distance, gap, 'visible gap between adjacent segments');
    for (const style of styles) assert.equal(style.gap, `${gap}px`, `${style.name} uses the shared spacing token`);
  }
  await page.evaluate(() => document.documentElement.style.removeProperty('--option-gap'));
  await page.locator('#demo-owner-trigger').click();
  const list = page.locator('.tg-listbox:visible').filter({ has: page.getByRole('option', { name: /Анна Кузнецова/ }) });
  const first = await list.getByRole('option').nth(0).boundingBox();
  const second = await list.getByRole('option').nth(1).boundingBox();
  assert.equal(Math.round(second.y - first.y - first.height), 2);
  // Use container widths, independent of the catalog viewport.
  await page.locator('body').evaluate(body => {
    body.innerHTML = `
      <div class="tg-toolbar tg-toolbar--grouped">
        <div class="tg-tabs tg-tabs--collapsed-labels tg-gap-0">
          <button class="tg-tab">+</button><button class="tg-tab">−</button>
        </div>
        <div class="tg-segmented tg-text-xs">
          <button class="tg-segmented__item" aria-pressed="true">Текст</button>
          <button class="tg-segmented__item" aria-pressed="false">Предпросмотр</button>
        </div>
      </div>`;
  });
  const toolbar = page.locator('.tg-toolbar--grouped');
  for (const [width, inset] of [[420, 16], [336, 16], [335, 8], [320, 8], [288, 8], [287, 4], [260, 4]]) {
    const metrics = await toolbar.evaluate((el, width) => {
      el.style.inlineSize = width + 'px';
      const [actions, modes] = el.children;
      const buttons = Array.from(el.querySelectorAll('button'), b => b.getBoundingClientRect());
      const [first, second] = Array.from(modes.children, b => b.getBoundingClientRect());
      const left = actions.getBoundingClientRect();
      const right = modes.getBoundingClientRect();
      const gap = parseFloat(getComputedStyle(el).gap);
      // When the two full groups cannot fit, the second group wraps intact.
      const fits = left.width + gap + right.width <= width;
      return {
        inset: parseFloat(getComputedStyle(modes.firstElementChild).paddingInlineStart),
        gap: second.left - first.right,
        overflow: modes.scrollWidth - modes.clientWidth,
        minSide: Math.min(...buttons.map(b => Math.min(b.width, b.height))),
        offset: right.top - (fits ? left.top : left.bottom + gap),
      };
    }, width);
    assert.ok(metrics.minSide >= 44, `${width}px toolbar: smallest target side is ${metrics.minSide}px`);
    assert.deepEqual([metrics.inset, metrics.gap, metrics.overflow, metrics.offset], [inset, 2, 0, 0]);
  }
  // Measure from the inside of the frame to the outermost buttons, including
  // groups nested in a toolbar narrower than the viewport.
  for (const theme of ['light', 'dark', 'ios-dark']) {
    await page.evaluate(value => { document.documentElement.dataset.theme = value; }, theme);
    for (const [width, space, expected] of [[420, 4, 4], [336, 4, 4], [288, 4, 4], [287, 4, 2], [260, 4, 2], [287, 6, 3], [320, 6, 6]]) {
      const insets = await toolbar.evaluate((el, [width, space]) => {
        el.style.inlineSize = width + 'px';
        if (space === 4) el.style.removeProperty('--space-1');
        else el.style.setProperty('--space-1', space + 'px');
        return Array.from(el.children, group => {
          const box = group.getBoundingClientRect();
          const first = group.firstElementChild.getBoundingClientRect();
          const last = group.lastElementChild.getBoundingClientRect();
          return [
            first.left - box.left - group.clientLeft,
            first.top - box.top - group.clientTop,
            box.left + group.clientLeft + group.clientWidth - last.right,
            box.top + group.clientTop + group.clientHeight - last.bottom,
          ];
        });
      }, [width, space]);
      for (const edges of insets) {
        for (const edge of edges) assert.ok(Math.abs(edge - expected) < 1,
          `${theme} ${width}px: expected ${expected}px on every side, got ${edges}`);
      }
    }
  }
  // Short tabs, toggles and native radio labels share the same target, even on a compact toolbar.
  await toolbar.evaluate(el => {
    el.style.removeProperty('--space-1');
    el.style.inlineSize = '260px';
    el.innerHTML = `
      <div class="tg-tabs"><button class="tg-tab">А</button><button class="tg-tab">Б</button></div>
      <div class="tg-segmented tg-text-xs">
        <button class="tg-segmented__item" aria-pressed="true">А</button>
        <button class="tg-segmented__item" aria-pressed="false">Б</button>
      </div>
      <fieldset class="tg-segmented tg-segmented--vertical">
        <label class="tg-segmented__item"><input type="radio" name="mode" checked>А</label>
        <label class="tg-segmented__item"><input type="radio" name="mode">Б</label>
      </fieldset>`;
  });
  for (const viewport of [320, 1280]) {
    await page.setViewportSize({width: viewport, height: 800});
    for (const size of [null, 56]) {
      const targets = await toolbar.evaluate((el, size) => {
        if (size === null) el.style.removeProperty('--control-h');
        else el.style.setProperty('--control-h', size + 'px');
        return Array.from(el.querySelectorAll('.tg-tab, .tg-segmented__item, input'), node => {
          const {width, height} = node.getBoundingClientRect();
          return {name: node.className || node.type, width, height};
        });
      }, size);
      assert.equal(targets.length, 8);
      for (const target of targets) {
        assert.ok(Math.min(target.width, target.height) >= (size ?? 44), JSON.stringify(target));
      }
    }
  }
  console.log('Option gaps, track insets and minimum tab and segment targets follow shared tokens.');
} finally { await browser?.close(); server.kill(); }
