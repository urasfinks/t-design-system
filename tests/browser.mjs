import assert from 'node:assert/strict';
import { chromium, webkit } from 'playwright';
import { measureContrast } from './helpers/contrast.mjs';
import { readFile, mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { compileString } from 'sass';
const css = await readFile('dist/t-design-system.css', 'utf8');
const adapter = await readFile('dist/telegram.css', 'utf8');
const palettes = JSON.parse(await readFile('tests/fixtures/source-palettes.json', 'utf8'));
// Source colours that TDS tunes away from the original application palette (README, «Темы и токены»).
const tuned = {
  desktopDark: { bg_color: '#18212d', button_color: '#2fa6ff' },
  iosDark: { button_color: '#2fa6ff' },
};
const useWebkit = process.argv.includes('--webkit');
const browser = await (useWebkit ? webkit : chromium).launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
let checks = 0;
const check = (label, condition) => { assert.ok(condition, label); checks++; console.log(`✓ ${label}`); };
const style = (selector, property) => page.locator(selector).evaluate((el, p) => getComputedStyle(el).getPropertyValue(p).trim(), property);
const bodyColor = value => page.evaluate(value => {
  const reference = document.createElement('div');
  reference.style.background = value;
  document.body.append(reference);
  const color = getComputedStyle(reference).backgroundColor;
  reference.remove();
  return color;
}, value);
const actionColor = value => page.evaluate(value => {
  const reference = document.createElement('div');
  reference.style.background = `color-mix(in srgb, ${value} 72%, #000)`;
  document.body.append(reference);
  const color = getComputedStyle(reference).backgroundColor;
  reference.remove();
  return color;
}, value);
const server = spawn(process.execPath, ['scripts/serve.mjs'], { env: { ...process.env, PORT: '4174' }, stdio: ['ignore', 'pipe', 'inherit'] });
const ready = new Promise((resolve, reject) => {
  const finish = error => {
    clearTimeout(timer);
    server.stdout.off('data', onData);
    server.off('exit', onExit);
    server.off('error', onError);
    if (error) reject(error); else resolve();
  };
  const onData = () => finish();
  const onExit = code => finish(new Error(`Catalog server exited before ready (${code})`));
  const onError = error => finish(error);
  const timer = setTimeout(() => finish(new Error('Catalog server startup timed out')), 5000);
  server.stdout.once('data', onData);
  server.once('exit', onExit);
  server.once('error', onError);
});
try {
  await ready;
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
  await page.setContent(`<style>${css}</style><button id="button" class="tg-btn tg-btn--primary">Кнопка</button><button id="disabled" class="tg-btn tg-btn--primary" disabled>Нет</button><div class="tg-card tg-p-0" id="card">Карточка</div><input class="tg-input" aria-label="Поле"><div class="tg-progress"><span class="tg-progress__bar"></span></div>`);
  for (const [name, mode] of [['light', 'light'], ['desktopDark', 'dark'], ['iosDark', 'ios-dark']]) {
    await page.evaluate(theme => { document.documentElement.dataset.theme = theme; }, mode);
    const actual = await page.evaluate(keys => Object.fromEntries(keys.map(key => [key, getComputedStyle(document.documentElement).getPropertyValue(`--${key.replaceAll('_', '-')}`).trim().toLowerCase()])), ['bg_color', 'button_color', 'text_color', 'destructive_text_color']);
    check(`four ${name} source colors follow the documented palette`, Object.entries(actual).every(([key, value]) => value === (tuned[name]?.[key] ?? palettes[name][key])));
  }
  await page.evaluate(() => { delete document.documentElement.dataset.theme; });
  check('light theme works without Telegram', await style('body', 'background-color') === await bodyColor('#f5f5f5'));
  check('controls have at least 44px touch target', Number.parseFloat(await style('#button', 'min-height')) >= 44);
  check('utilities override component padding', await style('#card', 'padding') === '0px');
  await page.emulateMedia({ colorScheme: 'dark' });
  check('system dark theme', await style('body', 'background-color') === await bodyColor(tuned.desktopDark.bg_color));
  await page.evaluate(() => document.documentElement.dataset.theme = 'light');
  check('explicit light overrides dark OS', await style('body', 'background-color') === await bodyColor('#f5f5f5'));
  await page.emulateMedia({ colorScheme: 'light' });
  await page.evaluate(() => document.documentElement.dataset.theme = 'dark');
  check('explicit dark overrides light OS', await style('body', 'background-color') === await bodyColor(tuned.desktopDark.bg_color));
  await page.evaluate(() => document.documentElement.dataset.platform = 'ios');
  check('dark mode selects iOS palette on iOS platform', await style('body', 'background-color') === await bodyColor('#000000'));
  await page.evaluate(() => { delete document.documentElement.dataset.theme; });
  await page.emulateMedia({ colorScheme: 'dark' });
  check('automatic dark mode respects iOS platform', await style('body', 'background-color') === await bodyColor('#000000'));
  await page.evaluate(() => document.documentElement.dataset.theme = 'light');
  check('explicit light remains light on iOS', await style('body', 'background-color') === await bodyColor('#f5f5f5'));
  await page.evaluate(() => { delete document.documentElement.dataset.platform; document.documentElement.dataset.theme = 'dark'; });
  await page.emulateMedia({ colorScheme: 'light' });
  await page.addStyleTag({ content: adapter });
  check('Telegram adapter fallback keeps dark palette', await style('body', 'background-color') === await bodyColor(tuned.desktopDark.bg_color));
  await page.evaluate(() => {
    document.documentElement.style.setProperty('--tg-button-color', '#115522');
    document.documentElement.style.setProperty('--tg-theme-button-color', '#2244aa');
  });
  check('legacy project palette takes precedence over SDK colors', await style('#button', 'background-color') === await actionColor('#115522'));
  await page.evaluate(() => document.documentElement.style.removeProperty('--tg-button-color'));
  check('SDK colors do not replace source palette by default', await style('#button', 'background-color') === await actionColor(tuned.desktopDark.button_color));
  await page.evaluate(() => document.documentElement.dataset.telegramTheme = 'native');
  check('native Telegram colors are opt-in', await style('#button', 'background-color') === await actionColor('#2244aa'));
  await page.evaluate(() => document.documentElement.style.setProperty('--tg-button-color', '#115522'));
  await page.evaluate(() => document.documentElement.style.removeProperty('--tg-theme-button-color'));
  check('legacy Telegram variable is supported', await style('#button', 'background-color') === await actionColor('#115522'));
  await page.addStyleTag({ content: ':root { --button-color: #663399; } .tg-btn { border-radius: 3px; }' });
  check('application custom properties override framework', await style('#button', 'background-color') === await actionColor('#663399'));
  check('application CSS overrides layered component', await style('#button', 'border-radius') === '3px');
  const before = await style('#disabled', 'background-color');
  await page.locator('#disabled').hover();
  check('disabled button ignores hover', await style('#disabled', 'background-color') === before);
  await page.keyboard.press(useWebkit ? 'Alt+Tab' : 'Tab');
  check('keyboard focus is visible', await page.locator('#button').evaluate(el => el.matches(':focus-visible') && getComputedStyle(el).outlineStyle !== 'none'));
  check('reduced motion removes control transitions', (await style('#button', 'transition-duration')).split(',').every(value => value.trim() === '0s'));
  check('progress defaults to a fully clipped value', await page.locator('.tg-progress__bar').evaluate(el => getComputedStyle(el).clipPath.includes('100%')));
  await page.evaluate(() => document.body.insertAdjacentHTML('beforeend', '<div id="hidden-layout" class="tg-col" hidden>Скрытая колонка</div><button id="hidden-button" class="tg-btn" hidden>Скрытая кнопка</button>'));
  check('hidden attribute beats component and utility display', await style('#hidden-layout', 'display') === 'none' && await style('#hidden-button', 'display') === 'none');

  const forms = compileString('@use "components/forms";', { loadPaths: ['src'] }).css;
  await page.setContent(`<style>${forms}</style><button class="tg-switch" disabled role="switch" aria-checked="false"><span class="tg-switch__knob"></span></button>`);
  check('standalone forms module styles disabled switches', Number(await style('.tg-switch', 'opacity')) < 1 && await style('.tg-switch', 'cursor') === 'not-allowed');


  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const response = await page.goto('http://127.0.0.1:4174/docs/');
  check('component catalog is served', response.status() === 200);
  const iconSprite = await page.request.get('http://127.0.0.1:4174/dist/icons/heart.svg');
  check('individual icon asset is served', iconSprite.status() === 200 && iconSprite.headers()['content-type'].includes('image/svg+xml'));
  await page.waitForFunction(() => [...document.querySelectorAll('svg.tg-icon')].filter(el => el.getClientRects().length).every(el => el.getBBox().width > 0));
  await page.waitForFunction(() => document.querySelectorAll('.icon-gallery svg use').length === 287);
  check('visible catalog icons render from individual SVG files', await page.locator('.icon-gallery svg use').count() === 287);
  const iconStyle = await page.locator('#primary-demo .tg-icon').evaluate(el => ({ size: getComputedStyle(el).width, stroke: getComputedStyle(el).strokeWidth, caps: getComputedStyle(el).strokeLinecap }));
  check('button icons use shared 20px size and 2-unit round stroke', iconStyle.size === '20px' && iconStyle.stroke === '2px' && iconStyle.caps === 'round');
  check('glass example has a neutral flat backdrop', await style('.glass-demo-stage', 'background-image') === 'none');
  const traversal = await page.request.get('http://127.0.0.1:4174/docs/%2e%2e%2fpackage.json');
  check('HTTP server blocks encoded traversal', traversal.status() === 404);
  await page.getByLabel('Тема оформления').selectOption('dark');
  check('catalog theme control', await page.locator('html').getAttribute('data-theme') === 'dark' && await style('body', 'background-color') === await bodyColor('var(--background-panel)'));
  await page.getByLabel('Тема оформления').selectOption('ios-dark');
  check('catalog exposes iOS dark palette', await page.locator('html').getAttribute('data-theme') === 'ios-dark' && await style('body', 'background-color') === await bodyColor('var(--background-panel)'));
  await page.getByLabel('Тема оформления').selectOption('light');
  for (const theme of ['light', 'dark', 'ios-dark']) {
    await page.getByLabel('Тема оформления').selectOption(theme);
    const surfaces = await page.evaluate(() => {
      const panel = document.querySelector('#forms .example-panel');
      const input = panel.querySelector('.tg-input');
      const reference = document.createElement('div');
      document.body.append(reference);
      reference.style.background = 'var(--background-panel)';
      const panelMatches = getComputedStyle(panel).backgroundColor === getComputedStyle(reference).backgroundColor;
      reference.style.background = 'var(--background-muted)';
      const inputMatches = getComputedStyle(input).backgroundColor === getComputedStyle(reference).backgroundColor;
      reference.remove();
      return { panelMatches, inputMatches, body: getComputedStyle(panel.querySelector('.example-body')).backgroundColor };
    });
    check(`${theme}: catalog panels and inputs follow the source materials`, surfaces.panelMatches && surfaces.inputMatches);
    check(`${theme}: example viewport uses the documented page background`, surfaces.body === await bodyColor('var(--background-main)'));
    const loadingText = await page.evaluate(measureContrast, { selector: '.loader-demo-stage .tg-text-sm' });
    check(`${theme}: real catalog loading text contrast ≥ 4.5`, loadingText.ratio >= 4.5);
  }
  await page.getByLabel('Тема оформления').selectOption('light');
  check('primary link keeps button text color', await style('.hero-actions .tg-btn', 'color') === 'rgb(255, 255, 255)');
  await page.evaluate(() => scrollTo({ top: document.querySelector('.loader-demo-stage').getBoundingClientRect().top + scrollY - 20, behavior: 'instant' }));
  check('local loading overlay stays below the sticky header', await page.evaluate(() => !!document.elementFromPoint(innerWidth - 100, 36)?.closest('.site-header')));
  await page.locator('#demo-file').setInputFiles({ name: 'preview.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jBv8AAAAASUVORK5CYII=', 'base64') });
  check('file control shows local filename and preview', await page.locator('#demo-upload-preview').isVisible() && (await page.locator('#demo-upload-status').textContent()).includes('preview.png'));
  await page.locator('#demo-file').setInputFiles([]);
  check('clearing file resets the preview', !await page.locator('#demo-upload-preview').isVisible());
  const notifications = page.getByRole('switch', { name: 'Уведомления', exact: true });
  assert.equal(await notifications.count(), 2);
  for (const control of await notifications.all()) {
    assert.equal(await control.getAttribute('aria-checked'), 'false');
    await control.click();
    check('catalog switch changes state', await control.getAttribute('aria-checked') === 'true');
  }
  const tabs = page.getByRole('tablist', { name: 'Пример разделов', exact: true });
  await tabs.getByRole('tab', { name: 'Настройки' }).click();
  check('tab reveals matching panel', await page.getByRole('tabpanel', { name: 'Настройки' }).isVisible());
  await page.keyboard.press('Home');
  check('tabs support keyboard navigation', await tabs.getByRole('tab', { name: 'Обзор' }).getAttribute('aria-selected') === 'true');
  await page.evaluate(() => document.documentElement.dir = 'rtl');
  await page.keyboard.press('ArrowRight');
  check('tab arrows respect RTL visual order', await tabs.getByRole('tab', { name: 'Настройки' }).getAttribute('aria-selected') === 'true');
  await page.evaluate(() => document.documentElement.removeAttribute('dir'));
  await tabs.getByRole('tab', { name: 'Обзор' }).click();
  await page.getByRole('button', { name: 'Страница 2' }).click();
  check('pagination exposes current page', await page.getByRole('button', { name: 'Страница 2' }).getAttribute('aria-current') === 'page');
  await page.getByRole('button', { name: 'Страница 1' }).click();
  await page.getByRole('button', { name: 'Открыть диалог' }).click();
  check('native dialog opens', await page.getByRole('dialog').isVisible());
  await page.keyboard.press('Escape');
  check('Escape closes dialog', !await page.getByRole('dialog').isVisible());
  await page.getByRole('button', { name: 'Показать уведомление' }).click();
  check('toast is visible', await page.locator('#demo-toast').evaluate(el => getComputedStyle(el).visibility === 'visible'));
  await page.getByRole('button', { name: 'Уведомление сверху' }).click();
  check('top snackbar is visible', await page.locator('#demo-snackbar').evaluate(el => getComputedStyle(el).visibility === 'visible'));
  await page.getByLabel('Акцентный цвет').selectOption('green');
  check('catalog accent customizes components', await style('#primary-demo', 'background-color') === await actionColor('#18745b'));
  await page.getByLabel('Акцентный цвет').selectOption('blue');
  await page.locator('#demo-toast').waitFor({ state: 'hidden' });
  await page.locator('#demo-snackbar').waitFor({ state: 'hidden' });
  await Promise.all([page.waitForEvent('load'), page.getByRole('button', { name: 'Обновить примеры' }).click()]);
  check('refresh examples recreates the initial control state', await notifications.evaluateAll(items => items.length === 2 && items.every(el => el.getAttribute('aria-checked') === 'false')));
  for (const width of [320, 360, 768, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    check(`catalog has no horizontal overflow at ${width}px`, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  await page.setViewportSize({ width: 390, height: 844 });
  check('mobile section menu is visible', await page.getByLabel('Раздел каталога').isVisible());
  await page.getByLabel('Раздел каталога').selectOption('forms');
  check('mobile section menu navigates to the requested section', new URL(page.url()).hash === '#forms');
  await page.getByLabel('Раздел каталога').focus();
  await page.locator('#buttons').evaluate(el => el.scrollIntoView({ behavior: 'instant', block: 'start' }));
  await page.waitForFunction(() => document.querySelector('.nav-link.is-active')?.hash === '#buttons');
  check('mobile menu follows scrolling even after it had focus', await page.getByLabel('Раздел каталога').inputValue() === 'buttons');
  await page.getByLabel('Раздел каталога').selectOption('forms');
  check('section navigation scrolls even when the hash is unchanged', await page.locator('#forms').evaluate(el => el.getBoundingClientRect().top < innerHeight));
  await page.evaluate(() => document.documentElement.style.fontSize = '200%');
  check('catalog supports 200% text without page overflow', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.evaluate(() => document.documentElement.style.removeProperty('font-size'));
  await page.setViewportSize({ width: 360, height: 800 });
  await mkdir('artifacts', { recursive: true });
  await page.screenshot({ path: 'artifacts/catalog-mobile.png', fullPage: true });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.evaluate(() => scrollTo(0, 0));
  await page.waitForFunction(() => document.querySelector('.nav-link.is-active')?.hash === '#overview');
  await page.screenshot({ path: 'artifacts/catalog-preview.png' });
  await page.screenshot({ path: 'artifacts/catalog-desktop.png', fullPage: true });
  await page.getByLabel('Тема оформления').selectOption('dark');
  await page.screenshot({ path: 'artifacts/catalog-dark.png', fullPage: true });
  check('catalog has no JavaScript errors', errors.length === 0);
  console.log(`${checks} browser checks passed (${useWebkit ? 'WebKit' : 'Chromium'}).`);
} finally {
  server.kill();
  await browser.close();
}
