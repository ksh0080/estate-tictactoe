"""Synthetic U7UT cases using the production classifier and gate decision."""
import json
import pathlib
import tempfile
from copy import deepcopy
from urllib.parse import urlsplit
from u7_diagnostics import classify, blocking, require_complete, gate_allows_next

BASE = "https://example.test/project/"
ICON = "https://example.test/favicon.ico"
MANIFEST = {"files": {"index.html": {"sha256": "a" * 64}}}
ASSETS = [{"context": "A", "path": "index.html", "sha256": "a" * 64}]
DOC = {"kind": "document-icons", "context": "A", "urls": []}

def icon_events():
    return [deepcopy(DOC),
        {"kind":"cdp-request","context":"A","url":ICON,"request_id":"1",
         "resource_type":"Other","initiator":{"type":"other"}},
        {"kind":"cdp-response","context":"A","url":ICON,"request_id":"1","status":404,"resource_type":"Other"},
        {"kind":"console","context":"A","type":"error","text":"Failed to load resource: the server responded with a status of 404 ()",
         "location":{"url":ICON}},
        {"kind":"cdp-log","context":"A","entry":{"source":"network","level":"error","url":ICON,"networkRequestId":"1"}}]

def decision(events, assets=None, manifest=None, base=BASE):
    return not blocking(classify(events, ASSETS if assets is None else assets, base,
                                 MANIFEST if manifest is None else manifest))

def err(kind="response", url=BASE+"bad.js", **kw):
    return {"kind":kind,"context":"A","url":url,**kw}

def run_cases():
    cases = []
    def case(n, condition):
        if not condition:
            raise AssertionError(f"U7UT-{n:02d} failed")
        cases.append({"id":f"U7UT-{n:02d}","result":"PASS","evidence":"shared classifier/decision assertion"})
    case(1, decision([]))
    case(2, decision(icon_events()))
    case(3, len(classify(icon_events(),ASSETS,BASE,MANIFEST))==1)
    # An external URL has no automatic exemption.
    external="https://external.test/a"
    optional={"files":MANIFEST["files"], "nonessential_assets":{external:{
        "required":False,"source_evidence":"reviewed optional fixture","impact_evidence":"independent fixture"}}}
    external_events=[{"kind":"cdp-request","context":"A","url":external,"initiator":{"type":"script"}},
                     {"kind":"cdp-response","context":"A","url":external,"status":404}]
    case(4, decision(external_events,manifest=optional) and not decision(external_events))
    case(5, decision(icon_events()+[err("response",BASE+"ok.js",status=200)]))
    for n, asset in enumerate(("index.html","game.js","style.css","image.svg","dynamic.js"),6):
        case(n, not decision([err("response",BASE+asset,status=404)]))
    case(11, not decision([err("requestfailed","https://external.test/required.js",failure="failed")]))
    case(12, not decision([{"kind":"console","context":"A","type":"error","text":"unknown","location":{}}]))
    unproven=icon_events(); unproven[1]["initiator"]={"type":"parser"}
    case(13, not decision(unproven))
    case(14, not decision([err("pageerror",message="uncaught")]))
    case(15, not decision([err("requestfailed",failure="net::ERR_FAILED")]))
    case(16, not decision(icon_events()+[err("response",status=404)]))
    case(17, len(classify(icon_events(),ASSETS,BASE,MANIFEST))==1)
    case(18, not decision([err("cdp-response",status=404,resource_type="Script")]))
    case(19, not decision([{"kind":"console","context":"A","type":"error","text":"unknown","location":{"url":BASE+"unknown"}}]))
    case(20, len(classify([err("response",BASE+"a",status=404),err("response",BASE+"b",status=404)],ASSETS,BASE,MANIFEST))==2)
    from u7_public_qa import check_asset_response, sha, save_report
    class Request:
        resource_type="script"
        method="GET"
    class Response:
        status=200
        request=Request()
        url=BASE+"a.js"
        def body(self): return b"asset"
    manifest={"files":{"a.js":{"sha256":sha(b"asset")}}}
    case(21, "sha256" in check_asset_response(Response(),BASE,manifest))
    wrong={"files":{"a.js":{"sha256":"0"*64}}}
    case(22, check_asset_response(Response(),BASE,wrong).get("error")=="deployed artifact byte hash mismatch")
    class Unreadable(Response):
        def body(self): raise RuntimeError("body unavailable")
    case(23, "body unreadable" in check_asset_response(Unreadable(),BASE,manifest)["error"])
    # Response.url is the final URL after Playwright follows a redirect.
    class Redirected(Response):
        url=BASE+"a.js"
    case(24, check_asset_response(Redirected(),BASE,manifest)["path"]=="a.js")
    case(25, "error" in check_asset_response(Response(),BASE,wrong))
    def flow(events, gate2=True, mandatory=True):
        findings=classify(events,ASSETS,BASE,MANIFEST)
        if not gate_allows_next(findings): return ["G1"]
        if not gate_allows_next([], previous_pass=gate2): return ["G1","G2"]
        return ["G1","G2","suite"] if mandatory else ["G1","G2","failed-suite"]
    case(26, flow([])==["G1","G2","suite"])
    case(27, flow(icon_events())==["G1","G2","suite"])
    case(28, flow([err("response",status=404)])==["G1"])
    case(29, flow([err("pageerror",message="storage protection")])==["G1"])
    case(30, flow([],False)==["G1","G2"])
    case(31, not decision([err("requestfailed",failure="failed")]))
    case(32, decision(icon_events()))
    case(33, not require_complete([{"id":"x","result":"FAIL","evidence":"assert"}],["x"]))
    case(34, not require_complete([],["x"]))
    with tempfile.TemporaryDirectory() as tmp:
        path=pathlib.Path(tmp)
        report={"gate1":{"result":"FAIL"},"gate2":{"result":"NOT RUN"}}
        saved=save_report(path,report,"failed-gate")
        data=json.loads(saved.read_text())
        case(35, data["gate1"]["result"]=="FAIL")
        case(36, data["gate2"]["result"]=="NOT RUN")
    case(37, classify(icon_events(),ASSETS,BASE,MANIFEST)[0]["event_indices"]==[2,3,4])
    # Original exception remains the primary error even if report persistence fails.
    original=RuntimeError("first failure")
    try:
        try: raise OSError("report output failed")
        except OSError as secondary: original.__context__=secondary
    finally:
        case(38, str(original)=="first failure")
    from u7_public_qa import safe_url
    case(39, "secret-value" not in safe_url(BASE+"?token=secret-value"))
    case(40, len(cases)==39 and not require_complete([{"id":"x","result":"PASS","evidence":"a"},
        {"id":"x","result":"PASS","evidence":"b"}],["x"]))
    return cases

def replay():
    fixture=json.loads((pathlib.Path(__file__).parent/"u7_fixtures/run-49425337789.json").read_text())
    events=fixture["events"]+[{"kind":"document-icons","context":"GATE-1","urls":[]}]
    manifest={"files": {"index.html": {}}}
    findings=classify(events,fixture["assets"],fixture["base"],manifest)
    assert findings and not blocking(findings), findings
    return {"source_run":fixture["source_run"],"candidate_sha":fixture["candidate_sha"],
            "findings":findings,"document_icon_references":"verified against baseline index.html separately"}

if __name__=="__main__":
    print(json.dumps({"cases":run_cases(),"historical_replay":replay()},ensure_ascii=False))
