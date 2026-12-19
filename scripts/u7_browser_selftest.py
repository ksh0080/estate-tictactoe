"""Real Chromium on loopback, using the production diagnostic collector."""
import json
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from html.parser import HTMLParser
from pathlib import Path
from playwright.sync_api import sync_playwright
from u7_public_qa import DiagnosticCollector, sha
from u7_diagnostics import classify, blocking, gate_allows_next, WARNING

GOOD=b'<!doctype html><html><head><title>U7 fixture</title></head><body><script src="ok.js"></script></body></html>'
BAD=b'<!doctype html><html><head><title>U7 required failure</title></head><body><script src="missing.js"></script></body></html>'
JS=b'window.fixtureReady=true;'

class Icons(HTMLParser):
    def __init__(self): super().__init__();self.icons=[]
    def handle_starttag(self,tag,attrs):
        d=dict(attrs)
        if tag=="link" and "icon" in d.get("rel","").lower().split(): self.icons.append(d.get("href"))

def main():
    # The historical homepage must actually have no explicit icon reference.
    parser=Icons(); parser.feed(Path("index.html").read_text(encoding="utf-8"))
    assert not parser.icons, "Homepage now references an icon; review historical replay"
    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            if self.path=="/project/": body,code,typ=GOOD,200,"text/html"
            elif self.path=="/project/bad/": body,code,typ=BAD,200,"text/html"
            elif self.path=="/project/ok.js": body,code,typ=JS,200,"application/javascript"
            else: body,code,typ=b"not found",404,"text/plain"
            self.send_response(code);self.send_header("Content-Type",typ)
            self.send_header("Content-Length",str(len(body)));self.end_headers();self.wfile.write(body)
        def log_message(self,*args): pass
    server=ThreadingHTTPServer(("127.0.0.1",0),Handler)
    thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
    base=f"http://127.0.0.1:{server.server_port}/project/"
    manifest={"files":{"index.html":{"sha256":sha(GOOD)},"ok.js":{"sha256":sha(JS)},
                       "bad/index.html":{"sha256":sha(BAD)}}}
    try:
        with sync_playwright() as p:
            browser=p.chromium.launch(headless=True,executable_path=p.chromium.executable_path)
            try:
                collector=DiagnosticCollector(base,manifest)
                ctx=browser.new_context();collector.attach_context(ctx,"good");page=ctx.new_page()
                page.goto(base,wait_until="networkidle");page.wait_for_timeout(500)
                assert page.evaluate("window.fixtureReady===true")
                good=classify(collector.events,collector.assets,base,manifest)
                icon=[f for f in good if f["url"].endswith("/favicon.ico")]
                assert icon and all(f["status"]==WARNING for f in icon), ("Default icon request not proven",good)
                assert gate_allows_next(good)
                ctx.close()
                ctx=browser.new_context();collector.attach_context(ctx,"bad");page=ctx.new_page()
                page.goto(base+"bad/",wait_until="networkidle");page.wait_for_timeout(200)
                bad=classify([e for e in collector.events if e.get("context")=="bad"],
                             collector.assets,base,manifest)
                assert not gate_allows_next(bad), "Required script 404 passed the actual gate"
                ctx.close()
                print("U7_BROWSER_SELF_TEST "+json.dumps({"browser":browser.version,"default_icon":icon,
                      "required_failure":bad,"result":"PASS"}),flush=True)
            finally: browser.close()
    finally: server.shutdown();server.server_close();thread.join(timeout=2)

if __name__=="__main__": main()
