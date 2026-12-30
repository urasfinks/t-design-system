import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium, webkit } from 'playwright';
import { measureContrast } from './helpers/contrast.mjs';

const browser = await (process.argv.includes('--webkit') ? webkit : chromium).launch();
try {
  const page = await browser.newPage();
  const css = await readFile('dist/t-design-system.css', 'utf8');
  await page.setContent(`<style>${css}</style><div class="tg-card"><span class="tg-badge tg-badge--primary">Активен</span><span class="tg-badge tg-badge--secondary">Черновик</span><span class="tg-badge tg-badge--destructive">Ошибка</span></div><button class="tg-switch" role="switch" aria-checked="false"><span class="tg-switch__knob"></span></button><span class="tg-badge"><svg class="tg-icon"></svg>Иконка</span><button class="tg-badge"><svg class="tg-icon"></svg>Действие</button><a href="#" class="tg-badge">Ссылка</a>`);
  const badgeAction = page.locator('button.tg-badge');
  await badgeAction.evaluate(el => {
    el.innerHTML = '<span class="tg-row tg-nowrap tg-gap-1"><svg class="tg-icon"></svg>12</span><span class="tg-toolbar__separator"></span><span class="tg-row tg-nowrap tg-gap-1"><svg class="tg-icon"></svg>34</span>';
  });
  const iconSizes = () => badgeAction.locator('.tg-icon').evaluateAll(icons => icons.map(icon => {
    const rect = icon.getBoundingClientRect();
    const style = getComputedStyle(icon);
    return [rect.width, rect.height, style.minInlineSize, style.maxInlineSize,
      style.minBlockSize, style.maxBlockSize, style.animationName, style.transitionProperty, style.scale];
  }));
  for (const theme of ['light', 'dark', 'ios-dark']) {
    await page.evaluate(theme => document.documentElement.dataset.theme = theme, theme);
    await page.mouse.move(0, 0);
    const resting = await iconSizes();
    assert.deepEqual(resting, Array.from({ length: 2 }, () => [16, 16, '16px', '16px', '16px', '16px', 'none', 'none', 'none']));
    await badgeAction.hover();
    assert.deepEqual(await iconSizes(), resting, theme + ': hover keeps both icon sizes');
    for (const size of [24, 30]) {
      await page.evaluate(size => document.documentElement.style.setProperty('--choice-size', size + 'px'), size);
      const geometry = await page.evaluate(() => ({
        track: parseFloat(getComputedStyle(document.querySelector('.tg-switch'), '::before').height),
        badges: [...document.querySelectorAll('.tg-badge')].map(el => el.getBoundingClientRect().height)
      }));
      for (const height of geometry.badges) assert.equal(height, geometry.track, theme + ': badges match switch track and follow its token');
    }
    await page.evaluate(() => document.documentElement.style.removeProperty('--choice-size'));
    for (const accent of [null, '#18745b', '#7151c7']) {
      await page.evaluate(accent => {
        if (accent) document.documentElement.style.setProperty('--button-color', accent);
        else document.documentElement.style.removeProperty('--button-color');
      }, accent);
      for (const variant of ['primary', 'secondary', 'destructive']) {
        const selector = `.tg-badge--${variant}`;
        const value = await page.evaluate(measureContrast, { selector });
        assert.ok(value.ratio >= 4.5, `${theme}/${accent ?? 'default'}/${variant}: contrast ${value.ratio.toFixed(2)}`);
        assert.equal(await page.locator(selector).evaluate(el => getComputedStyle(el).borderTopWidth), '0px');
      }
    }
  }
  // Exercise the actual examples, including labels nested inside buttons and links.
  for (const file of ['index.html', 'compositions.html', 'workspace.html']) {
    const html = await readFile('docs/' + file, 'utf8');
    const mismatches = await page.evaluate(html => {
      const source = document.createElement('template');
      source.innerHTML = html;
      const badges = [...source.content.querySelectorAll('.tg-badge')];
      const small = document.createElement('span');
      small.className = 'tg-text-sm';
      document.body.replaceChildren(small, ...badges);
      const errors = [];
      for (const [parent, token] of [['18px', ''], ['12px', ''], ['18px', '15px']]) {
        document.body.style.fontSize = parent;
        document.documentElement.style.setProperty('--fs-sm', token);
        const expected = getComputedStyle(small).fontSize;
        for (const badge of badges) {
          for (const node of [badge, ...badge.querySelectorAll('*')]) {
            if (node.closest('svg')) continue;
            const actual = getComputedStyle(node).fontSize;
            if (node.style.fontSize || actual !== expected) {
              errors.push({label: badge.textContent.trim(), parent, expected, actual});
            }
          }
        }
      }
      document.documentElement.style.removeProperty('--fs-sm');
      return {count: badges.length, errors};
    }, html);
    assert.ok(mismatches.count > 0, file);
    assert.deepEqual(mismatches.errors, [], file);
  }
  console.log('Badges and labels follow tg-text-sm. Icons, borders, height and contrast passed in three themes.');
} finally { await browser.close(); }
