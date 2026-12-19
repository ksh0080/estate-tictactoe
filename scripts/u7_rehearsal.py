"""Serve the preserved Pages artifact locally for a non-public QA rehearsal."""
import hashlib
import json
import os
import pathlib
import subprocess
import tarfile
import tempfile
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit

REPO="ksh0080/estate-tictactoe"
PAGES_RUN="49424604901"
PAGES_SHA="ca67b4ae9318c8fd7ad671fb14cf4641218aa6a4"

def digest(data): return hashlib.sha256(data).hexdigest()

def main():
    with tempfile.TemporaryDirectory(prefix="u7-rehearsal-") as temp:
        root=pathlib.Path(temp)
        subprocess.run(["gh","run","download",PAGES_RUN,"--repo",REPO,"--name","github-pages",
                        "--dir",str(root/"download")],check=True)
        archives=list((root/"download").rglob("artifact.tar"))
        if len(archives)!=1: raise RuntimeError("Expected exactly one preserved Pages archive")
        site=root/"estate-tictactoe"; site.mkdir()
        with tarfile.open(archives[0]) as archive: archive.extractall(site,filter="data")
        # Compare executable product files against the checked-out candidate.
        # Pages may generate assets (for example Jekyll's assets/css/style.css)
        # which do not exist in the checkout. Compare tracked runtime sources;
        # retain generated output in the artifact manifest and validate its HTTP
        # bytes against the artifact during the rehearsal.
        runtime=("index.html","assets","game","settings","dev","developer","guide","guide-menu","tutorial")
        tracked=subprocess.check_output(["git","ls-files","-z","--",*runtime]).decode().split("\0")
        compared=0
        for rel in filter(None,tracked):
            candidate=pathlib.Path(rel)
            deployed=site/candidate
            if not candidate.is_file() or not deployed.is_file():
                raise RuntimeError(f"Tracked runtime asset missing from candidate or Pages artifact {rel}")
            if candidate.read_bytes()!=deployed.read_bytes():
                raise RuntimeError(f"Candidate differs from preserved Pages runtime asset {rel}")
            compared+=1
        if not compared: raise RuntimeError("No tracked runtime files compared")
        files={p.relative_to(site).as_posix():{"sha256":digest(p.read_bytes()),"size":p.stat().st_size}
               for p in site.rglob("*") if p.is_file()}
        manifest={"pages_run_id":int(PAGES_RUN),"pages_head_sha":PAGES_SHA,"files":files,
                  "file_count":len(files),"source":"preserved Pages artifact; local HTTP rehearsal only"}
        (site/"u7-pages-manifest.json").write_text(json.dumps(manifest),encoding="utf-8")
        class Handler(SimpleHTTPRequestHandler):
            def __init__(self,*args,**kwargs): super().__init__(*args,directory=str(root),**kwargs)
            def log_message(self,*args): pass
        server=ThreadingHTTPServer(("127.0.0.1",0),Handler)
        thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
        env=os.environ.copy()
        env.update(U7_PUBLIC_URL=f"http://127.0.0.1:{server.server_port}/estate-tictactoe/",
                   U7_REHEARSAL="1")
        print("U7_LOCAL_REHEARSAL "+json.dumps({"artifact_run":PAGES_RUN,"artifact_sha":PAGES_SHA,
             "candidate_sha":env.get("GITHUB_SHA"),"runtime_files_compared":compared}),flush=True)
        try:
            subprocess.run([os.sys.executable,"scripts/u7_public_qa.py","run","--baseline",str(site),
                            "--evidence",str(root/"evidence")],env=env,check=True)
        finally:
            server.shutdown();server.server_close();thread.join(timeout=2)

if __name__=="__main__": main()
