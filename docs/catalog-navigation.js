export function initCatalogNavigation({ root = document } = {}) {
  const links = [...root.querySelectorAll('.nav-link')];
  const sectionSelect = root.querySelector('#section-select');
  const sections = [...root.querySelectorAll('main [data-catalog-title]')];

  const checkpoint = 'tds:catalog:reload';
  let restoring = false;
  let saveTimer;
  function cancelSave() {
    clearTimeout(saveTimer);
    saveTimer = undefined;
  }

  function navigate(id, { focus = false } = {}) {
    const section = root.getElementById(id);
    if (!section) return;
    cancelSave();
    location.hash = id;
    section.scrollIntoView({ behavior: 'instant', block: 'start' });
    sectionSelect.value = id;
    if (focus) {
      if (!section.hasAttribute('tabindex')) section.tabIndex = -1;
      section.focus({ preventScroll: true });
    }
  }

  function setActive(id) {
    for (const toggle of root.querySelectorAll('[data-nav-target]')) {
      toggle.classList.toggle('is-active', toggle.dataset.navTarget === id);
    }
    if ([...sectionSelect.options].some(option => option.value === id)) sectionSelect.value = id;
    for (const link of links) {
      const active = link.hash === `#${id}`;
      link.classList.toggle('is-active', active);
      if (active) {
        link.setAttribute('aria-current', 'location');
        let family = link.closest('details');
        while (family) { family.open = true; family = family.parentElement.closest('details'); }
      } else link.removeAttribute('aria-current');
    }
  }

  function sync() {
    setActive(location.hash.slice(1));
  }

  sectionSelect.addEventListener('change', () => navigate(sectionSelect.value));
  for (const link of links) {
    link.addEventListener('click', event => {
      event.preventDefault();
      navigate(link.hash.slice(1));
    });
  }
  // Late content (the icon gallery) grows the page after the browser has already
  // scrolled to a deep link. Keep the target aligned until layout settles or the
  // reader takes over scrolling.
  function holdInitialHash() {
    const section = location.hash.length > 1 && root.getElementById(location.hash.slice(1));
    if (!section || !('ResizeObserver' in window)) return;
    let saved = history.state?.catalogPosition;
    const reload = performance.getEntriesByType('navigation')[0]?.type === 'reload';
    // Chromium can snapshot history before pagehide. Consume the last offset
    // only on a reload of this exact URL, never on a new deep link.
    try {
      const last = JSON.parse(sessionStorage.getItem(checkpoint));
      sessionStorage.removeItem(checkpoint);
      if (reload && last?.url === location.href) saved = last;
    } catch { /* Storage may be disabled. Fall back to the history entry. */ }
    const restoreOffset = reload && saved?.id === section.id && Number.isFinite(saved.top);
    if (restoreOffset && saved !== history.state?.catalogPosition) {
      history.replaceState({ ...history.state, catalogPosition: { id: section.id, top: saved.top } }, '');
    }
    restoring = true;
    const align = () => {
      if (restoreOffset) {
        scrollBy({ top: section.getBoundingClientRect().top - saved.top, behavior: 'instant' });
      } else {
        section.scrollIntoView({ behavior: 'instant', block: 'start' });
      }
    };
    const observer = new ResizeObserver(align);
    const release = () => {
      restoring = false;
      observer.disconnect();
      removeEventListener('pageshow', align);
      for (const type of releaseEvents) removeEventListener(type, release, { capture: true });
    };
    const releaseEvents = ['wheel', 'touchstart', 'pointerdown', 'keydown', 'hashchange'];
    for (const type of releaseEvents) addEventListener(type, release, { capture: true, passive: true });
    addEventListener('pageshow', align, { once: true });
    observer.observe(root.body);
    setTimeout(release, 4000);
  }

  sync();
  holdInitialHash();
  addEventListener('hashchange', () => {
    cancelSave();
    sync();
    // After a reload Chromium may restore the anchor instead of its saved
    // offset when traversing history. Fresh hash entries have no position.
    const saved = history.state?.catalogPosition;
    if (saved?.id === location.hash.slice(1) && Number.isFinite(saved.top)) {
      const section = root.getElementById(saved.id);
      if (section) scrollBy({ top: section.getBoundingClientRect().top - saved.top, behavior: 'instant' });
    }
  });

  // Scrolling edits the current entry. Only explicit navigation adds a history step.
  function remember(section) {
    const top = section.getBoundingClientRect().top;
    const previous = history.state?.catalogPosition;
    if (location.hash === '#' + section.id && previous?.id === section.id && previous.top === top) return;
    const catalogPosition = { id: section.id, top };
    history.replaceState({ ...history.state, catalogPosition }, '', '#' + section.id);
  }

  let scrolled = false;
  let frame = 0;
  function updateVisibleSection() {
    frame = 0;
    const padding = parseFloat(getComputedStyle(root.documentElement).scrollPaddingTop) || 0;
    const section = sections.findLast(section => {
      const margin = parseFloat(getComputedStyle(section).scrollMarginTop) || 0;
      return section.getBoundingClientRect().top <= padding + margin + 1;
    }) || sections[0];
    if (section) setActive(section.id);
    if (section && scrolled && !restoring) {
      // Save the first movement immediately, then the final offset after a burst.
      // Avoid writing browser history on every animation frame.
      if (!saveTimer || location.hash !== '#' + section.id) remember(section);
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => {
        saveTimer = undefined;
        if (location.hash === '#' + section.id) remember(section);
      }, 120);
    }
    scrolled = false;
  }

  function scheduleVisibleSection(event) {
    if (event?.type === 'scroll' && !restoring) scrolled = true;
    if (!frame) frame = requestAnimationFrame(updateVisibleSection);
  }
  // A reload can interrupt the trailing timer, especially in WebKit.
  addEventListener('pagehide', () => {
    if (restoring || !(saveTimer || scrolled)) return;
    cancelSave();
    const section = root.getElementById(location.hash.slice(1));
    if (!section) return;
    try {
      const top = section.getBoundingClientRect().top;
      sessionStorage.setItem(checkpoint, JSON.stringify({ url: location.href, id: section.id, top }));
    } catch { /* Keep the last history entry when storage is disabled. */ }
  });
  addEventListener('scroll', scheduleVisibleSection, { passive: true });
  addEventListener('resize', scheduleVisibleSection);
  scheduleVisibleSection();

  return { navigate, sync };
}
