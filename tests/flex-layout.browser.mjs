import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium, webkit } from 'playwright';

const engine = process.argv.includes('--webkit') ? webkit : chromium;
const browser = await engine.launch();
try {
  const page = await browser.newPage();
  const css = await readFile('dist/t-design-system.css', 'utf8');
  await page.setContent(`<!doctype html><style>${css}</style>
    <div class="tg-row tg-nowrap tg-h-viewport">
      <aside>Start</aside>
      <main class="tg-col tg-grow tg-h-fill">
        <header>Top</header>
        <section class="tg-grow tg-overflow-auto">Body</section>
        <footer>Bottom</footer>
      </main>
      <aside>End</aside>
    </div>`);
  for (const theme of ['light', 'dark', 'ios-dark']) {
    await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
    for (const width of [375, 1280]) {
      await page.setViewportSize({width, height: 800});
      const geometry = () => page.evaluate(() => {
        const rect = el => el.getBoundingClientRect();
        const free = (parent, size) => {
          const [start, middle, end] = parent.children;
          const gap = parseFloat(getComputedStyle(parent).gap);
          return rect(parent)[size] - rect(start)[size] - rect(end)[size] - 2 * gap - rect(middle)[size];
        };
        return {
          width: free(document.querySelector('.tg-row'), 'width'),
          height: free(document.querySelector('main'), 'height'),
          right: rect(document.querySelector('aside:last-child')).right,
          bottom: rect(document.querySelector('footer')).bottom,
        };
      });
      const center = page.locator('section');
      await center.evaluate(el => el.textContent = 'Body');
      const before = await geometry();
      assert.ok(Math.abs(before.width) < 1 && Math.abs(before.height) < 1);
      assert.equal(before.right, width);
      assert.equal(before.bottom, 800);
      const overflow = await center.evaluate(el => {
        el.textContent = ('W'.repeat(300) + ' ').repeat(200);
        el.scrollTop = el.scrollHeight;
        el.scrollLeft = el.scrollWidth;
        return [el.scrollLeft, el.scrollTop];
      });
      assert.ok(overflow.every(value => value > 0), 'Both axes scroll inside the middle block');
      assert.deepEqual(await geometry(), before);
    }
  }
  // A single row of panels can span several layout containers.
  await page.locator('body').evaluate(body => {
    body.innerHTML = `
      <div class="tg-row tg-nowrap tg-p-layout">
        <nav class="tg-col"><span>Menu</span><span>Help</span></nav>
        <div class="tg-row tg-nowrap tg-grow">
          <aside class="tg-sidebar tg-card">Tree</aside>
          <div class="tg-grid tg-grow">
            <section class="tg-card">Card</section>
            <section class="tg-card">Documents</section>
          </div>
        </div>
      </div>`;
  });
  for (const width of [768, 1060, 1280]) {
    await page.setViewportSize({width, height: 800});
    for (const step of [12, 16]) {
      const gaps = await page.evaluate(step => {
        const row = document.querySelector('.tg-row');
        if (step === 12) row.style.removeProperty('--layout-gap');
        else row.style.setProperty('--layout-gap', step + 'px');
        const [menu, tree, card, docs] = Array.from(row.querySelectorAll('nav, .tg-card'),
          element => element.getBoundingClientRect());
        const [top, bottom] = Array.from(row.querySelectorAll('nav span'), el => el.getBoundingClientRect());
        const edges = [menu.left, tree.left - menu.right, card.left - tree.right, innerWidth - docs.right,
          bottom.top - top.bottom];
        if (docs.left > card.left) edges.push(docs.left - card.right);
        else edges.push(docs.top - card.bottom, innerWidth - card.right);
        return edges;
      }, step);
      assert.ok(gaps.every(value => Math.abs(value - step) < 1), `${width}px: expected ${step}px gaps, got ${gaps}`);
    }
  }
  // A sidebar inside a card keeps its own padding. A sidebar that IS a card
  // uses the same inset as its sibling cards, regardless of class order.
  await page.locator('body').evaluate(body => {
    body.innerHTML = `
      <div class="tg-card"><aside class="tg-sidebar"></aside></div>
      <aside class="tg-card tg-sidebar"></aside>
      <aside class="tg-sidebar tg-card"></aside>
      <div class="tg-card"></div>`;
  });
  for (const inset of ['16px', '20px']) {
    await page.evaluate(value => document.documentElement.style.setProperty('--space-4', value), inset);
    const padding = await page.locator('.tg-card, .tg-sidebar').evaluateAll(nodes =>
      nodes.map(el => getComputedStyle(el).padding));
    assert.deepEqual(padding, [inset, '12px', inset, inset, inset]);
  }
  // Measure the visible edges of a search and a regular field, including a nested card.
  await page.evaluate(() => {
    document.documentElement.style.removeProperty('--space-4');
    document.body.innerHTML = `
      <div class="tg-row tg-nowrap">
        <aside class="tg-card tg-sidebar">
          <form class="tg-field" role="search">
            <label class="tg-label" for="query">Path</label>
            <div class="tg-search"><input type="search" class="tg-search__input" id="query"></div>
            <p class="tg-help">Search the tree</p>
          </form>
        </aside>
        <section class="tg-card tg-grow tg-col">
          <div class="tg-field">
            <label class="tg-label" for="id">ID</label>
            <input class="tg-input" id="id">
            <p class="tg-help">Project ID</p>
          </div>
          <div class="tg-card">
            <div class="tg-field">
              <label class="tg-label" for="name">Name</label>
              <input class="tg-input" id="name">
              <p class="tg-help">Project name</p>
            </div>
          </div>
        </section>
      </div>`;
  });
  for (const theme of ['light', 'dark', 'ios-dark']) {
    await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
    const measure = (token, value) => page.evaluate(([token, value]) => {
      const root = document.documentElement;
      if (token) root.style.setProperty(token, value + 'px');
      const rect = el => el.getBoundingClientRect();
      const [tree, panel] = document.querySelector('.tg-row').children;
      const fields = Array.from(document.querySelectorAll('.tg-field'), field => {
        const card = field.parentElement;
        const border = getComputedStyle(card);
        const [label, control, help] = Array.from(field.children, rect);
        return [label.top - rect(card).top - parseFloat(border.borderTopWidth),
          control.left - rect(card).left - parseFloat(border.borderLeftWidth),
          control.top - label.bottom, help.top - control.bottom];
      });
      const layout = rect(panel).left - rect(tree).right;
      if (token) root.style.removeProperty(token);
      return { layout, fields };
    }, [token, value]);
    for (const [token, value, layout, inset, gap] of [
      [null, null, 12, 16, 8],
      ['--space-2', 10, 12, 16, 10],
      ['--card-padding', 23, 12, 23, 8],
      ['--field-gap', 11, 12, 16, 11],
      ['--layout-gap', 19, 19, 16, 8],
    ]) {
      assert.deepEqual(await measure(token, value), { layout, fields: Array(3).fill([inset, inset, gap, gap]) },
        `${theme}: ${token ?? 'defaults'}`);
    }
  }
  console.log('Flexible containers, layout gaps, card insets and field gaps passed.');
} finally { await browser.close(); }
