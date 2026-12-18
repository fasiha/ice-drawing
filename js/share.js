// The composition lives in the URL fragment, so a link reproduces it and nothing is sent to a server.
//   #z=<base64url(deflate-raw(utf8 text))>   compact form (CompressionStream is in all current browsers)
//   #t=<encodeURIComponent(text)>            plain form, also accepted when reading (hand-editable)

const b64url = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64url = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

async function pipe(bytes, stream) {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
}

export async function encode(text) {
  if (!text) return '';
  if (typeof CompressionStream === 'undefined') return 't=' + encodeURIComponent(text);
  return 'z=' + b64url(await pipe(new TextEncoder().encode(text), new CompressionStream('deflate-raw')));
}

// "&read" after the text selects reading mode (base64url and encodeURIComponent never produce a bare "&").
export const isReading = hash => hash.replace(/^#/, '').split('&').includes('read');

export async function decode(hash) {
  const h = hash.replace(/^#/, '').split('&')[0];
  if (h.startsWith('t=')) return decodeURIComponent(h.slice(2));
  if (h.startsWith('z=')) return new TextDecoder().decode(await pipe(unb64url(h.slice(2)), new DecompressionStream('deflate-raw')));
  return null;
}

// Keep location.hash in step with the text without adding history entries on every keystroke.
export function syncToUrl(getText, getReading, delay = 300) {
  let timer;
  return () => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const h = await encode(getText()) + (getReading() ? '&read' : '');
      history.replaceState(null, '', h ? '#' + h : location.pathname + location.search);
    }, delay);
  };
}
