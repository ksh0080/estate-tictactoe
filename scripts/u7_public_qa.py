from __future__ import annotations
import argparse, base64, hashlib, json, os, pathlib, subprocess, sys, tarfile, time, urllib.parse, urllib.request, zipfile
from playwright.sync_api import sync_playwright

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

def gate1_and_assets(browser, baseline, evidence):
    checks=[]
    context=browser.new_context(viewport={'width':390,'height':844}, is_mobile=True, has_touch=True, service_workers='allow')
    state=context.storage_state()
    if state.get('cookies') or state.get('origins'):
        raise RuntimeError('Fresh browser context was not empty before public navigation')
    errors=[]; responses=[]
    page=context.new_page()
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append('console.error: '+m.text) if m.type=='error' else None)
    page.on('requestfailed', lambda r: errors.append('requestfailed: '+r.url+' '+str(r.failure)))
    page.on('response', lambda r: responses.append(r))
    # Hash every file from the actual Pages artifact against public HTTP bytes before any game entry.
    public_asset_checks=[]
    for rel, expected in sorted(baseline['files'].items()):
        url=urllib.parse.urljoin(BASE, urllib.parse.quote(rel, safe='/()'))
        asset=context.request.get(url, timeout=30000, headers={'Accept-Encoding':'identity'})
        actual=sha(asset.body()) if asset.status==200 else None
        item={'path':rel,'status':asset.status,'expected_sha256':expected['sha256'],'actual_sha256':actual}
        public_asset_checks.append(item)
        if asset.status!=200 or actual!=expected['sha256']:
            context.close()
            raise RuntimeError('Public asset differs from the exact Pages artifact before game entry: '+json.dumps(item))
    response=page.goto(BASE, wait_until='networkidle', timeout=45000)
    if not response or response.status != 200:
        raise RuntimeError(f'Public root failed before game entry: {response.status if response else None}')
    if urllib.parse.urlparse(page.url).path.rstrip('/') != urllib.parse.urlparse(BASE).path.rstrip('/'):
        raise RuntimeError('Public root redirected outside the official project URL')
    page.locator('#home').wait_for(state='visible')
    assert page.evaluate("!Object.keys(localStorage).some(k => k.startsWith('estate-tictactoe.play.'))"), 'Unexpected save exists in fresh public context'
    assert page.locator('#continueGame').is_disabled(), 'Continue is enabled before any test save'
    asset_results=[]
    for r in responses:
        if urllib.parse.urlparse(r.url).netloc == urllib.parse.urlparse(BASE).netloc:
            item=check_asset_response(r, BASE, baseline)
            if item: asset_results.append(item)
    errors404=[{'url':r.url,'status':r.status} for r in responses if r.status>=400]
    (evidence/'public-asset-hashes.json').write_text(json.dumps(public_asset_checks,ensure_ascii=False,indent=2),encoding='utf-8')
    service_worker_count=page.evaluate('async () => (await navigator.serviceWorker.getRegistrations()).length')
    if errors or errors404:
        raise RuntimeError(f'Public home browser errors: {errors}; HTTP errors: {errors404}')
    failures=[x for x in asset_results if 'error' in x]
    if failures:
        raise RuntimeError('Browser-loaded home assets do not match deployed Pages artifact: '+json.dumps(failures[:10]))
    if not any(x['path']=='index.html' for x in asset_results):
        raise RuntimeError('Browser did not provide the root document response for hash comparison')
    page.screenshot(path=str(evidence/'gate1-home.png'))
    checks.append({'gate':'GATE-1','result':'PASS','fresh_context_initial_state':'empty','root_status':response.status,
                   'browser_loaded_same_origin_asset_count':len(asset_results),'all_pages_artifact_assets_compared':len(public_asset_checks),
                   'all_artifact_assets_match':True,'service_worker_count':service_worker_count,
                   'root_http_errors':errors404})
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
    pa=empty_home(a); pb=empty_home(b)
    start_normal_home(pa)
    raw_a=save_state(pa,'normal')
    if not raw_a: raise RuntimeError('Context A did not create a normal-mode test save through the UI')
    if not pb.locator('#continueGame').is_disabled() or save_state(pb,'normal') is not None:
        raise RuntimeError('Context A save leaked into independent context B')
    start_normal_home(pb)
    raw_b=save_state(pb,'normal')
    if not raw_b or raw_a == raw_b:
        raise RuntimeError('Context B failed to create an independent normal-mode save')
    pa.reload(wait_until='networkidle'); pb.reload(wait_until='networkidle')
    if pa.evaluate('GameSave.inspect("normal").status')!='ready' or pb.evaluate('GameSave.inspect("normal").status')!='ready':
        raise RuntimeError('A/B test saves did not recover after reload in their own contexts')
    if pa.evaluate('GameSave.inspect("normal").state.id') == pb.evaluate('GameSave.inspect("normal").state.id'):
        raise RuntimeError('A/B save IDs were not distinct')
    normal_a=save_state(pa,'normal')
    start_developer_home(pa,'desktop')
    raw_dev=save_state(pa,'developer')
    if not raw_dev:
        raise RuntimeError('Developer-mode test save was not created through the UI')
    if save_state(pa,'normal') != normal_a:
        raise RuntimeError('Developer-mode save overwrote the normal-mode save')
    pa.reload(wait_until='networkidle')
    if pa.evaluate('GameSave.inspect("developer").status')!='ready' or save_state(pa,'normal')!=normal_a:
        raise RuntimeError('Mode-separated saves did not survive reload independently')
    # Evidence deliberately contains only test-owned data in disposable contexts.
    (evidence/'gate2-save-a.json').write_text(json.dumps({'mode':'normal','save_sha256':sha(raw_a.encode()),'state':'ready'}),encoding='utf-8')
    (evidence/'gate2-save-b.json').write_text(json.dumps({'mode':'normal','save_sha256':sha(raw_b.encode()),'state':'ready'}),encoding='utf-8')
    (evidence/'gate2-save-dev.json').write_text(json.dumps({'mode':'developer','save_sha256':sha(raw_dev.encode()),'state':'ready','normal_save_preserved':True}),encoding='utf-8')
    a.close(); b.close()
    return {'gate':'GATE-2','result':'PASS','context_a_save':'ready','context_b_save':'ready','distinct_ids':True,
            'cross_context_leakage':False,'reload_recovery':True,'normal_developer_separation':True}

def layout_matrix(browser, evidence):
    out=[]
    for name, dev, view, width, height in VIEWPORTS:
        context=browser.new_context(viewport={'width':width,'height':height}, is_mobile=view!='desktop', has_touch=view!='desktop')
        page=context.new_page(); errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        start_game(page,dev,view)
        page.locator('#confirmReport').click()
        page.wait_for_timeout(150)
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
        if metrics['view'] != view:
            raise RuntimeError(f'{name}: expected view {view}, got {metrics["view"]}')
        page.screenshot(path=str(evidence/(name+'.png')))
        # Read-only document access must not alter game state.
        before=page.evaluate('JSON.stringify(Game)')
        if page.locator('[data-system="ledger"]').count():
            page.locator('[data-system="ledger"]').click()
            page.locator('#drawer').wait_for(state='visible')
            page.locator('#drawerClose').click()
        after=page.evaluate('JSON.stringify(Game)')
        if before!=after:
            raise RuntimeError(f'{name}: document lookup changed game state')
        out.append({'case':name,'mode':'developer' if dev else 'normal','viewport':f'{width}x{height}',
                    'result':'PASS','metrics':metrics,'page_errors':errors})
        context.close()
    return out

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
    page=context.new_page(); page.set_default_timeout(12000); errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    start_game(page,dev,view)
    page.locator('#confirmReport').click()
    action_count=0
    snapshots=[]
    for turn_index in range(40):
        page.wait_for_function('Game && (Game.result || (Game.actor===1 && Game.currentTurn?.status==="자유 행동"))',timeout=30000)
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

def run(args):
    if os.getenv('GITHUB_REF') != EXPECTED_REF:
        raise RuntimeError(f"Manual QA must run on default branch main; got {os.getenv('GITHUB_REF')!r}")
    manifest_path=pathlib.Path(args.baseline)/'u7-pages-manifest.json'
    baseline=json.loads(manifest_path.read_text(encoding='utf-8'))
    if baseline['pages_head_sha']!=os.environ.get('GITHUB_SHA'):
        raise RuntimeError('Baseline Pages artifact does not match the exact current main SHA')
    evidence=pathlib.Path(args.evidence); evidence.mkdir(parents=True,exist_ok=True)
    report={'repository':REPO,'public_url':BASE,'candidate_sha':os.environ.get('GITHUB_SHA'),
            'pages_run_id':baseline['pages_run_id'],'pages_head_sha':baseline['pages_head_sha'],
            'baseline_artifact_file_count':baseline['file_count'],'baseline_manifest_sha256':sha(manifest_path.read_bytes()),
            'gate1':[],'gate2':None,'screens':[],'full_play':[],'existing_tests':[]}
    with sync_playwright() as p:
        browser=p.chromium.launch(headless=True,executable_path=p.chromium.executable_path)
        try:
            report['gate1']=gate1_and_assets(browser,baseline,evidence)
            report['gate2']=gate2(browser,evidence)
            try: report['screens']=layout_matrix(browser,evidence)
            except Exception as e: report['screens']=[{'result':'FAIL','error':repr(e)}]
            for mode in ['normal','developer']:
                try: report['full_play'].append(full_play(browser,mode,evidence))
                except Exception as e: report['full_play'].append({'mode':mode,'result':'FAIL','error':repr(e)})
        finally:
            browser.close()
    # Public regression suite: keep every original test intact and collect all outcomes.
    env=os.environ.copy(); env.update({
        'ESTATE_BASE_URL':BASE,'ESTATE_GAME_URL':urllib.parse.urljoin(BASE,'game/'),
        'ESTATE_CHROMIUM':'',
        'PYTHONPATH':str(pathlib.Path('tests').resolve()) + os.pathsep + env.get('PYTHONPATH',''),
        'ESTATE_SCREENSHOTS':str(evidence/'existing-layout'),'ESTATE_RULEBOOK_CAPTURES':str(evidence/'existing-guide'),
        'ESTATE_MS4_CAPTURES':str(evidence/'existing-ms4')
    })
    # Playwright's pinned Chromium binary is used by all existing scripts.
    with sync_playwright() as p:
        env['ESTATE_CHROMIUM']=p.chromium.executable_path
    for name in TESTS:
        log_path=evidence/(name+'.log')
        try:
            proc=subprocess.run([sys.executable,str(pathlib.Path('tests')/name)],env=env,
                                stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True,timeout=480)
            output=proc.stdout or ''
            log_path.write_text(output,encoding='utf-8')
            print(f'::group::{name} exit={proc.returncode}')
            print(output)
            print('::endgroup::')
            report['existing_tests'].append({'test':name,'exit_code':proc.returncode,'log_file':log_path.name,'log_chars':len(output)})
        except subprocess.TimeoutExpired as e:
            out=e.stdout or ''
            if isinstance(out,bytes): out=out.decode('utf-8','replace')
            log_path.write_text(str(out)+'\nTIMEOUT after 480s\n',encoding='utf-8')
            print(f'::error title={name}::Timeout after 480 seconds')
            report['existing_tests'].append({'test':name,'exit_code':124,'log_file':log_path.name,'error':'timeout'})
    report['overall_tests_pass']=all(x.get('exit_code')==0 for x in report['existing_tests']) and all(x.get('result')=='PASS' for x in report['full_play']) and len(report['screens'])==len(VIEWPORTS) and all(x.get('result')=='PASS' for x in report['screens'])
    report_path=evidence/'u7-public-qa-report.json'
    report_path.write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
    summary=os.environ.get('GITHUB_STEP_SUMMARY')
    md=['# U7-PUBLIC-QA result','',f'- Candidate SHA: `{report["candidate_sha"]}`',
        f'- Pages run: `{report["pages_run_id"]}` at `{report["pages_head_sha"]}`',
        f'- GATE-1: `{report["gate1"][0]["result"] if report["gate1"] else "FAIL"}`',
        f'- GATE-2: `{report["gate2"]["result"] if report["gate2"] else "FAIL"}`',
        f'- Overall required UI suite and actual-play result: `{"PASS" if report["overall_tests_pass"] else "FAIL"}`','',
        '| Test | Exit | Log |','|---|---:|---|']
    md += [f'| `{x["test"]}` | {x["exit_code"]} | `{x["log_file"]}` |' for x in report['existing_tests']]
    md += ['', 'Screenshots and raw test output are emitted in this workflow run log; screenshot files are not uploaded as artifacts.',
           'Machine-readable JSON report is emitted in the `U7_QA_REPORT` run-log line; the transient workspace file is not uploaded.']
    if summary: pathlib.Path(summary).write_text('\n'.join(md)+'\n',encoding='utf-8')
    print('U7_QA_REPORT '+json.dumps(report,ensure_ascii=False,separators=(',',':')))
    print('U7_PUBLIC_ASSET_HASHES '+(evidence/'public-asset-hashes.json').read_text(encoding='utf-8'))
    emit_screenshots(evidence)
    if not report['overall_tests_pass'] or not report['gate1'] or not report['gate2']:
        raise SystemExit(1)

def main():
    ap=argparse.ArgumentParser(); sub=ap.add_subparsers(dest='cmd',required=True)
    pbase=sub.add_parser('baseline'); pbase.add_argument('--sha',required=True);pbase.add_argument('--dest',required=True);pbase.add_argument('--output',required=True)
    prun=sub.add_parser('run');prun.add_argument('--baseline',required=True);prun.add_argument('--evidence',required=True)
    args=ap.parse_args()
    if args.cmd=='baseline': baseline(args)
    else: run(args)
if __name__=='__main__': main()
