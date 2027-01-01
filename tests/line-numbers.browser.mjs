import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium, webkit } from 'playwright';

const engine = process.argv.includes('--webkit') ? webkit : chromium;
const browser = await engine.launch();
try {
  const page = await browser.newPage({ viewport: { width: 720, height: 480 } });
  const html = await readFile('docs/index.html', 'utf8');
  const start = html.lastIndexOf('<div class="tg-field">', html.indexOf('id="demo-source"'));
  const example = html.slice(start, html.indexOf('</textarea>', start)) + '</textarea></div></div></div>';
  await page.setContent('<!doctype html><form class="tg-p-3">' + example + '</form>');
  await page.addStyleTag({ path: 'dist/t-design-system.css' });
  const module = await readFile('dist/line-numbers.js', 'base64');
  await page.evaluate(async src => {
    const { initLineNumbers } = await import('data:text/javascript;base64,' + src);
    window.numbering = initLineNumbers(document.querySelector('textarea'));
  }, module);
  const area = page.getByLabel('Markdown с номерами строк');
  const gutter = page.locator('.tg-line-numbers__gutter');
  const rows = gutter.locator('[data-line-number]');
  const frame = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  await frame();
  assert.equal(await gutter.getAttribute('aria-hidden'), 'true');
  await page.keyboard.press('Tab');
  assert.ok(await area.evaluate(el => el === document.activeElement));
  assert.equal(await rows.count(), 9);
  assert.ok(await area.evaluate(el => {
    const style = getComputedStyle(el);
    return parseFloat(style.paddingInlineStart) > parseFloat(style.paddingInlineEnd);
  }));
  assert.equal(await gutter.evaluate(el => getComputedStyle(el).paddingInlineStart), '12px');
  if (process.env.SNAPSHOT) await page.screenshot({path: process.env.SNAPSHOT});
  await area.fill('');
  assert.equal(await rows.count(), 1);
  const text = ['A', '', 'Каждая строка имеет номер. '.repeat(5), 'A'.repeat(82), '  a\tb',
    ...Array.from({ length: 99 }, (_, i) => String(i)), ''].join('\n');
  await area.fill(text);
  assert.equal(await area.inputValue(), text);
  assert.equal(await rows.count(), text.split('\n').length);
  await frame();
  // Read geometry immediately, before any scroll event handler can run.
  const positions = await area.evaluate(el => {
    const viewport = el.parentElement;
    const row = viewport.querySelector('[data-line-number="17"]');
    return [0, 481, 65, 893, 0].map(offset => {
      viewport.scrollTop = offset;
      return [viewport.scrollTop, el.scrollTop, row.getBoundingClientRect().top - el.getBoundingClientRect().top];
    });
  });
  assert.deepEqual(positions.map(([y]) => y), [0, 481, 65, 893, 0]);
  assert.ok(positions.every(([, inner, delta]) => inner === 0 && delta === positions[0][2]));
  await area.evaluate(el => el.setSelectionRange(el.value.length, el.value.length));
  await page.keyboard.press('Enter');
  await page.keyboard.type('end');
  await frame();
  assert.ok(await area.evaluate(el => {
    const viewport = el.parentElement;
    const last = viewport.querySelector('[data-line-number]:last-child').getBoundingClientRect();
    const box = viewport.getBoundingClientRect();
    // Browsers reveal the caret, which excludes the extra leading of the line box.
    const leading = (last.height - parseFloat(getComputedStyle(el).fontSize)) / 2;
    return el.scrollTop === 0 && last.top + leading >= box.top && last.bottom - leading <= box.bottom;
  }), 'The caret must stay visible after typing at the end');
  await area.fill(text);
  for (const theme of ['light', 'dark', 'ios-dark']) {
    for (const [width, size] of [[320,16], [620,20], [1440,32]]) {
      await page.setViewportSize({width, height: 560});
      await page.evaluate(({theme,size}) => {
        document.documentElement.dataset.theme = theme;
        document.documentElement.style.fontSize = size+'px';
        document.documentElement.style.setProperty('--space-3', size+'px');
        const el = document.querySelector('.tg-line-numbers');
        el.scrollTop = el.scrollHeight;
      }, {theme,size});
      await frame();
      await area.evaluate(el => el.parentElement.scrollTop = el.parentElement.scrollHeight);
      await frame();
      const geometry = await area.evaluate(el => {
        const rows = document.querySelectorAll('[data-line-number]');
        const style = getComputedStyle(el);
        const number = getComputedStyle(rows[0], '::before');
        const gutter = getComputedStyle(document.querySelector('.tg-line-numbers__gutter'));
        const first = rows[0].getBoundingClientRect();
        const last = rows[rows.length-1].getBoundingClientRect();
        const rect = el.getBoundingClientRect();
        return {
          first: first.top - rect.top - parseFloat(style.paddingTop),
          last: last.bottom - rect.bottom + parseFloat(style.paddingBottom),
          scroll: el.parentElement.scrollTop,
          inner: el.scrollHeight - el.clientHeight,
          width: document.documentElement.scrollWidth,
          wrap: rows[2].getBoundingClientRect().height,
          single: first.height,
          smaller: parseFloat(number.fontSize) < parseFloat(style.fontSize),
          symmetric: gutter.paddingInlineStart === gutter.paddingInlineEnd &&
            [0, 16, 99].every(i => getComputedStyle(rows[i], '::before').textAlign === 'center'),
          aligned: number.lineHeight === style.lineHeight,
          background: gutter.backgroundColor,
          mono: number.fontFamily.includes('monospace') && !style.fontFamily.includes('monospace'),
          content: number.content,
        };
      });
      const info = JSON.stringify({theme,width,geometry});
      assert.ok(geometry.scroll > 0 && Math.abs(geometry.inner) <= 1, info);
      assert.ok(Math.abs(geometry.first) <= 1 && Math.abs(geometry.last) <= 1, info);
      assert.ok(geometry.width <= width && geometry.wrap > geometry.single, info);
      assert.ok(geometry.symmetric && geometry.mono && geometry.smaller && geometry.aligned, info);
      assert.equal(geometry.background, 'rgba(0, 0, 0, 0)', info);
      assert.ok(geometry.content.includes('1'), info);
    }
  }
  await area.evaluate(el => { el.value = 'a\r\nb\r\n'; window.numbering.refresh(); });
  assert.equal(await rows.count(), 3);
  await area.evaluate(el => el.form.reset());
  assert.equal(await rows.count(), 9);
  await area.evaluate(el => { el.disabled = true; window.numbering.destroy(); });
  assert.equal(await gutter.count(), 0);
  assert.ok(await area.isDisabled());
  console.log('Line numbers:', engine.name(), 'passed');
} finally { await browser.close(); }
