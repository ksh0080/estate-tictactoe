"""Fail closed until a reviewed candidate has complete readiness evidence."""
import hashlib
import json
import os
import pathlib
import sys
from u7_coverage import load_requirements

def main():
    path=pathlib.Path(__file__).parent/"u7_readiness.json"
    if not path.is_file():
        raise SystemExit("U7READY: EVIDENCE GAP, no reviewed readiness record")
    data=json.loads(path.read_text())
    if not os.environ.get("U7_REVIEWED_SHA") or os.environ.get("U7_REVIEWED_SHA")!=os.environ.get("GITHUB_SHA"):
        raise SystemExit("U7READY: approved SHA does not match execution")
    files=data.get("reviewed_files",{})
    if not files or any(not pathlib.Path(name).is_file() or
            hashlib.sha256(pathlib.Path(name).read_bytes()).hexdigest()!=digest
            for name,digest in files.items()):
        raise SystemExit("U7READY: reviewed file digests differ")
    rows=data.get("checks",[])
    expected={f"U7READY-{n:02}" for n in range(1,13)}
    if len(rows)!=12 or {r.get("id") for r in rows}!=expected or not all(
        r.get("result")=="PASS" and r.get("evidence") for r in rows):
        raise SystemExit("U7READY: incomplete independent readiness evidence")
    req=load_requirements()
    if {x.get("id") for x in req["reviewed_bindings"]}!=set(req["requirements"]):
        raise SystemExit("U7READY: required assertion bindings incomplete")
    print("U7READY: reviewed candidate and evidence present",flush=True)

if __name__=="__main__": main()
