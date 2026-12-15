"""Resolve reviewed assertion bindings against actual per-process execution evidence."""
import json
from pathlib import Path

def resolve(requirements, regression_rows):
    by_name={r.get("test"):r for r in regression_rows}
    bindings=requirements.get("reviewed_bindings",[])
    by_id={}
    for binding in bindings:
        key=binding.get("id")
        if key in by_id: raise ValueError(f"Duplicate coverage binding {key}")
        by_id[key]=binding
    results=[]
    for key in requirements["requirements"]:
        b=by_id.get(key)
        if not b:
            results.append({"id":key,"result":"EVIDENCE GAP","reason":"No reviewed assertion binding"})
            continue
        row=by_name.get(b.get("test"),{})
        evidence=row.get("evidence") or {}
        lines=set(b.get("lines",[]))
        actual=set(evidence.get("executed_assertion_lines",[]))
        valid=(row.get("result")=="PASS" and evidence.get("result")=="PASS" and bool(lines)
               and lines<=actual and evidence.get("source_sha256")==b.get("source_sha256")
               and bool(b.get("rationale")))
        results.append({"id":key,"result":"PASS" if valid else "EVIDENCE GAP",
                        "evidence":b if valid else None,"reason":None if valid else "Binding not established by execution"})
    return results

def load_requirements():
    return json.loads((Path(__file__).parent/"u7_requirements.json").read_text(encoding="utf-8"))
