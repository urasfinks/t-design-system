// The native control owns selection, input and form submission.
export function initLineNumbers(area) {
  const doc = area.ownerDocument;
  const gutter = doc.createElement('div');
  gutter.className = 'tg-line-numbers__gutter';
  gutter.setAttribute('aria-hidden', 'true');
  gutter.translate = false;
  area.before(gutter);

  const viewport = area.parentElement;
  const setRows = () => viewport.style.setProperty('--line-rows', String(area.rows));
  const rowObserver = new MutationObserver(setRows);
  rowObserver.observe(area, { attributes: true, attributeFilter: ['rows'] });
  setRows();

  let previous;
  function refresh() {
    const value = area.value;
    if (previous !== value) {
      previous = value;
      const parts = value.split('\n');
      gutter.style.setProperty('--line-digits', String(Math.max(2, String(parts.length).length)));
      while (gutter.childElementCount > parts.length) gutter.lastElementChild.remove();
      for (let i = 0; i < parts.length; i++) {
        let row = gutter.children[i];
        if (!row) {
          row = gutter.appendChild(doc.createElement('div'));
          row.className = 'tg-line-numbers__row';
          row.dataset.lineNumber = String(i + 1);
        }
        // Generated, hidden text mirrors soft wrapping without a second selectable copy.
        if (row.dataset.lineText !== parts[i]) row.dataset.lineText = parts[i];
      }
    }
  }

  const observer = new ResizeObserver(([entry]) => {
    gutter.style.setProperty('--line-measure', entry.contentRect.width + 'px');
  });
  observer.observe(area);
  area.addEventListener('input', refresh);
  const reset = () => queueMicrotask(refresh);
  const form = area.form;
  form?.addEventListener('reset', reset);
  refresh();
  return {
    refresh,
    destroy() {
      observer.disconnect();
      area.removeEventListener('input', refresh);
      rowObserver.disconnect();
      viewport.style.removeProperty('--line-rows');
      form?.removeEventListener('reset', reset);
      gutter.remove();
    },
  };
}
