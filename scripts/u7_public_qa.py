from __future__ import annotations
import argparse, base64, hashlib, json, os, pathlib, re, subprocess, sys, tarfile, time, urllib.parse, urllib.request, zipfile
from playwright.sync_api import sync_playwright
from u7_diagnostics import classify, blocking, require_complete, gate_allows_next
from u7_coverage import resolve as resolve_coverage, load_requirements

REPO = os.getenv('GITHUB_REPOSITORY', 'ksh0080/estate-tictactoe')
BASE = os.getenv('U7_PUBLIC_URL', 'https://ksh0080.github.io/estate-tictactoe/').rstrip('/') + '/'
EXPECTED_REF = 'refs/heads/main'
TESTS = [
    'developer_mode_browser.py', 'fix03_browser.py', 'game_focus_browser.py',
    'gp23_browser.py', 'gp7_confirmation_browser.py', 'gp7_document_return_browser.py',
    'gp7_r4_browser.py', 'gp7_selection_browser.py', 'gp8_browser.py',
    'ms4_review_browser.py', 'player_experience_browser.py', 'rulebook_browser.py',
    'system_documents_browser.py', 'tutorial_browser.py', 'ux11_browser.py',
    'ux1215_browser.py', 'view04_r1_browser.py', 'view07_browser.py',
    'view08_browser.py', 'view09_browser.py'
]
VIEWPORTS = [
    ('normal-portrait', False, 'portrait', 390, 844),
    ('normal-landscape', False, 'landscape', 844, 390),
    ('normal-desktop', False, 'desktop', 1366, 768),
    ('developer-portrait', True, 'portrait', 390, 844),
    ('developer-landscape', True, 'landscape', 844, 390),
    ('developer-desktop', True, 'desktop', 1366, 768),
    ('normal-pc-boundary', False, 'desktop', 1280, 540),
    ('developer-pc-boundary', True, 'desktop', 1280, 540),
]
LINES = [(0, 1, 2), (3, 4, 5), (6, 7, 8), (0, 3, 6), (1, 4, 7), (2, 5, 8), (0, 4, 8), (2, 4, 6)]

def sha(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()

def safe_url(url):
    p=urllib.parse.urlsplit(url)
    query=urllib.parse.parse_qsl(p.query,keep_blank_values=True)
    query=urllib.parse.urlencode([(k,'[REDACTED]') for k,v in query])
    return urllib.parse.urlunsplit((p.scheme,p.netloc.rsplit('@',1)[-1],p.path,query,''))

def redact(value):
    if isinstance(value,dict):
        return {k:('[REDACTED]' if re.search(r'authorization|cookie|password|secret|token|api.?key',str(k),re.I)
                   else redact(v)) for k,v in value.items()}
    if isinstance(value,list): return [redact(v) for v in value]
    if isinstance(value,str):
        value=re.sub(r'https?://[^\s\"\'<>]+',lambda m:safe_url(m.group()),value)
        value=re.sub(r'(?i)\b(bearer\s+)[^\s,;]+',r'\1[REDACTED]',value)
        value=re.sub(r'(?i)((?:token|password|secret|api.?key|authorization)\s*[:=]\s*)[^\s,;]+',r'\1[REDACTED]',value)
    return value

def api_get(url: str) -> dict:
    token = os.environ.get('GH_TOKEN') or os.environ.get('GITHUB_TOKEN')
    headers = {'Accept': 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28'}
    if token:
        headers['Authorization'] = 'Bearer ' + token
    req = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(req, timeout=30) as res:
        return json.loads(res.read())

def baseline(args):
    if os.getenv('GITHUB_REF') != EXPECTED_REF:
        raise RuntimeError(f"Manual QA must run on default branch main; got {os.getenv('GITHUB_REF')!r}")
    sha_expected = os.environ.get('GITHUB_SHA', '')
    if args.sha != sha_expected:
        raise RuntimeError('Requested baseline SHA differs from this run SHA')
    if not sha_expected:
        raise RuntimeError('GITHUB_SHA is unavailable')
    deadline = time.time() + 600
    selected = None
    while time.time() < deadline:
        data = api_get(f'https://api.github.com/repos/{REPO}/actions/runs?branch=main&per_page=100')
        matches = [r for r in data.get('workflow_runs', [])
                   if r.get('name') == 'pages build and deployment' and r.get('head_sha') == sha_expected]
        matches.sort(key=lambda r: r.get('run_number', 0), reverse=True)
        if matches:
            selected = matches[0]
            if selected.get('status') == 'completed':
                break
        time.sleep(20)
    if not selected or selected.get('status') != 'completed' or selected.get('conclusion') != 'success':
        raise RuntimeError(f'No successful Pages deployment for this exact main SHA within 10 minutes: {selected}')
    run_id = int(selected['id'])
    artifacts = api_get(f'https://api.github.com/repos/{REPO}/actions/runs/{run_id}/artifacts').get('artifacts', [])
    matching = [a for a in artifacts if a.get('name')=='github-pages' and not a.get('expired')]
    if len(matching)!=1:
        raise RuntimeError(f'Expected one unexpired github-pages artifact for Pages run {run_id}; found {len(matching)}')
    artifact_meta=matching[0]
    dest = pathlib.Path(args.dest).resolve()
    dest.mkdir(parents=True, exist_ok=True)
    subprocess.run(['gh', 'run', 'download', str(run_id), '--repo', REPO, '--name', 'github-pages', '--dir', str(dest)], check=True)
    archives = list(dest.rglob('artifact.tar'))
    if len(archives) != 1:
        raise RuntimeError(f'Expected one github-pages artifact.tar, found {archives}')
    out = pathlib.Path(args.output).resolve()
    out.mkdir(parents=True, exist_ok=True)
    with tarfile.open(archives[0], 'r:*') as tf:
        tf.extractall(out, filter='data')
    files = {}
    for p in out.rglob('*'):
        if p.is_file():
            rel = p.relative_to(out).as_posix()
            files[rel] = {'sha256': sha(p.read_bytes()), 'size': p.stat().st_size}
    if 'index.html' not in files or not any(k.startswith('assets/') for k in files):
        raise RuntimeError('Pages artifact is missing the root page or core assets')
    manifest = {'pages_run_id': run_id, 'pages_run_number': selected.get('run_number'),
                'pages_head_sha': selected['head_sha'], 'artifact_name': 'github-pages',
                'artifact_id':artifact_meta.get('id'),'artifact_size_bytes':artifact_meta.get('size_in_bytes'),
                'artifact_digest':artifact_meta.get('digest'),'files': files, 'file_count': len(files)}
    (out / 'u7-pages-manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding='utf-8')
    print('U7_BASELINE ' + json.dumps({'pages_run_id': run_id, 'pages_run_number': selected.get('run_number'),
          'pages_head_sha': selected['head_sha'], 'artifact_id':artifact_meta.get('id'),
          'artifact_size_bytes':artifact_meta.get('size_in_bytes'),'artifact_digest':artifact_meta.get('digest'),
          'file_count': len(files),'manifest_sha256': sha((out / 'u7-pages-manifest.json').read_bytes())}, ensure_ascii=False))

def check_asset_response(response, base, manifest):
    url = response.url
    u = urllib.parse.urlparse(url)
    b = urllib.parse.urlparse(base)
    if u.netloc != b.netloc:
        return None
    prefix = b.path
    path = urllib.parse.unquote(u.path)
    if path == prefix or path == prefix.rstrip('/'):
        rel = 'index.html'
    elif path.startswith(prefix):
        rel = path[len(prefix):].lstrip('/') or 'index.html'
        if rel.endswith('/'): rel += 'index.html'
    else:
        return {'url': url, 'error': 'same-origin path outside published project root'}
    expected = manifest['files'].get(rel)
    if expected is None:
        return {'url': url, 'path': rel, 'error': 'loaded same-origin asset missing from Pages artifact'}
    try:
        body = response.body()
    except Exception as e:
        return {'url': url, 'path': rel, 'error': f'body unreadable: {e}'}
    actual = sha(body)
    if actual != expected['sha256']:
        return {'url': url, 'path': rel, 'error': 'deployed artifact byte hash mismatch', 'expected': expected['sha256'], 'actual': actual}
    return {'url': url, 'path': rel, 'sha256': actual, 'status': response.status}

class DiagnosticCollector:
    """Collect page, context and Chromium network evidence before navigation."""
    def __init__(self, base, manifest):
        self.base=base; self.manifest=manifest; self.events=[]; self.assets=[]
        self.warnings=[]; self._pages=set(); self._cdp=[]; self.pages=[]

    def add(self, kind, **data):
        item={'time_utc':time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime()),'kind':kind,**redact(data)}
        self.events.append(item)

    def attach_context(self, context, label):
        context.on('page',lambda page:self.attach_page(page,label))
        for page in context.pages: self.attach_page(page,label)

    def attach_page(self, page, label):
        key=id(page)
        if key in self._pages: return
        self._pages.add(key)
        self.pages.append(page)
        self.add('page-created',context=label,url=safe_url(page.url))
        page.on('request',lambda r:self.add('request',context=label,url=safe_url(r.url),method=r.method,
                  resource_type=r.resource_type,frame_url=(safe_url(r.frame.url) if r.frame else None),
                  redirected_from=(safe_url(r.redirected_from.url) if r.redirected_from else None)))
        page.on('requestfailed',lambda r:self.add('requestfailed',context=label,url=safe_url(r.url),method=r.method,
                  resource_type=r.resource_type,frame_url=(safe_url(r.frame.url) if r.frame else None),failure=r.failure))
        page.on('response',lambda r:self._response(r,label))
        page.on('console',lambda m:self.add('console',context=label,type=m.type,text=m.text,
            location={**m.location,'url':safe_url(m.location.get('url',''))} if m.location else None))
        page.on('pageerror',lambda e:self.add('pageerror',context=label,message=str(e),stack=getattr(e,'stack',None)))
        page.on('popup',lambda p:self.add('popup',context=label,url=safe_url(p.url)))
        def record_icons():
            try:
                urls=page.locator('link[rel~="icon" i]').evaluate_all('(els)=>els.map(e=>e.href)')
                self.add('document-icons',context=label,url=safe_url(page.url),urls=[safe_url(u) for u in urls])
            except Exception as exc:
                self.warnings.append({'context':label,'warning':'icon reference evidence unavailable','error':repr(exc)})
        page.on('domcontentloaded', lambda:record_icons())
        try:
            session=page.context.new_cdp_session(page)
            session.on('Network.requestWillBeSent',lambda e:self.add('cdp-request',context=label,
                request_id=e.get('requestId'),url=safe_url(e.get('request',{}).get('url','')),
                resource_type=e.get('type'),initiator=e.get('initiator'),
                redirect_response=({'url':safe_url(e.get('redirectResponse',{}).get('url','')),
                  'status':e.get('redirectResponse',{}).get('status'),
                  'mime_type':e.get('redirectResponse',{}).get('mimeType')} if e.get('redirectResponse') else None)))
            session.on('Network.responseReceived',lambda e:self.add('cdp-response',context=label,
                request_id=e.get('requestId'),url=safe_url(e.get('response',{}).get('url','')),
                status=e.get('response',{}).get('status'),mime_type=e.get('response',{}).get('mimeType'),
                from_disk_cache=e.get('response',{}).get('fromDiskCache'),
                from_service_worker=e.get('response',{}).get('fromServiceWorker'),resource_type=e.get('type')))
            session.on('Network.loadingFailed',lambda e:self.add('cdp-loading-failed',context=label,
                request_id=e.get('requestId'),error=e.get('errorText'),blocked_reason=e.get('blockedReason'),
                canceled=e.get('canceled')))
            session.on('Log.entryAdded',lambda e:self.add('cdp-log',context=label,entry=e.get('entry')))
            session.send('Network.enable'); session.send('Log.enable')
            self._cdp.append(session)
        except Exception as e:
            self.warnings.append({'context':label,'warning':'CDP unavailable','error':repr(e)})

    def _response(self,response,label):
        req=response.request
        item={'context':label,'url':safe_url(response.url),'status':response.status,'resource_type':req.resource_type,
              'method':req.method,'frame_url':(req.frame.url if req.frame else None),
              'redirected_from':(safe_url(req.redirected_from.url) if req.redirected_from else None)}
        self.add('response',**item)
        if urllib.parse.urlparse(response.url).netloc==urllib.parse.urlparse(self.base).netloc:
            checked=check_asset_response(response,self.base,self.manifest)
            if checked is not None:
                checked=redact(checked)
                checked.update({'context':label,'resource_type':req.resource_type,'method':req.method})
                self.assets.append(checked)

    def snapshot(self,start=0):
        return {'events':self.events[start:],'browser_assets':self.assets,'diagnostic_warnings':self.warnings}

    def page_count(self): return len(self._pages)

def gate_findings(events):
    return {
        'console_or_page_errors':[x for x in events if x['kind']=='pageerror' or
            (x['kind']=='console' and x.get('type')=='error')],
        'http_errors':[x for x in events if x['kind']=='response' and x.get('status',0)>=400],
        'request_failures':[x for x in events if x['kind'] in ('requestfailed','cdp-loading-failed')]
    }

CURRENT_DIAGNOSTICS=None

def save_report(evidence,report,stage=None):
    evidence.mkdir(parents=True,exist_ok=True)
    report['last_checkpoint']=stage or report.get('last_checkpoint','initialized')
    path=evidence/'u7-public-qa-report.json'
    path.write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
    print('U7_QA_CHECKPOINT '+json.dumps({'stage':report['last_checkpoint'],'path':str(path),
          'sha256':sha(path.read_bytes())},ensure_ascii=False),flush=True)
    return path

def error_record(exc):
    return redact({'type':type(exc).__name__,'message':str(exc),'repr':repr(exc)})

def start_game(page, developer=False, view='portrait'):
    if developer:
        page.goto(urllib.parse.urljoin(BASE, 'settings/'), wait_until='networkidle')
        page.locator('#launchDeveloper').click()
        page.locator('#developerCode').fill('DMTEST')
        page.locator('#developerAccessForm [type=submit]').click()
        page.locator('#startTest').wait_for(state='visible')
        page.locator('#startTest').click()
        page.locator(f'label:has(input[value="{view}"])').click()
        page.locator('#viewForm button[type=submit]').click()
    else:
        page.goto(BASE, wait_until='networkidle')
        page.locator('#continueGame').wait_for(state='visible')
        if not page.locator('#continueGame').is_disabled():
            raise RuntimeError('Unexpected saved game in a fresh context; refusing to overwrite it')
        page.locator('#start').click()
        page.locator('a[href="game/?new=1"]').click()
    page.locator('#play').wait_for(state='visible')
    page.locator('#report').wait_for(state='visible', timeout=15000)
    return page

def empty_home(context):
    page = context.new_page()
    page.goto(BASE, wait_until='networkidle')
    page.locator('#home').wait_for(state='visible')
    assert page.evaluate("!Object.keys(localStorage).some(k => k.startsWith('estate-tictactoe.play.'))"), 'Unexpected game save in a fresh context'
    assert page.locator('#continueGame').is_disabled(), 'Continue is enabled in a fresh context'
    return page

def gate1_and_assets(browser, baseline, evidence, diagnostics):
    checks=[]
    context=browser.new_context(viewport={'width':390,'height':844}, is_mobile=True, has_touch=True, service_workers='allow')
    state=context.storage_state()
    if state.get('cookies') or state.get('origins'):
        raise RuntimeError('Fresh browser context was not empty before public navigation')
    event_start=len(diagnostics.events)
    diagnostics.attach_context(context,'GATE-1')
    page=context.new_page()
    # Hash every file from the actual Pages artifact against public HTTP bytes before any game entry.
    public_asset_checks=[]
    for rel, expected in sorted(baseline['files'].items()):
        url=urllib.parse.urljoin(BASE, urllib.parse.quote(rel, safe='/()'))
        asset=context.request.get(url, timeout=30000, headers={'Accept-Encoding':'identity'})
        actual=sha(asset.body()) if asset.status==200 else None
        item={'path':rel,'status':asset.status,'expected_sha256':expected['sha256'],'actual_sha256':actual}
        public_asset_checks.append(item)
        (evidence/'public-asset-hashes.partial.json').write_text(json.dumps(public_asset_checks,ensure_ascii=False,indent=2),encoding='utf-8')
        if asset.status!=200 or actual!=expected['sha256']:
            raise RuntimeError('Public asset differs from the exact Pages artifact before game entry: '+json.dumps(item))
    response=page.goto(BASE, wait_until='networkidle', timeout=45000)
    if not response or response.status != 200:
        raise RuntimeError(f'Public root failed before game entry: {response.status if response else None}')
    if urllib.parse.urlparse(page.url).path.rstrip('/') != urllib.parse.urlparse(BASE).path.rstrip('/'):
        raise RuntimeError('Public root redirected outside the official project URL')
    page.locator('#home').wait_for(state='visible')
    assert page.evaluate("!Object.keys(localStorage).some(k => k.startsWith('estate-tictactoe.play.'))"), 'Unexpected save exists in fresh public context'
    assert page.locator('#continueGame').is_disabled(), 'Continue is enabled before any test save'
    (evidence/'public-asset-hashes.json').write_text(json.dumps(public_asset_checks,ensure_ascii=False,indent=2),encoding='utf-8')
    service_worker_count=page.evaluate('async () => (await navigator.serviceWorker.getRegistrations()).length')
    diag=diagnostics.snapshot(event_start)
    page_events=diag['events']
    findings=classify(page_events,diag['browser_assets'],BASE,baseline)
    (evidence/'gate1-diagnostics.json').write_text(json.dumps(diag,ensure_ascii=False,indent=2),encoding='utf-8')
    if not gate_allows_next(findings):
        page.screenshot(path=str(evidence/'gate1-home-failure.png'),full_page=True)
        raise RuntimeError('GATE-1 browser diagnostics require triage: '+json.dumps(findings,ensure_ascii=False))
    asset_results=[x for x in diag['browser_assets'] if x.get('context')=='GATE-1']
    allowed_urls={f['url'] for f in findings if f['status']=='proven-nonblocking-warning'}
    failures=[x for x in asset_results if 'error' in x and x.get('url') not in allowed_urls]
    if failures:
        raise RuntimeError('Browser-loaded home assets do not match deployed Pages artifact: '+json.dumps(failures[:10]))
    if not any(x['path']=='index.html' for x in asset_results):
        raise RuntimeError('Browser did not provide the root document response for hash comparison')
    page.screenshot(path=str(evidence/'gate1-home.png'))
    checks.append({'gate':'GATE-1','result':'PASS','fresh_context_initial_state':'empty','root_status':response.status,
                   'browser_loaded_same_origin_asset_count':len(asset_results),'all_pages_artifact_assets_compared':len(public_asset_checks),
                   'all_artifact_assets_match':True,'service_worker_count':service_worker_count,
                   'diagnostics':diag,'classified_findings':findings})
    context.close()
    return checks

def save_state(page, mode):
    key=f'estate-tictactoe.play.{mode}'
    return page.evaluate('(key)=>localStorage.getItem(key)', key)

def start_normal_home(page):
    page.goto(BASE, wait_until='networkidle')
    assert page.locator('#continueGame').is_disabled()
    page.locator('#start').click()
    page.locator('a[href="game/?new=1"]').click()
    page.locator('#report').wait_for(state='visible')
    page.locator('#confirmReport').click()
    page.locator('#gameSaveStatus').wait_for(state='visible')

def start_developer_home(page, view='desktop'):
    page.goto(urllib.parse.urljoin(BASE,'settings/'), wait_until='networkidle')
    page.locator('#launchDeveloper').click()
    page.locator('#developerCode').fill('DMTEST')
    page.locator('#developerAccessForm [type=submit]').click()
    page.locator('#startTest').wait_for(state='visible')
    page.locator('#startTest').click()
    page.locator(f'label:has(input[value="{view}"])').click()
    page.locator('#viewForm button[type=submit]').click()
    page.locator('#report').wait_for(state='visible')
    page.locator('#confirmReport').click()

def gate2(browser, evidence):
    a=browser.new_context(viewport={'width':390,'height':844}, is_mobile=True, has_touch=True)
    b=browser.new_context(viewport={'width':390,'height':844}, is_mobile=True, has_touch=True)
    for ctx,label in ((a,'GATE-2-A'),(b,'GATE-2-B')):
        if any(ctx.storage_state().values()):
            raise RuntimeError('Nonempty fresh context; refusing game entry')
        if CURRENT_DIAGNOSTICS: CURRENT_DIAGNOSTICS.attach_context(ctx,label)
    pa=empty_home(a); pb=empty_home(b)
    if CURRENT_DIAGNOSTICS:
        for label in ('GATE-2-A','GATE-2-B'):
            snap=CURRENT_DIAGNOSTICS.snapshot()
            findings=classify([e for e in snap['events'] if e.get('context')==label],
                              snap['browser_assets'],BASE,CURRENT_DIAGNOSTICS.manifest)
            assets=[x for x in snap['browser_assets'] if x.get('context')==label]
            if not gate_allows_next(findings) or not any(x.get('path')=='index.html' and x.get('sha256') for x in assets):
                raise RuntimeError('Fresh context GATE-1 evidence failed: '+label)
    start_normal_home(pa)
    raw_a=save_state(pa,'normal')
    if not raw_a: raise RuntimeError('Context A did not create a normal-mode test save')
    if not pb.locator('#continueGame').is_disabled() or save_state(pb,'normal') is not None:
        raise RuntimeError('Context A save leaked into B')
    start_normal_home(pb)
    raw_b=save_state(pb,'normal')
    if not raw_b or save_state(pa,'normal')!=raw_a:
        raise RuntimeError('Context B save changed A or was not created')
    def buy(page,index):
        page.locator(f'[data-tile="{index}"]').click()
        page.locator('[data-quick-action="buy"]').click()
        page.locator('[data-quick-confirm]').click()
        page.wait_for_function('i=>Game.board[i].owner===1',arg=index)
    buy(pa,4)
    updated_a=save_state(pa,'normal')
    if updated_a==raw_a or save_state(pb,'normal')!=raw_b:
        raise RuntimeError('A update failed or leaked to B')
    buy(pb,0)
    updated_b=save_state(pb,'normal')
    if updated_b==raw_b or save_state(pa,'normal')!=updated_a:
        raise RuntimeError('B update failed or leaked to A')
    for page,expected in ((pa,updated_a),(pb,updated_b)):
        page.goto(BASE,wait_until='networkidle')
        page.locator('#continueGame').click()
        page.locator('#play').wait_for(state='visible')
        if save_state(page,'normal')!=expected:
            raise RuntimeError('UI resume changed the test save unexpectedly')
        page.reload(wait_until='networkidle')
        if page.evaluate('GameSave.inspect("normal").status')!='ready':
            raise RuntimeError('Reload failed to restore normal test save')
    start_developer_home(pa,'desktop')
    raw_dev=save_state(pa,'developer')
    if not raw_dev or save_state(pa,'normal')!=updated_a or save_state(pb,'normal')!=updated_b:
        raise RuntimeError('Developer-mode save affected a normal-mode or other-context save')
    pa.reload(wait_until='networkidle')
    if pa.evaluate('GameSave.inspect("developer").status')!='ready':
        raise RuntimeError('Developer-mode test save failed reload')
    for name,raw in (('a',updated_a),('b',updated_b),('dev',raw_dev)):
        (evidence/('gate2-save-'+name+'.json')).write_text(json.dumps({'save_sha256':sha(raw.encode()),'state':'ready'}))
    a.close(); b.close()
    return {'gate':'GATE-2','result':'PASS','bidirectional_updates':True,'reload_recovery':True,
            'ui_resume':True,'cross_context_leakage':False,'normal_developer_separation':True}

def layout_matrix(browser, evidence):
    out=[]
    for name, dev, view, width, height in VIEWPORTS:
        try: out.append(layout_matrix_one(browser,evidence,name,dev,view,width,height))
        except Exception as e: out.append({'case':name,'mode':'developer' if dev else 'normal',
            'viewport':f'{width}x{height}','result':'FAIL','error':error_record(e)})
    return out

def layout_matrix_one(browser,evidence,name,dev,view,width,height):
    context=browser.new_context(viewport={'width':width,'height':height}, is_mobile=view!='desktop', has_touch=view!='desktop')
    if CURRENT_DIAGNOSTICS: CURRENT_DIAGNOSTICS.attach_context(context,name)
    try:
        page=context.new_page(); errors=[]
        start_game(page,dev,view)
        page.locator('#confirmReport').click(); page.wait_for_timeout(150)
        metrics=page.evaluate('''() => ({
          viewport:{width:innerWidth,height:innerHeight},
          document:{width:document.documentElement.scrollWidth,height:document.documentElement.scrollHeight},
          view:document.querySelector('#play').dataset.view,
          saveButton:!!document.querySelector('#gameSaveStatus'),
          gameOverlays:[...document.querySelectorAll('#report,#turnReview')].map(e=>({id:e.id,open:e.open})),
          board:document.querySelector('#board')?.getBoundingClientRect().toJSON(),
          deed:document.querySelector('#deed')?.getBoundingClientRect().toJSON()
        })''')
        if metrics['document']['width'] > width:
            raise RuntimeError(f'{name}: horizontal overflow {metrics["document"]["width"]}>{width}')
        if metrics['view'] != view: raise RuntimeError(f'{name}: expected view {view}, got {metrics["view"]}')
        page.screenshot(path=str(evidence/(name+'.png')))
        before=page.evaluate('JSON.stringify(Game)')
        ledger=page.locator('[data-system="ledger"]')
        if not ledger.count(): raise RuntimeError(f'{name}: required ledger entry point is missing')
        ledger.click(); page.locator('#drawer').wait_for(state='visible')
        page.locator('#drawerClose').click()
        after=page.evaluate('JSON.stringify(Game)')
        if before!=after: raise RuntimeError(f'{name}: document lookup changed game state')
        return {'case':name,'mode':'developer' if dev else 'normal','viewport':f'{width}x{height}',
          'result':'PASS','metrics':metrics}
    finally: context.close()

def end_turn(page):
    page.locator('#endTurn').click()
    page.locator('#turnReview').wait_for(state='visible')
    page.locator('#turnReview [data-review="status"]').click()
    page.locator('#confirmEnd').wait_for(state='visible')
    if page.locator('#confirmEnd').is_disabled():
        raise RuntimeError('Turn-end confirmation remained locked after status table access')
    page.locator('#confirmEnd').click()

def choose_action(game):
    board=game['board']
    # Prefer completing a line of developed property. Read-only snapshot only.
    candidates=[]
    for line in LINES:
        owners=[board[i].get('owner',0) for i in line]
        if 2 in owners: continue
        built=[i for i in line if board[i].get('owner')==1 and board[i].get('type') is not None]
        bare=[i for i in line if board[i].get('owner')==1 and board[i].get('type') is None]
        empty=[i for i in line if board[i].get('owner',0)==0]
        score=len(built)*100+len(bare)*10
        if bare: candidates.append((score+50,'build',bare[0]))
        elif empty: candidates.append((score,'buy',empty[0]))
    if candidates:
        candidates.sort(reverse=True)
        return candidates[0][1],candidates[0][2]
    for i,tile in enumerate(board):
        if tile.get('owner')==1 and tile.get('type') is None: return 'build',i
    for i,tile in enumerate(board):
        if tile.get('owner',0)==0: return 'buy',i
    return None,None

def full_play(browser, mode, evidence):
    dev=mode=='developer'
    view='desktop' if dev else 'portrait'
    width,height=(1366,768) if dev else (390,844)
    context=browser.new_context(viewport={'width':width,'height':height}, is_mobile=not dev, has_touch=not dev)
    if CURRENT_DIAGNOSTICS: CURRENT_DIAGNOSTICS.attach_context(context,mode+'-full-play')
    page=context.new_page(); page.set_default_timeout(12000); errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    start_game(page,dev,view)
    page.locator('#confirmReport').click()
    action_count=0
    snapshots=[]
    for turn_index in range(40):
        page.wait_for_function('Game && (Game.result || (Game.actor===1 && ["보고서","자유 행동"].includes(Game.currentTurn?.status)))',timeout=60000)
        if page.locator('#report').is_visible():
            if page.locator('#confirmReport').is_disabled(): raise RuntimeError('Turn report could not be acknowledged')
            page.locator('#confirmReport').click()
        state=page.evaluate('JSON.parse(JSON.stringify(Game))')
        if state.get('result'): break
        if state.get('actor')!=1: raise RuntimeError(f'Expected player turn, got actor {state.get("actor")}')
        action,index=choose_action(state)
        if action is None: raise RuntimeError('No eligible UI action before game ended')
        page.locator(f'[data-tile="{index}"]').click()
        quick=page.locator(f'[data-quick-action="{action}"]')
        if not quick.count() or quick.is_disabled() or quick.get_attribute('aria-disabled')=='true':
            # Try the same existing action through the standard action menu.
            page.locator('#plan').click()
            page.locator(f'[data-select-action="{action}"]').click()
            page.locator(f'[data-tile="{index}"]').click()
            quick=page.locator(f'[data-quick-action="{action}"]')
        if not quick.count() or quick.is_disabled() or quick.get_attribute('aria-disabled')=='true':
            raise RuntimeError(f'UI did not offer eligible {action} on tile {index}')
        quick.click()
        confirm=page.locator('[data-quick-confirm]')
        if confirm.count() and confirm.is_visible() and not confirm.is_disabled(): confirm.click()
        page.wait_for_timeout(150)
        action_count+=1
        after=page.evaluate('JSON.parse(JSON.stringify(Game))')
        snapshots.append({'turn':after.get('turn'),'action':action,'tile':index,'actor':after.get('actor'),
                          'cash':after.get('developers',{}).get('1',{}).get('cash'),
                          'result':after.get('result')})
        if after.get('result'): break
        end_turn(page)
    final=page.evaluate('JSON.parse(JSON.stringify(Game))')
    if not final.get('result'):
        raise RuntimeError(f'{mode} UI play did not reach an actual result in 40 player turns')
    if not snapshots:
        raise RuntimeError(f'{mode} play produced no actions')
    page.screenshot(path=str(evidence/(mode+'-full-game-result.png')))
    result={'mode':mode,'result':'PASS','actual_game_result':final['result'],'turn':final['turn'],
            'player_ui_actions':action_count,'journal_entries':len(final.get('journal',[])),
            'page_errors':errors,'turn_trace':snapshots}
    context.close()
    return result

def emit_screenshots(evidence):
    for p in sorted(evidence.glob('*.png')):
        data=p.read_bytes(); encoded=base64.b64encode(data).decode('ascii'); chunk=28000
        print(f'U7_SCREENSHOT_BEGIN {p.name} bytes={len(data)} sha256={sha(data)} parts={(len(encoded)+chunk-1)//chunk}')
        for i in range(0,len(encoded),chunk):
            print(f'U7_SCREENSHOT_PART {p.name} {i//chunk+1} {encoded[i:i+chunk]}')
        print(f'U7_SCREENSHOT_END {p.name}')

def diagnostics_self_test():
    from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
    import threading, tempfile
    html=b'<!doctype html><title>diagnostic fixture</title><script src="diag.js"></script>'
    js=b'''console.error("u7 synthetic console error");
setTimeout(()=>{ throw new Error("u7 synthetic page error"); },10);
fetch("missing.js").catch(()=>{});
fetch("http://127.0.0.1:1/u7-refused").catch(()=>{});'''
    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            if self.path=='/qa/': body=html; status=200; ctype='text/html'
            elif self.path=='/qa/diag.js': body=js; status=200; ctype='application/javascript'
            else: body=b'not found'; status=404; ctype='text/plain'
            self.send_response(status); self.send_header('Content-Type',ctype); self.send_header('Content-Length',str(len(body)))
            self.end_headers(); self.wfile.write(body)
        def log_message(self,*args): pass
    server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
    thread=threading.Thread(target=server.serve_forever,daemon=True); thread.start()
    base=f'http://127.0.0.1:{server.server_port}/qa/'
    manifest={'files':{'index.html':{'sha256':sha(html)},'diag.js':{'sha256':sha(js)}}}
    checks={}
    try:
        with tempfile.TemporaryDirectory(prefix='u7-diagnostic-selftest-') as tmp:
            evidence=pathlib.Path(tmp)
            with sync_playwright() as p:
                browser=p.chromium.launch(headless=True,executable_path=p.chromium.executable_path)
                try:
                    context=browser.new_context(); collector=DiagnosticCollector(base,manifest)
                    collector.attach_context(context,'SELF-TEST'); page=context.new_page()
                    page.goto(base,wait_until='networkidle',timeout=15000); page.wait_for_timeout(100)
                    snap=collector.snapshot(); events=snap['events']; findings=gate_findings(events)
                    got404=[e for e in findings['http_errors'] if e.get('url')==base+'missing.js']
                    located_console=[e for e in findings['console_or_page_errors'] if e['kind']=='console' and e.get('location',{}).get('url','').endswith('/diag.js')]
                    located_pageerror=[e for e in findings['console_or_page_errors'] if e['kind']=='pageerror' and 'u7 synthetic page error' in e.get('message','')]
                    failed_request=[e for e in findings['request_failures'] if 'u7-refused' in str(e)]
                    matched_assets=[e for e in snap['browser_assets'] if e.get('context')=='SELF-TEST' and e.get('sha256')]
                    assert got404, 'synthetic HTTP 404 was not captured with its URL'
                    assert located_console, 'console error source location was not captured'
                    assert located_pageerror, 'JavaScript page error was not captured'
                    assert failed_request, 'failed network request was not captured'
                    assert len(matched_assets)>=2 and all('error' not in e for e in matched_assets), 'browser response hashes did not match fixture bytes'
                    # A deliberately wrong baseline digest must be detected rather than normalized away.
                    wrong=dict(manifest); wrong['files']=dict(manifest['files']); wrong['files']['diag.js']={'sha256':'0'*64}
                    class FakeRequest:
                        resource_type='script'; method='GET'
                    class FakeResponse:
                        url=base+'diag.js'; status=200; request=FakeRequest()
                        def body(self): return js
                    mismatch=check_asset_response(FakeResponse(),base,wrong)
                    checks['hash_mismatch_fixture_detectable']=bool(mismatch and mismatch.get('error')=='deployed artifact byte hash mismatch')
                    assert checks['hash_mismatch_fixture_detectable'], 'intentional asset hash mismatch was not detected'
                    context.close()
                finally:
                    browser.close()
            report={'gate1':{'result':'FAIL','error':{'type':'SyntheticError','message':'fixture'}},
                    'gate2':{'result':'NOT RUN'},'existing_tests':[{'result':'NOT RUN'}]}
            save_report(evidence,report,'synthetic-gate-failure')
            saved=json.loads((evidence/'u7-public-qa-report.json').read_text(encoding='utf-8'))
            assert saved['gate1']['result']=='FAIL' and saved['gate2']['result']=='NOT RUN', 'failure checkpoint did not preserve FAIL/NOT RUN'
            checks.update({'synthetic_404':'PASS','console_location':'PASS','pageerror_stack':'PASS',
              'requestfailed':'PASS','browser_response_hash':'PASS','failure_report_persistence':'PASS',
              'fail_state_preserved':True,'not_run_state_preserved':True})
    finally:
        server.shutdown(); server.server_close(); thread.join(timeout=2)
    print('U7_DIAGNOSTICS_SELF_TEST '+json.dumps(checks,ensure_ascii=False),flush=True)
    return checks

def run(args):
    rehearsal=os.getenv('U7_REHEARSAL')=='1'
    if rehearsal and urllib.parse.urlsplit(BASE).hostname!='127.0.0.1':
        raise RuntimeError('Rehearsal requires loopback URL')
    if not rehearsal and (os.getenv('GITHUB_REF') != EXPECTED_REF or BASE!='https://ksh0080.github.io/estate-tictactoe/'):
        raise RuntimeError('Public QA must run on main against the official URL')
    manifest_path=pathlib.Path(args.baseline)/'u7-pages-manifest.json'
    baseline=json.loads(manifest_path.read_text(encoding='utf-8'))
    if not rehearsal and baseline['pages_head_sha']!=os.environ.get('GITHUB_SHA'):
        raise RuntimeError('Baseline Pages artifact does not match the exact current main SHA')
    evidence=pathlib.Path(args.evidence); evidence.mkdir(parents=True,exist_ok=True)
    report={'repository':REPO,'public_url':BASE,'candidate_sha':os.environ.get('GITHUB_SHA'),
            'pages_run_id':baseline['pages_run_id'],'pages_head_sha':baseline['pages_head_sha'],
            'environment':'local-rehearsal' if rehearsal else 'public',
            'baseline_artifact_file_count':baseline['file_count'],'baseline_manifest_sha256':sha(manifest_path.read_bytes()),
            'gate1':{'result':'NOT RUN'},'gate2':{'result':'NOT RUN'},
            'screens':[],'full_play':[],'existing_tests':[],'diagnostics':{},
            'coverage_summary':{'U7V-01~18':'NOT RUN','U7SC-01~10':'NOT RUN',
              'U7MX-01~08':'NOT RUN','U7R-01~10':'NOT RUN','U7W-01~08':'NOT RUN',
              '73 transfer conditions':'NOT RUN'},
            'regression_budget_seconds':len(TESTS)*480,'last_checkpoint':'initialized'}
    diagnostics=DiagnosticCollector(BASE,baseline)
    global CURRENT_DIAGNOSTICS
    CURRENT_DIAGNOSTICS=diagnostics
    def checkpoint(stage):
        report['diagnostics']=diagnostics.snapshot()
        save_report(evidence,report,stage)
    def mark_unrun_after_gate1():
        report['gate2']={'result':'NOT RUN','reason':'GATE-1 did not pass'}
        report['screens']=[{'case':x[0],'result':'NOT RUN','reason':'GATE-1 did not pass'} for x in VIEWPORTS]
        report['full_play']=[{'mode':m,'result':'NOT RUN','reason':'GATE-1 did not pass'} for m in ('normal','developer')]
        report['existing_tests']=[{'test':n,'result':'NOT RUN','reason':'GATE-1 did not pass'} for n in TESTS]
    # Save a report before launching the browser so later failure still leaves a checkpoint.
    checkpoint('preflight')
    browser=None
    try:
      with sync_playwright() as p:
        browser=p.chromium.launch(headless=True,executable_path=p.chromium.executable_path)
        try:
          try:
            report['gate1']=gate1_and_assets(browser,baseline,evidence,diagnostics)[0]
            checkpoint('GATE-1')
          except Exception as e:
            report['gate1']={'result':'FAIL','error':error_record(e)}
            mark_unrun_after_gate1(); checkpoint('GATE-1-failed')
          if report['gate1']['result']=='PASS':
            try:
              report['gate2']=gate2(browser,evidence); checkpoint('GATE-2')
            except Exception as e:
              report['gate2']={'result':'FAIL','error':error_record(e)}
              report['screens']=[{'case':x[0],'result':'NOT RUN','reason':'GATE-2 did not pass'} for x in VIEWPORTS]
              report['full_play']=[{'mode':m,'result':'NOT RUN','reason':'GATE-2 did not pass'} for m in ('normal','developer')]
              report['existing_tests']=[{'test':n,'result':'NOT RUN','reason':'GATE-2 did not pass'} for n in TESTS]
              checkpoint('GATE-2-failed')
            if gate_allows_next([], report['gate2'].get('result')=='PASS'):
              for name,dev,view,width,height in VIEWPORTS:
                try:
                  row=layout_matrix_one(browser,evidence,name,dev,view,width,height)
                  report['screens'].append(row)
                except Exception as e:
                  report['screens'].append({'case':name,'mode':'developer' if dev else 'normal',
                    'viewport':f'{width}x{height}','result':'FAIL','error':error_record(e)})
                checkpoint('screen-'+name)
              for mode in ('normal','developer'):
                try: report['full_play'].append(full_play(browser,mode,evidence))
                except Exception as e: report['full_play'].append({'mode':mode,'result':'FAIL','error':error_record(e)})
                checkpoint('full-play-'+mode)
        finally:
          browser.close(); browser=None
      if report['gate1'].get('result')=='PASS' and report['gate2'].get('result')=='PASS':
        audit=[]
        for name in TESTS:
          path=pathlib.Path('tests')/name
          if not path.is_file():
            audit.append({'test':name,'result':'FAIL','reason':'source file missing'}); continue
          source=path.read_text(encoding='utf-8')
          env_base=('ESTATE_BASE_URL' in source and ('os.getenv' in source or 'os.environ.get' in source))
          env_game=('ESTATE_GAME_URL' in source and ('os.getenv' in source or 'os.environ.get' in source))
          public_url_binding=env_base or env_game
          audit.append({'test':name,'result':'PASS' if public_url_binding else 'FAIL',
              'public_url_environment_override':public_url_binding,'sha256':sha(path.read_bytes())})
        report['regression_source_audit']=audit
        if not all(x['result']=='PASS' for x in audit):
          report['existing_tests']=[{'test':x['test'],'result':'NOT RUN','reason':'public URL source audit failed'} for x in audit]
          checkpoint('regression-source-audit-failed')
        else:
          env=os.environ.copy(); env.update({
            'ESTATE_BASE_URL':BASE,'ESTATE_GAME_URL':urllib.parse.urljoin(BASE,'game/'),
            'ESTATE_CHROMIUM':'', 'U7_BASELINE_MANIFEST':str(manifest_path.resolve()),
            'PYTHONPATH':str(pathlib.Path('tests').resolve()) + os.pathsep + env.get('PYTHONPATH',''),
            'ESTATE_SCREENSHOTS':str(evidence/'existing-layout'),'ESTATE_RULEBOOK_CAPTURES':str(evidence/'existing-guide'),
            'ESTATE_MS4_CAPTURES':str(evidence/'existing-ms4')})
          with sync_playwright() as p: env['ESTATE_CHROMIUM']=p.chromium.executable_path
          for name in TESTS:
            log_path=evidence/(name+'.log')
            try:
              proc=subprocess.run([sys.executable,'scripts/u7_regression_runner.py',str(pathlib.Path('tests')/name)],env=env,
                stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True,timeout=480)
              output=redact(proc.stdout or ''); log_path.write_text(output,encoding='utf-8')
              print(f'::group::{name} exit={proc.returncode}',flush=True); print(output,flush=True); print('::endgroup::',flush=True)
              evidence_lines=[line.split('U7_REGRESSION_EVIDENCE ',1)[1] for line in output.splitlines() if line.startswith('U7_REGRESSION_EVIDENCE ')]
              regression_evidence=json.loads(evidence_lines[-1]) if evidence_lines else None
              report['existing_tests'].append({'test':name,'exit_code':proc.returncode,'result':'PASS' if proc.returncode==0 and regression_evidence and regression_evidence.get('result')=='PASS' else 'FAIL',
                'evidence':regression_evidence,
                'log_file':log_path.name,'log_chars':len(output),'public_url':BASE})
            except subprocess.TimeoutExpired as e:
              out=e.stdout or ''
              if isinstance(out,bytes): out=out.decode('utf-8','replace')
              log_path.write_text(redact(str(out))+'\nTIMEOUT after 480s\n',encoding='utf-8')
              report['existing_tests'].append({'test':name,'exit_code':124,'result':'FAIL','log_file':log_path.name,'error':'timeout'})
            except Exception as e:
              report['existing_tests'].append({'test':name,'result':'FAIL','error':error_record(e)})
            checkpoint('regression-'+name)
      report['coverage_summary']={
        'U7V-01~18':'REVIEW REQUIRED: linked to gate, screen, play and regression evidence; no blanket PASS',
        'U7SC-01~10':'REVIEW REQUIRED: linked to actual UI play and regression evidence; no blanket PASS',
        'U7MX-01~08':'PASS' if len(report['screens'])==len(VIEWPORTS) and all(x.get('result')=='PASS' for x in report['screens']) else 'FAIL/NOT RUN',
        'U7R-01~10':'REVIEW REQUIRED: inspect per-screen transition evidence',
        'U7W-01~08':'REVIEW REQUIRED: inspect actual end-state evidence',
        '73 transfer conditions':'REVIEW REQUIRED: per-item acceptance remains independent'}
    except Exception as e:
      report['run_error']=error_record(e)
      if report['gate1'].get('result')=='NOT RUN': mark_unrun_after_gate1()
      checkpoint('unhandled-failure')
    finally:
      if browser is not None:
        try: browser.close()
        except Exception as e: report.setdefault('cleanup_errors',[]).append(error_record(e))
      report['diagnostics']=diagnostics.snapshot()
      CURRENT_DIAGNOSTICS=None
    requirements=load_requirements()
    report['requirement_results']=resolve_coverage(requirements,report['existing_tests'])
    coverage_complete=require_complete(report['requirement_results'],requirements['requirements'].keys())
    report['runtime_diagnostic_findings']=classify(report['diagnostics']['events'],report['diagnostics']['browser_assets'],BASE,baseline)
    report['runtime_diagnostics_clean']=not blocking(report['runtime_diagnostic_findings']) and not diagnostics.warnings and not any('error' in a and a.get('url') not in {f['url'] for f in report['runtime_diagnostic_findings'] if f['status']=='proven-nonblocking-warning'} for a in report['diagnostics']['browser_assets'])
    report['overall_tests_pass']=coverage_complete and report['gate1'].get('result')=='PASS' and report['gate2'].get('result')=='PASS' and report['runtime_diagnostics_clean'] and len(report['existing_tests'])==len(TESTS) and all(x.get('exit_code')==0 and x.get('result')=='PASS' for x in report['existing_tests']) and len(report['full_play'])==2 and {x.get('mode') for x in report['full_play']}=={'normal','developer'} and all(x.get('result')=='PASS' for x in report['full_play']) and len(report['screens'])==len(VIEWPORTS) and all(x.get('result')=='PASS' for x in report['screens'])
    report_path=evidence/'u7-public-qa-report.json'
    report_path.write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
    summary=os.environ.get('GITHUB_STEP_SUMMARY')
    md=['# U7-PUBLIC-QA result','',f'- Candidate SHA: `{report["candidate_sha"]}`',
        f'- Pages run: `{report["pages_run_id"]}` at `{report["pages_head_sha"]}`',
        f'- GATE-1: `{report["gate1"].get("result","NOT RUN")}`',
        f'- GATE-2: `{report["gate2"].get("result","NOT RUN")}`',
        f'- Overall required UI suite and actual-play result: `{"PASS" if report["overall_tests_pass"] else "FAIL"}`','',
        '| Test | Exit | Log |','|---|---:|---|']
    md += [f'| `{x["test"]}` | {x.get("exit_code", x.get("result", "NOT RUN"))} | `{x.get("log_file", x.get("reason", "no log"))}` |' for x in report['existing_tests']]
    md += ['', 'Screenshots and raw test output are emitted in this workflow run log; screenshot files are not uploaded as artifacts.',
           'Machine-readable JSON report is emitted in the `U7_QA_REPORT` run-log line; the transient workspace file is not uploaded.']
    if summary: pathlib.Path(summary).write_text('\n'.join(md)+'\n',encoding='utf-8')
    save_report(evidence,report,'final')
    print('U7_QA_REPORT '+json.dumps(report,ensure_ascii=False,separators=(',',':')),flush=True)
    asset_evidence=evidence/'public-asset-hashes.json'
    if not asset_evidence.exists(): asset_evidence=evidence/'public-asset-hashes.partial.json'
    if asset_evidence.exists():
        print('U7_PUBLIC_ASSET_HASHES '+asset_evidence.read_text(encoding='utf-8'),flush=True)
    emit_screenshots(evidence)
    if not report['overall_tests_pass']:
        raise SystemExit(1)

def main():
    ap=argparse.ArgumentParser(); sub=ap.add_subparsers(dest='cmd',required=True)
    pbase=sub.add_parser('baseline'); pbase.add_argument('--sha',required=True);pbase.add_argument('--dest',required=True);pbase.add_argument('--output',required=True)
    prun=sub.add_parser('run');prun.add_argument('--baseline',required=True);prun.add_argument('--evidence',required=True)
    sub.add_parser('diagnostics-self-test')
    args=ap.parse_args()
    if args.cmd=='baseline': baseline(args)
    elif args.cmd=='run': run(args)
    else: diagnostics_self_test()
if __name__=='__main__': main()
