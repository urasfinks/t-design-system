import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium, webkit} from 'playwright';
const browser = await (process.argv.includes('--webkit') ? webkit : chromium).launch();
try {
  const page = await browser.newPage({reducedMotion: 'reduce'});
  const css = await readFile('dist/t-design-system.css', 'utf8');
  const catalog = await readFile('docs/catalog.css', 'utf8');
  const labels = ['tg-menu__label', 'tg-sidebar__label', 'tg-nav-menu__title', 'tg-command__group-label'];
  const classes = ['tg-fab-menu__item', 'tg-menu', 'tg-listbox', 'tg-hover-card', 'tg-tooltip', 'tg-modal', 'tg-modal tg-command', 'tg-modal catalog-search', 'tg-toast', 'tg-bottom-panel', 'tg-chart__tooltip', 'tg-nav-menu__panel', 'tg-selection-toolbar', 'tg-toolbar tg-toolbar--floating'];
  await page.setContent(`<style>${css}\n${catalog}</style><div style="--surface-bg: rgb(200, 0, 0)">${classes.map(c => `<${c.includes('modal') ? 'dialog open' : 'div'} class="${c}"></${c.includes('modal') ? 'dialog' : 'div'}>`).join('')}${labels.map((c, i) => `<div class="${['tg-menu', 'tg-sidebar', 'tg-nav-menu__panel', 'tg-command'][i]}"><div class="${c}">Section</div></div>`).join('')}<div class="tg-bottom-panel tg-bottom-panel--list"><div class="tg-list"><button class="tg-bottom-panel__trigger">Open</button></div></div></div>`);
  for (const theme of ['light', 'dark', 'ios-dark']) {
    await page.evaluate(theme => {
      const root = document.documentElement;
      root.dataset.theme = theme;
      root.removeAttribute('style');
    }, theme);
    for (const name of [...classes, 'tg-bottom-panel--list > .tg-list']) {
      const selector = name.includes('>') ? '.' + name : '.' + name.split(' ').join('.');
      const edge = await page.locator(selector).first().evaluate(el => {
        const s = getComputedStyle(el);
        return [s.borderTopWidth, s.borderTopColor, s.backgroundClip, s.boxShadow !== 'none', s.backdropFilter];
      });
      assert.deepEqual(edge, ['2px', 'rgba(0, 0, 0, 0)', 'padding-box', true, 'blur(2px)'], theme + ' ' + name);
    }
    await page.evaluate(theme => {
      document.documentElement.dataset.theme = theme;
      for (const [key, value] of Object.entries({'--floating-bg': 'rgb(12, 34, 56)', '--floating-color': 'rgb(240, 241, 242)', '--floating-border': '3px solid rgb(60, 70, 80)', '--floating-shadow': 'none'})) document.documentElement.style.setProperty(key, value);
    }, theme);
    const labelStyles = await page.locator(labels.map(c => '.'+c).join(',')).evaluateAll(nodes => nodes.map(el => {
      const s = getComputedStyle(el); return [s.padding, s.fontSize, s.fontWeight, s.lineHeight, s.letterSpacing, s.color];
    }));
    for (const style of labelStyles) assert.deepEqual(style, labelStyles[0], `${theme}: canonical group label`);
    const listStyles = await page.locator('.tg-bottom-panel--list > .tg-list').evaluate(el => {
      const s = getComputedStyle(el); return [s.backgroundImage, s.color, s.borderTopWidth, s.boxShadow];
    });
    const fill = 'rgb(12, 34, 56)';
    const image = `linear-gradient(${fill}, ${fill})`;
    assert.deepEqual(listStyles, [image, 'rgb(240, 241, 242)', '3px', 'none'], `${theme}: visible list panel paint`);
    assert.equal(await page.locator('.tg-bottom-panel--list').evaluate(el => getComputedStyle(el).backdropFilter), 'none');
    const triggerFill = await page.locator('.tg-bottom-panel--list .tg-bottom-panel__trigger').evaluate(el => getComputedStyle(el).backgroundColor);
    assert.equal(triggerFill, fill, `${theme}: trigger matches visible list surface`);
    for (const name of classes) {
      const actual = await page.locator('.' + name.split(' ').join('.')).first().evaluate(el => {
        const s = getComputedStyle(el);
        return [s.backgroundImage, s.color, s.borderTopWidth, s.boxShadow, s.getPropertyValue('--ring-bg').trim()];
      });
      assert.equal(actual[4], 'rgb(12, 34, 56)', `${theme}: ${name} ring fill`);
      assert.deepEqual(actual.slice(0, 4), [image, 'rgb(240, 241, 242)', '3px', 'none'], `${theme}: ${name}`);
    }
  }
  // Compare straight edges on the same contrasting page, away from rounded corners.
  await page.setContent(`<style>${css}
    body { background: rgb(80, 180, 120); }
    .tg-menu, .tg-color-picker { position: absolute; left: 80px; top: 80px; height: 100px; }
    .tg-color-picker { top: 240px; }
  </style><div class="tg-menu"></div><div class="tg-color-picker"></div>`);
  const sample = async (x, y, width) => {
    // Give the backdrop kernel neighboring rows before reading the center line.
    const strip = await page.screenshot({clip: {x: x-20, y: y-20, width: width+40, height: 41}});
    return page.evaluate(async data => {
      const img = new Image();
      img.src = 'data:image/png;base64,' + data;
      await img.decode();
      const ctx = document.createElement('canvas').getContext('2d');
      ctx.drawImage(img, 0, 0);
      return Array.from(ctx.getImageData(20, 20, img.width - 40, 1).data);
    }, strip.toString('base64'));
  };
  for (const theme of ['light', 'dark', 'ios-dark']) {
    await page.evaluate(theme => document.documentElement.dataset.theme = theme, theme);
    const pixels = await sample(79, 130, 5);
    const reference = await sample(80, 290, 2);
    assert.deepEqual(pixels.slice(4, 8), [80, 180, 120, 255]);
    assert.ok(pixels[1] < pixels[5], 'shadow starts outside the transparent edge');
    assert.deepEqual(pixels.slice(8, 12), pixels.slice(4, 8));
    assert.notDeepEqual(pixels.slice(12, 16), pixels.slice(16), 'visible outline');
    assert.ok(reference.every((v, i) => Math.abs(v - pixels[12 + i]) <= 1),
      `${theme}: inline and floating edges match: ${reference} / ${pixels.slice(12)}`);
  }
  // Thin lines behind the gap should soften without changing the solid outline.
  await page.evaluate(() => {
    // A standalone reference distinguishes missing backdrop compositing in
    // headless screenshots from a regression in the component.
    const probe = document.createElement('div');
    probe.style.cssText = 'position:absolute;left:380px;top:80px;width:100px;height:100px;backdrop-filter:blur(2px)';
    document.body.append(probe);
    document.body.style.background = 'repeating-linear-gradient(black 0 1px, white 1px 2px)';
  });
  const referenceContrast = Math.abs((await sample(430, 130, 1))[0] - (await sample(430, 131, 1))[0]);
  const a = await sample(75, 130, 10);
  const b = await sample(75, 131, 10);
  const contrast = x => Math.abs(a[x * 4] - b[x * 4]);
  assert.ok(contrast(0) > 180, 'page stays sharp outside the popup');
  if (referenceContrast >= 80) {
    assert.equal(browser.browserType().name(), 'webkit', 'Chromium must composite the reference blur');
    console.warn('WebKit screenshot did not composite the standalone backdrop filter. Pixel blur unverified.');
  }
  for (const x of [5, 6]) assert.ok(Math.abs(contrast(x) - referenceContrast) < 20,
    `gap pixel ${x - 5} differs from standalone backdrop: ${contrast(x)} vs ${referenceContrast}`);
  assert.ok(contrast(7) <= 1, 'inner outline allows only gradient dithering');
  assert.ok(contrast(8) <= 1, 'opaque fill allows only gradient dithering');
  console.log('Floating surface inheritance passes across three themes.');
} finally { await browser.close(); }
