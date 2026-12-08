#!/usr/bin/env python3
"""Static file server for development, with caching turned off.

`python -m http.server` sends no cache headers at all, so the browser applies
heuristic freshness and happily keeps serving an ES module it fetched minutes
ago. In a project with no build step that is a real trap: the file on disk is
right, the served file is right, and the page still runs the old code.

Production is the opposite — GitHub Pages plus the service worker in sw.js —
so this only ever runs locally.
"""

import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8080


class NoCacheHandler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store, must-revalidate")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        super().end_headers()

    def log_message(self, fmt, *args):
        # Quiet unless something actually failed.
        if not args or not str(args[1]).startswith("2"):
            super().log_message(fmt, *args)


class DevHTTPServer(ThreadingHTTPServer):
    # Python's default TCPServer.request_queue_size is 5, which drops concurrent
    # ES module requests on unbundled no-store page loads.
    request_queue_size = 128


if __name__ == "__main__":
    print(f"serving on http://localhost:{PORT} (no-store)")
    DevHTTPServer(("", PORT), NoCacheHandler).serve_forever()
