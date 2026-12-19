import assert from 'node:assert/strict';
import { openCatalog } from './helpers/catalog-page.mjs';

const { page, close } = await openCatalog({ port: 4295, path: '/docs/#scene-editor' });
try {
  await page.evaluate(() => {
    const message = document.querySelector('.tg-message__body');
    const sample = document.querySelector('#demo-editor-content code');
    const pre = document.createElement('pre');
    pre.append(sample.cloneNode(true));
    message.replaceChildren(sample.cloneNode(true), pre);
  });
  for (const width of [320, 390, 1440]) for (const size of [16, 32]) {
    await page.setViewportSize({ width, height: 900 });
    for (const theme of ['light', 'dark', 'ios-dark']) {
      const result = await page.evaluate(({ theme, size }) => {
        const root = document.documentElement;
        root.style.fontSize = size + 'px';
        root.dataset.theme = theme;
        const editor = document.querySelector('#demo-editor');
        const code = editor.querySelector('code');
        const message = document.querySelector('.tg-message__body');
        const box = editor.getBoundingClientRect();
        const styles = node => {
          const s = getComputedStyle(node);
          return [s.padding, s.fontFamily, s.backgroundColor, s.borderRadius, s.overflowWrap];
        };
        return {
          text: code.textContent,
          inside: [...code.getClientRects()].every(r => r.left >= box.left && r.right <= box.right),
          overflow: editor.scrollWidth - editor.clientWidth,
          editor: styles(code),
          message: styles(message.querySelector('code')),
          badgePadding: getComputedStyle(document.querySelector('.tg-badge')).padding,
          blockPadding: getComputedStyle(message.querySelector('pre code')).padding
        };
      }, { theme, size });
      const context = JSON.stringify({ width, size, theme, result });
      assert.equal(result.text, 'client.requisites');
      assert.ok(result.inside && result.overflow <= 1, context);
      assert.deepEqual(result.editor, result.message, context);
      assert.equal(result.editor[0], result.badgePadding, context);
      assert.equal(result.blockPadding, '0px', context);
    }
  }
  console.log('Inline code fits the editor and shares chat typography and badge insets at 100% and 200%.');
} finally { await close(); }
