import assert from 'node:assert/strict';
import { openCatalog } from './helpers/catalog-page.mjs';

const { page, close } = await openCatalog({ port: 4295, path: '/docs/#scene-editor' });
try {
  await page.evaluate(() => {
    const message = document.querySelector('.tg-message__body');
    const sample = document.querySelector('#demo-editor-content code');
    const pre = document.createElement('pre');
    pre.append(sample.cloneNode(true));
    const paragraph = document.createElement('p');
    const name = document.createElement('code');
    name.textContent = 'name';
    paragraph.append('Поле ', name, document.createElement('br'), 'Поле ', name.cloneNode(true));
    const table = document.createElement('table');
    table.className = 'tg-table';
    table.insertRow().insertCell().append(paragraph.cloneNode(true));
    message.replaceChildren(paragraph, table, pre);
    const block = pre.cloneNode(true);
    block.className = 'tg-code-block';
    document.querySelector('#demo-editor-content').append(block);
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
          return [s.padding, s.fontFamily, s.backgroundColor, s.borderRadius, s.overflowWrap, s.fontSize];
        };
        const lineGaps = [...message.querySelectorAll('p')].map(p => {
          const [first, second] = p.querySelectorAll('code');
          return second.getClientRects()[0].top - [...first.getClientRects()].at(-1).bottom;
        });
        return {
          lineGaps,
          text: code.textContent,
          inside: [...code.getClientRects()].every(r => r.left >= box.left && r.right <= box.right),
          overflow: editor.scrollWidth - editor.clientWidth,
          editor: styles(code),
          message: styles(message.querySelector('code')),
          cell: styles(message.querySelector('td code')),
          small: getComputedStyle(document.querySelector('.tg-badge')).fontSize,
          mismatches: [...document.querySelectorAll('pre, code, .tg-code-block')]
            .filter(node => getComputedStyle(node).fontSize !== getComputedStyle(code).fontSize)
            .map(node => [node.tagName, node.className, getComputedStyle(node).fontSize]).slice(0, 5),
          blockPadding: getComputedStyle(message.querySelector('pre code')).padding
        };
      }, { theme, size });
      const context = JSON.stringify({ width, size, theme, result });
      assert.equal(result.text, 'client.requisites');
      assert.ok(result.inside && result.overflow <= 1, context);
      assert.ok(result.lineGaps.every(gap => gap > 0), context);
      assert.deepEqual(result.editor, result.message, context);
      assert.deepEqual(result.editor, result.cell, context);
      assert.equal(result.editor[0], `${size * 3 / 32}px ${size * 7 / 16}px`, context);
      assert.equal(result.editor[5], result.small, context);
      assert.deepEqual(result.mismatches, [], context);
      assert.equal(result.blockPadding, '0px', context);
    }
  }
  const metrics = await page.evaluate(() => {
    const root = document.documentElement;
    root.style.fontSize = '16px';
    root.style.setProperty('--space-1', '8px');
    root.style.setProperty('--fs-sm', '15px');
    root.style.setProperty('--radius-xs', '7px');
    for (const node of document.querySelectorAll('pre, code, .tg-code-block')) {
      if (getComputedStyle(node).fontSize !== '15px') throw new Error(node.outerHTML.slice(0, 100));
    }
    return ['#demo-editor code', '.tg-message__body p code', '.tg-message__body td code'].map(selector => {
      const code = document.querySelector(selector);
      const style = getComputedStyle(code);
      return [style.padding, style.fontSize, style.borderRadius];
    });
  });
  for (const pair of metrics) assert.deepEqual(pair, ['3px 14px', '15px', '7px']);
  console.log('Inline code shares compact styling in paragraphs, tables and the editor at 100% and 200%.');
} finally { await close(); }
