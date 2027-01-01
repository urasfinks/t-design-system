import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium, webkit } from 'playwright';

const engine = process.argv.includes('--webkit') ? webkit : chromium;
const browser = await engine.launch();
try {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  const css = await readFile('dist/t-design-system.css', 'utf8');
  const path = '/Проекты/Дизайн интерфейса/Формы и компоненты/Поиск по документам/Версия 12/Отчёт.pdf';
  await page.setContent(`<!doctype html><style>${css}</style>
    <div class="tg-field">
      <label class="tg-label" for="query"><bdi dir="ltr">${path}</bdi></label>
      <input class="tg-input" id="query">
    </div>`);
  const label = page.locator('label');
  const input = page.getByRole('textbox', { name: path, exact: true });
  const mode = keep => label.evaluate((el, keep) => {
    el.className = keep ? 'tg-label tg-label--keep-' + keep : 'tg-label';
  }, keep);
  for (const theme of ['light', 'dark', 'ios-dark']) {
    await page.evaluate(theme => document.documentElement.dataset.theme = theme, theme);
    for (const width of [320, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await mode(null);
      const height = await label.evaluate(el => el.offsetHeight);
      for (const keep of ['start', 'end']) {
        await mode(keep);
        const info = await label.evaluate(el => {
          const style = getComputedStyle(el);
          el.scrollLeft = 100;
          const right = el.scrollLeft;
          el.scrollLeft = -100;
          return {
            lines: Math.round(el.offsetHeight / parseFloat(style.lineHeight)),
            overflow: el.scrollWidth > el.clientWidth,
            scroll: [right, el.scrollLeft, document.documentElement.scrollWidth - innerWidth],
            marker: style.textOverflow, height: el.offsetHeight
          };
        });
        const context = `${theme}/${width}/${keep}`;
        assert.equal(info.lines, 1, context);
        assert.equal(info.marker, 'ellipsis', context);
        assert.equal(info.overflow, width === 320, context);
        assert.deepEqual(info.scroll, [0, 0, 0], context);
        assert.ok(width === 320 ? height > info.height : height === info.height, context);
        await label.click();
        assert.ok(await input.evaluate(el => el === document.activeElement), 'Full native label focuses its field');
        await input.blur();
      }
    }
  }
  // Hide each edge without changing the shaped line or its subpixel width.
  // Only hiding the visible edge should change the painted text.
  await page.setViewportSize({ width: 320, height: 900 });
  for (const [dir, word] of [['ltr', 'Проект'], ['rtl', 'תיקייה']]) {
    await page.evaluate(dir => document.documentElement.dir = dir, dir);
    const text = label.locator('bdi');
    await text.evaluate((el, dir) => el.dir = dir, dir);
    for (const keep of ['start', 'end']) {
      await mode(keep);
      await text.evaluate((el, word) => {
        el.innerHTML = `<span>${word}</span> ${(word + ' ').repeat(20)}<span>${word}</span>`;
      }, word);
      const original = await label.screenshot();
      for (const side of ['start', 'end']) {
        const edge = side === 'start' ? text.locator('span').first() : text.locator('span').last();
        await edge.evaluate(el => el.style.visibility = 'hidden');
        const changed = !original.equals(await label.screenshot());
        assert.equal(changed, keep === side, `${dir}/${keep}: ${side} visibility`);
        await edge.evaluate(el => el.style.removeProperty('visibility'));
      }
      await text.evaluate((el, word) => el.textContent = '/123/' + word + '.', word);
      const short = await label.screenshot();
      await mode(null);
      assert.ok(short.equals(await label.screenshot()), dir + ': short labels keep punctuation and alignment');
    }
  }
  console.log('Single-line labels keep the requested edge, full accessible name and native focus without scrolling.');
} finally { await browser.close(); }
