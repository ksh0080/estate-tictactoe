"""Run an existing browser test unchanged, with per-process diagnostic evidence."""
import json
import os
import pathlib
import runpy
import sys
import traceback
from urllib.parse import urlsplit
from playwright.sync_api import Browser
from u7_public_qa import DiagnosticCollector, BASE, sha
from u7_diagnostics import classify, blocking

def main():
    target=pathlib.Path(sys.argv[1]).resolve()
    manifest=json.loads(pathlib.Path(os.environ["U7_BASELINE_MANIFEST"]).read_text())
    collector=DiagnosticCollector(BASE,manifest)
    original_context,original_page=Browser.new_context,Browser.new_page
    counter=0
    def attach(context):
        nonlocal counter
        counter+=1
        collector.attach_context(context,f"{target.name}:{counter}")
    def new_context(self,*args,**kwargs):
        ctx=original_context(self,*args,**kwargs);attach(ctx);return ctx
    def new_page(self,*args,**kwargs):
        page=original_page(self,*args,**kwargs);attach(page.context);return page
    Browser.new_context=new_context
    Browser.new_page=new_page
    # Capture executed assertion lines only in the original test source.
    source=target.read_text(encoding="utf-8")
    import ast
    tree=ast.parse(source)
    assertion_lines={n.lineno for n in ast.walk(tree) if isinstance(n,ast.Assert)}
    assertion_lines.update(n.lineno for n in ast.walk(tree) if isinstance(n,ast.Call)
        and isinstance(n.func,ast.Attribute) and n.func.attr.startswith(("to_have","to_be","to_contain")))
    executed=set()
    def trace(frame,event,arg):
        if frame.f_code.co_filename==str(target):
            if event=="line" and frame.f_lineno in assertion_lines: executed.add(frame.f_lineno)
            return trace
        return None
    status=0
    sys.path.insert(0,str(target.parent))
    sys.settrace(trace)
    try: runpy.run_path(str(target),run_name="__main__")
    except SystemExit as exc:
        status=exc.code if isinstance(exc.code,int) else (0 if exc.code is None else 1)
    except BaseException:
        traceback.print_exc();status=1
    finally:
        sys.settrace(None)
        Browser.new_context=original_context;Browser.new_page=original_page
    findings=classify(collector.events,collector.assets,BASE,manifest)
    documents=[e for e in collector.events if e.get("kind")=="response" and e.get("resource_type")=="document"]
    base=urlsplit(BASE)
    wrong=[e for e in documents if (urlsplit(e.get("url","")).netloc!=base.netloc or
           not urlsplit(e.get("url","")).path.startswith(base.path))]
    correct=[e for e in documents if e not in wrong and e.get("status")==200]
    asset_errors=[a for a in collector.assets if a.get("error") and a.get("url") not in
                  {f["url"] for f in findings if f["status"]=="proven-nonblocking-warning"}]
    ok=(status==0 and bool(correct) and bool(executed) and not wrong and not blocking(findings)
        and not asset_errors and not collector.warnings)
    evidence={"test":target.name,"source_sha256":sha(target.read_bytes()),"exit_code":status,
              "contexts":counter,"documents":documents,"out_of_scope_documents":wrong,
              "executed_assertion_lines":sorted(executed),"findings":findings,
              "asset_errors":asset_errors,"diagnostic_warnings":collector.warnings,
              "browser_assets":collector.assets,"result":"PASS" if ok else "FAIL"}
    print("U7_REGRESSION_EVIDENCE "+json.dumps(evidence,ensure_ascii=False,separators=(",",":")),flush=True)
    return 0 if ok else 1

if __name__=="__main__": sys.exit(main())
