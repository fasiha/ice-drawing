// "Loading glyphs N/M" in the top bar (#glyph-progress), for any glyph download we can watch (inline SVGs for the story, bundles
// and SVG files for the browser grid). Shows only after a short delay, so cached or local loads never flash it.
// Counts reset once everything has arrived.

const DELAY = 300;
let done = 0, total = 0, timer = 0, el = null;

function render() {
  el ??= document.getElementById('glyph-progress');
  if (!el) return;
  // On phones the words are hidden by CSS and only N/M shows.
  el.innerHTML = `<span class="words">Loading glyphs </span>${done}/${total}`;
  el.title = `Loading glyphs: ${done} of ${total}`;
  el.hidden = false;
}

// Count n glyphs as waiting on promise p; returns p.
export function track(p, n = 1) {
  if (!n) return p;
  total += n;
  if (el && !el.hidden) render();
  else if (!timer) timer = setTimeout(() => { timer = 0; if (done < total) render(); }, DELAY);
  const finish = () => {
    done += n;
    if (done >= total) { done = total = 0; clearTimeout(timer); timer = 0; if (el) el.hidden = true; }
    else if (el && !el.hidden) render();
  };
  p.then(finish, finish);
  return p;
}
