// Layout behaviour that CSS can't do alone: draggable splitters, the glyph-browser toggle, the phone tabs,
// and keeping the page above the on-screen keyboard. The layouts themselves are described in composer.css.

const WIDE = matchMedia('(min-width: 1600px)');
const TABS = matchMedia('(max-width: 760px), (max-height: 500px)');  // keep in step with composer.css
const STORE = 'glyph-composer:layout';

const body = document.body, root = document.documentElement;
const $ = id => document.getElementById(id);

function load() {
  try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch { return {}; }
}

export function attachLayout(editor) {
  const state = load();  // {sizes: {"--left": 50, …} in percent, noBrowser}
  state.sizes ??= {};
  const save = () => localStorage.setItem(STORE, JSON.stringify(state));
  for (const [k, v] of Object.entries(state.sizes)) root.style.setProperty(k, v + '%');

  // Which size a splitter controls depends on the layout in force.
  const main = document.querySelector('.layout');
  const target = id => {
    const wide = WIDE.matches && !state.noBrowser;
    if (id === 'split-a') return { name: wide ? '--ed-w' : '--left', axis: 'x', min: 15, max: wide ? 40 : 75 };
    return wide ? { name: '--br-w', axis: 'x', min: 15, max: 45, fromEnd: true }
      : { name: '--ed-h', axis: 'y', min: 12, max: 80 };
  };
  const orient = () => {
    for (const id of ['split-a', 'split-b'])
      $(id).setAttribute('aria-orientation', target(id).axis === 'x' ? 'vertical' : 'horizontal');
  };

  for (const id of ['split-a', 'split-b']) {
    const el = $(id);
    const current = t => {
      const a = main.getBoundingClientRect(), b = el.getBoundingClientRect();
      const f = t.axis === 'x' ? (b.left - a.left) / a.width : (b.top - a.top) / a.height;
      return 100 * (t.fromEnd ? 1 - f : f);
    };
    const set = (t, pct) => {
      const v = Math.min(t.max, Math.max(t.min, pct));
      state.sizes[t.name] = +v.toFixed(2);
      root.style.setProperty(t.name, v + '%');
    };
    el.addEventListener('pointerdown', e => {
      if (e.button) return;
      e.preventDefault(); el.setPointerCapture(e.pointerId); el.classList.add('dragging');
    });
    el.addEventListener('pointermove', e => {
      if (!el.hasPointerCapture(e.pointerId)) return;
      const t = target(id), r = main.getBoundingClientRect();
      const f = t.axis === 'x' ? (e.clientX - r.left) / r.width : (e.clientY - r.top) / r.height;
      set(t, 100 * (t.fromEnd ? 1 - f : f));
    });
    el.addEventListener('lostpointercapture', () => { el.classList.remove('dragging'); save(); });
    el.addEventListener('dblclick', () => {
      const t = target(id); delete state.sizes[t.name]; root.style.removeProperty(t.name); save();
    });
    el.addEventListener('keydown', e => {
      const t = target(id);
      const d = { x: { ArrowLeft: -2, ArrowRight: 2 }, y: { ArrowUp: -2, ArrowDown: 2 } }[t.axis][e.key];
      if (!d) return;
      e.preventDefault(); set(t, current(t) + (t.fromEnd ? -d : d)); save();
    });
  }

  const showBrowser = on => {
    state.noBrowser = !on;
    body.classList.toggle('no-browser', !on);
    $('btn-browser').textContent = on ? 'Hide glyphs' : 'Show glyphs';
    orient();
  };
  showBrowser(!state.noBrowser);
  $('btn-browser').addEventListener('click', () => { showBrowser(state.noBrowser); save(); });
  WIDE.addEventListener('change', orient);

  // Phones: the glyph panel takes the editor's place, like an emoji keyboard.
  const pick = on => {
    body.classList.toggle('picking', on);
    $('tab-text').setAttribute('aria-pressed', !on);
    $('tab-glyphs').setAttribute('aria-pressed', on);
  };
  pick(false);
  $('tab-text').addEventListener('click', () => { pick(false); editor.focus(); });
  $('tab-glyphs').addEventListener('click', () => { editor.blur(); pick(true); });

  // iOS overlays its keyboard on the page instead of resizing it, so follow the visual viewport.
  const vv = window.visualViewport;
  if (vv) {
    const fit = () => {
      if (Math.abs(vv.scale - 1) > 0.01) return;  // pinch-zoomed: leave the layout alone
      root.style.setProperty('--vvh', `${vv.height}px`);
      root.style.setProperty('--vvt', `${vv.offsetTop}px`);
    };
    vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); fit();
  }
}

export const isTabbed = () => TABS.matches;

// Focusing the editor on a touch screen opens the keyboard over the glyphs being picked.
export const keepsFocusOnPick = () => !TABS.matches && !matchMedia('(pointer: coarse)').matches;
