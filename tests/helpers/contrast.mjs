// Executed in the browser by Playwright page.evaluate. Resolves and composites CSS colors.
// `background` names the element painted behind the text when it is a sibling layer.
export const measureContrast = ({ selector, pseudo = null, background = null, batch = false }) => {
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 1;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const rgba = color => { ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = color; ctx.fillRect(0, 0, 1, 1); return [...ctx.getImageData(0, 0, 1, 1).data].map((v, i) => i === 3 ? v / 255 : v); };
    const over = (fg, bg) => fg.slice(0, 3).map((v, i) => v * fg[3] + bg[i] * (1 - fg[3])).concat(1);
    const luminance = rgb => rgb.slice(0, 3).map(v => v / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0);
    // A JSHandle lets batch audits reuse this exact calculation in the browser,
    // including the canvas, without serializing functions into page scripts.
    const measure = (el, { strict = false } = {}) => {
      let bg = [255, 255, 255, 1];
      let opacity = 1;
      const chain = [];
      for (let node = background ? document.querySelector(background) : el; node; node = node.parentElement) chain.unshift(node);
      for (const node of chain) {
        const style = getComputedStyle(node);
        bg = over(rgba(style.backgroundColor), bg);
        // floating.edge paints a solid image over a transparent border. The two
        // identical stops can contain nested functions and commas, e.g. rgb().
        const solid = style.backgroundImage.match(/^linear-gradient\((.+),\s*\1\)$/);
        if (solid && CSS.supports('color', solid[1])) bg = over(rgba(solid[1]), bg);
        else if (strict && style.backgroundImage !== 'none' && !style.backgroundImage.startsWith('url(data:image/svg')) return null;
        if (strict) opacity *= parseFloat(style.opacity);
      }
      const ink = rgba(getComputedStyle(el, pseudo).color);
      ink[3] *= opacity;
      const fg = over(ink, bg);
      const [a, b] = [luminance(fg), luminance(bg)].sort((a, b) => b - a);
      return { ratio: (a + .05) / (b + .05), fg, bg };
    };
    if (batch) return el => measure(el, { strict: true })?.ratio ?? null;
    const el = document.querySelector(selector);
    // Coloured text is the accent under the chroma ceiling (docs/color-system.md, CALM), the
    // accent source or the danger source: such text floors at 3:1 and all other text at 4.5:1.
    const role = name => { const probe = document.createElement('span'); probe.style.color = `var(${name})`; document.body.append(probe); const color = getComputedStyle(probe).color; probe.remove(); return color; };
    const own = getComputedStyle(el, pseudo).color;
    const floor = own === role('--text-link') || own === role('--accent-main') || own === role('--danger-main') ? 3 : 4.5;
    return { ...measure(el), floor };
  };
