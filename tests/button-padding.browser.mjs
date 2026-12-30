import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium, webkit } from 'playwright';

const css = await readFile('dist/t-design-system.css', 'utf8');
assert.doesNotMatch(css, /\.tg-btn-s0\b/);
const browser = await (process.argv.includes('--webkit') ? webkit : chromium).launch();
try {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  const variants = ['tg-btn', 'tg-btn tg-btn--ghost', 'tg-btn tg-btn-box', 'tg-icon-btn', 'tg-icon-btn tg-icon-btn--ghost'];
  await page.setContent(`<!doctype html><style>${css}</style>
    <div class="tg-row">
      ${variants.map(cls => `<button class="${cls}">+</button>`).join('')}
      <div class="tg-split-btn">
        <button class="tg-btn tg-split-btn__main tg-text-xs">1</button>
        <button class="tg-icon-btn tg-split-btn__menu">⌄</button>
      </div>
      <div class="tg-tabs"><button class="tg-tab">1</button></div>
      <div class="tg-segmented"><button class="tg-segmented__item">1</button></div>
    </div>`);
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    for (const theme of ['light', 'dark', 'ios-dark']) {
      for (const [font, override] of [[16, ''], [14, ''], [32, ''], [16, '56px']]) {
        const sizes = await page.evaluate(({ theme, font, override }) => {
          const root = document.documentElement;
          root.dataset.theme = theme;
          root.style.fontSize = font + 'px';
          root.style.setProperty('--control-h', override);
          return [...document.querySelectorAll('button')].map(el => {
            const { width, height } = el.getBoundingClientRect();
            const style = getComputedStyle(el);
            return { classes: el.className, width, height, start: parseFloat(style.paddingInlineStart), end: parseFloat(style.paddingInlineEnd) };
          });
        }, { theme, font, override });
        const minimum = override ? parseFloat(override) : Math.max(44, 2.75 * font);
        for (const size of sizes) {
          const context = JSON.stringify({ width, theme, font, override, size });
          assert.ok(size.width >= minimum && size.height >= minimum, context);
          assert.ok(size.start > 0 && size.end > 0, context);
        }
      }
    }
  }
  const wrapped = await page.locator('.tg-split-btn').evaluate(group => {
    document.documentElement.style.removeProperty('--control-h');
    group.style.inlineSize = '220px';
    const [main, menu] = group.children;
    main.textContent = 'Сохранить отредактированную версию счёта';
    return {
      overflow: group.scrollWidth - group.clientWidth,
      clipped: main.scrollWidth - main.clientWidth,
      main: main.getBoundingClientRect().height,
      menu: menu.getBoundingClientRect().height
    };
  });
  assert.equal(wrapped.overflow, 0);
  assert.equal(wrapped.clipped, 0);
  assert.ok(wrapped.main > 48, 'The long label wraps');
  assert.equal(wrapped.menu, wrapped.main, 'The two parts share the full height');
  console.log('Button padding and hit targets passed at 3 widths, 3 themes, 3 root sizes and a custom control height.');
} finally { await browser.close(); }
