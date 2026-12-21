#!/usr/bin/env python3
"""Serve the app locally roughly as GitHub Pages does, to test loading speed (with DevTools throttling).

- Builds the SVG bundles first (scripts/bundle_svgs.py --pages), as the Pages workflow does.
- Gzips text responses (HTML, JS, CSS, JSON, JSONL, SVG) when the browser accepts it, like Pages' CDN.
- Sends Cache-Control: max-age=600 plus ETag/Last-Modified, like Pages, so reloads revalidate after 10 minutes.
- Hides gitignored files (e.g. sources/nounproject), which a Pages deploy doesn't have.

Usage: python3 scripts/serve_pages.py [port] [--kbps N]
  port defaults to 8001, so it can run beside http.server on 8000.
  --kbps N delays each response as if it came over an N kbit/s link (plus 150 ms latency), to simulate a slow
  network for tools without DevTools throttling. Requests run in parallel, so it's optimistic for many files.
Stop it, then run `python3 scripts/bundle_svgs.py --clean` to go back to plain file-by-file loading.
"""
import gzip, hashlib, mimetypes, subprocess, sys, time
from email.utils import formatdate
from functools import lru_cache
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

KBPS = 0
ROOT = Path(__file__).resolve().parent.parent
GZIP_TYPES = ("text/", "application/javascript", "application/json", "image/svg+xml")
mimetypes.add_type("application/json", ".jsonl")
mimetypes.add_type("text/javascript", ".js")


@lru_cache(maxsize=None)
def ignored(rel):
    return subprocess.run(["git", "check-ignore", "-q", rel], cwd=ROOT).returncode == 0


@lru_cache(maxsize=4096)
def gz(path, mtime):
    return gzip.compress(Path(path).read_bytes(), 6)


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=str(ROOT), **k)

    def send_head(self):
        path = Path(self.translate_path(self.path))
        if path.is_dir(): path = path / "index.html"
        rel = path.relative_to(ROOT).as_posix() if path.is_relative_to(ROOT) else ""
        generated = rel.startswith("bundles/") or rel == "data/bundles.json"
        if not path.is_file() or rel.startswith(".git") or (ignored(rel) and not generated):
            self.send_error(404); return None
        st = path.stat()
        etag = '"%s"' % hashlib.md5(f"{st.st_mtime_ns}-{st.st_size}".encode()).hexdigest()
        ctype = self.guess_type(str(path))
        if self.headers.get("If-None-Match") == etag:
            self.send_response(304); self.send_header("ETag", etag)
            self.send_header("Cache-Control", "max-age=600"); self.end_headers(); return None
        body = path.read_bytes()
        zipped = ctype.startswith(GZIP_TYPES) and "gzip" in self.headers.get("Accept-Encoding", "")
        if zipped: body = gz(str(path), st.st_mtime_ns)
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        if zipped: self.send_header("Content-Encoding", "gzip"); self.send_header("Vary", "Accept-Encoding")
        self.send_header("Cache-Control", "max-age=600")
        self.send_header("ETag", etag)
        self.send_header("Last-Modified", formatdate(st.st_mtime, usegmt=True))
        if KBPS: time.sleep(0.15 + len(body) * 8 / (KBPS * 1000))
        self.end_headers()
        from io import BytesIO
        return BytesIO(body)


if __name__ == "__main__":
    args = sys.argv[1:]
    KBPS = float(args.pop(args.index("--kbps") + 1)) if "--kbps" in args else 0
    if "--kbps" in args: args.remove("--kbps")
    port = int(args[0]) if args else 8001
    subprocess.run([sys.executable, str(ROOT / "scripts/bundle_svgs.py"), "--pages"], check=True)
    print(f"Serving like GitHub Pages at http://localhost:{port}/")
    ThreadingHTTPServer(("", port), Handler).serve_forever()
