import assert from 'node:assert/strict';
import { chromium, webkit } from 'playwright';
import { readFile } from 'node:fs/promises';

const browser = await (process.argv.includes('--webkit') ? webkit : chromium).launch();
try {
  const page = await browser.newPage();
  await page.setContent(`<article class="tg-card"><div class="tg-list">
    <button class="tg-btn">Далее</button><button class="tg-btn tg-btn--pill">Ещё</button>
    <div class="tg-avatar"></div></div></article>`);
  await page.addStyleTag({ content: await readFile('dist/t-design-system.css', 'utf8') });
  const supported = await page.evaluate(() => CSS.supports('corner-shape', 'superellipse(1.5)'));
  for (const theme of ['light', 'dark', 'ios-dark']) {
    const measure = profile => page.evaluate(({ theme, profile }) => {
      const root = document.documentElement;
      root.dataset.theme = theme;
      root.style.setProperty('--corner-shape', profile);
      return [...document.querySelectorAll('[class]')].map(el => {
        const css = getComputedStyle(el);
        return [css.getPropertyValue('corner-shape'), css.borderRadius, el.offsetWidth, el.offsetHeight];
      });
    }, { theme, profile });
    const normal = await measure('');
    const round = await measure('round');
    assert.deepEqual(normal.map(row => row.slice(1)), round.map(row => row.slice(1)));
    assert.deepEqual(normal.map(row => row[1]), supported
      ? ['28px', '28px', '18px', '9999px', '50%']
      : ['21px', '21px', '14px', '9999px', '50%']);
    if (supported) {
      assert.deepEqual(normal.map(row => row[0]), [...Array(3).fill('superellipse(1.5)'), 'round', 'round']);
      assert.ok(round.every(row => row[0] === 'round'));
    }
  }
  const section = `<details class="tg-disclosure tg-disclosure--embedded">
    <summary class="tg-disclosure__trigger">Входящие связи</summary>
    <div class="tg-disclosure__content">Связи</div></details>`;
  await page.evaluate(section => {
    document.body.className = 'tg-p-layout';
    document.body.innerHTML = ['', 'tg-col tg-gap-0'].map(group =>
      `<section class="tg-card tg-col tg-gap-0 tg-p-0">${group ? `<div class="${group}">` : ''}
        Карточка${section}${section}${group ? '</div>' : ''}</section>`).join('');
    const content = document.querySelector('section:last-child details:last-child .tg-disclosure__content');
    content.style.position = 'relative';
    content.innerHTML = '<button class="tg-btn" style="position:absolute;top:100%">Меню</button>';
  }, section);
  for (const theme of ['light', 'dark', 'ios-dark']) for (const radius of ['', '32px']) {
    for (const open of [false, true]) {
      const cards = await page.evaluate(({ theme, radius, open }) => {
        const root = document.documentElement;
        root.dataset.theme = theme;
        root.style.removeProperty('--corner-shape');
        root.style.setProperty('--radius-lg', radius);
        return [...document.querySelectorAll('section')].map(card => {
          const [middle, last] = card.querySelectorAll('details');
          last.open = open;
          const trigger = last.querySelector('summary');
          const outer = getComputedStyle(card);
          const edge = getComputedStyle(last);
          const inner = getComputedStyle(trigger);
          return {
            expected: outer.borderBottomLeftRadius,
            ends: [edge.borderBottomLeftRadius, edge.borderBottomRightRadius],
            flat: [edge.borderTopLeftRadius, getComputedStyle(middle).borderBottomLeftRadius],
            trigger: inner.borderBottomLeftRadius,
            overflow: [outer.overflow, edge.overflow]
          };
        });
      }, { theme, radius, open });
      for (const card of cards) {
        assert.deepEqual(card.ends, [card.expected, card.expected]);
        assert.deepEqual(card.flat, ['0px', '0px']);
        assert.equal(card.trigger, open ? '0px' : (parseFloat(card.expected) - 1) + 'px');
        assert.deepEqual(card.overflow, ['visible', 'visible']);
      }
    }
  }
  await page.keyboard.press('Tab');
  const summary = page.locator('summary').last();
  await summary.focus();
  assert.ok(await summary.evaluate(el => el.matches(':focus-visible') && getComputedStyle(el).outlineStyle !== 'none'));
  await page.locator('button').click({ timeout: 3000 });
  console.log(browser.browserType().name(), supported ? 'continuous corners' : 'radius fallback');
} finally { await browser.close(); }
