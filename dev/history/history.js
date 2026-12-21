'use strict';

(() => {
  const BASE = new URL('../', location.href);
  const HISTORY_URL = new URL('development-history.json', BASE);
  const MANIFEST_URL = new URL('version-manifest.json', BASE);
  const BUILD_URL = new URL('build-info.json', BASE);
  const RUNTIME_KEY = 'estate-tictactoe.dev-history-runtime';
  const states = {
    PASS: '정상', SUCCESS: '성공', MATCH: '일치', FAIL: '문제 있음', FAILED: '실패',
    PARTIAL: '부분 확인', NOT_RUN: '미실행', UNVERIFIED: '미확인', BLOCKED: '차단',
    HOLD: '보류', N_A: '해당 없음', IN_PROGRESS: '진행 중', PENDING: '대기',
    MISMATCH: '불일치', ERROR: '오류'
  };
  const statusKeys = [
    ['implementation','구현'], ['staticChecks','정적 검사'], ['independentReview','독립 검토'],
    ['merge','병합'], ['pages','Pages'], ['artifact','배포 산출물'],
    ['publicDirectCheck','공개 직접 확인'], ['runtime','실제 실행 코드'],
    ['initialization','초기화'], ['userVerification','사용자 검증'], ['promotion','일반 승격']
  ];
  const requiredPublicAssets = [
    'game/index.html','assets/game.js','assets/style.css','dev/game/index.html',
    'dev/assets/game.js','dev/assets/view-layout.css','dev/game-gate.js',
    'dev/init-diagnostics.js','dev/development-history.json',
    'dev/history/index.html','dev/history/history.js','dev/history/history.css'
  ];
  const el = id => document.getElementById(id);
  let records = [];
  let buildInfo = null;
  let manifest = null;
  let lastBuildRun = null;
  let selectedRecordId = '';
  let lastVersionReport = null;
  let historyAvailable = false;

  // This static history page contains only public development records.
  // Keep it independent from developer game sessions and game initialization.
  window.addEventListener('pageshow', () => {
    start().catch(error => showPageError(error));
  }, {once:true});

  async function start() {
    const [historyResult, buildResult, manifestResult] = await Promise.allSettled([
      getJson(HISTORY_URL), getJson(BUILD_URL), getJson(MANIFEST_URL)
    ]);
    if (historyResult.status === 'fulfilled' && validateHistory(historyResult.value)) {
      records = historyResult.value.records;
      historyAvailable = true;
    } else {
      records = [];
      historyAvailable = false;
      el('recentChanges').textContent = '개발 히스토리 자료를 읽지 못했습니다. 게임 실행 정보는 이 오류와 분리되어 있습니다.';
    }
    buildInfo = buildResult.status === 'fulfilled' ? buildResult.value : null;
    manifest = manifestResult.status === 'fulfilled' ? manifestResult.value : null;
    populateTypeFilter();
    renderOverview();
    renderArchive();
    bindControls();
    renderCurrentVersion({state: buildInfo && manifest ? 'UNVERIFIED' : 'ERROR', message: buildInfo && manifest ? '빌드 자료는 열렸지만 공개 파일과 실행 상태는 아직 비교하지 않았습니다. 필요할 때 버전을 다시 확인하세요.' : '현재 빌드 자료를 읽지 못했습니다. 공개 연결을 확인한 뒤 다시 확인할 수 있습니다.'});
  }

  async function getJson(url) {
    const response = await fetch(url, {cache:'no-store', credentials:'same-origin'});
    if (!response.ok) throw new Error(`HTTP ${response.status}: ${url.pathname}`);
    return response.json();
  }

  function validateHistory(data) {
    if (!data || data.schemaVersion !== 1 || !Array.isArray(data.records)) return false;
    const required = ['recordId','workId','title','type','summary','changes','targetMode','status','deployments','recordLevel'];
    const ids = new Set();
    for (const record of data.records) {
      if (!record || required.some(key => !(key in record)) || !Array.isArray(record.changes) || !Array.isArray(record.deployments)) return false;
      if (ids.has(record.recordId) || !['LEGACY_SUMMARY','RETROSPECTIVE','STANDARD'].includes(record.recordLevel)) return false;
      if (!['DEVELOPER','NORMAL','BOTH'].includes(record.targetMode)) return false;
      ids.add(record.recordId);
    }
    return true;
  }

  function bindControls() {
    el('historySearch').addEventListener('input', renderArchive);
    el('typeFilter').addEventListener('change', renderArchive);
    el('groupByWork').addEventListener('change', renderArchive);
    el('recheckVersion').addEventListener('click', recheckVersion);
    el('copyChecklist').addEventListener('click', copyChecklist);
    el('copyDiagnostics').addEventListener('click', copyDiagnostics);
  }

  function populateTypeFilter() {
    const types = [...new Set(records.flatMap(record => [record.type, ...(record.secondaryTypes || [])]))].sort();
    const select = el('typeFilter');
    for (const type of types) {
      const option = document.createElement('option');
      option.value = type;
      option.textContent = type;
      select.append(option);
    }
  }

  function renderOverview() {
    const sorted = sortedRecords();
    const recent = sorted.filter(record => record.recordLevel === 'STANDARD').slice(0,4);
    const recentHost = el('recentChanges');
    recentHost.replaceChildren();
    for (const record of recent) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'recent-entry';
      const title = document.createElement('strong');
      title.textContent = `${record.workId} · ${record.title}`;
      const detail = document.createElement('small');
      detail.textContent = `${record.targetMode === 'DEVELOPER' ? '개발자 모드' : '전체 기록'} · ${stateLabel(record.status.overall || 'UNVERIFIED')} · ${record.summary}`;
      button.append(title, detail);
      button.addEventListener('click', () => selectRecord(record.recordId));
      recentHost.append(button);
    }
    if (!recent.length && records.length) recentHost.textContent = '상세 개발 기록이 없습니다.';
    renderChecklist(sorted.find(record => record.workId === 'DEV-HIST-01' && record.verificationItems?.length) || sorted[0]);
  }

  function renderChecklist(record) {
    const host = el('verificationChecklist');
    host.replaceChildren();
    if (!record || !record.verificationItems?.length) {
      host.textContent = '이번 후보의 별도 사용자 확인 항목이 등록되지 않았습니다.';
      return;
    }
    for (const item of record.verificationItems) {
      const row = document.createElement('div');
      row.className = 'check-row';
      const label = document.createElement('label');
      const labelId = `verify-${safeId(item.id)}`;
      label.htmlFor = labelId;
      label.textContent = `${item.id} · ${item.target}`;
      const select = document.createElement('select');
      select.id = labelId;
      select.dataset.checkId = item.id;
      for (const [value, text] of [['UNVERIFIED','미확인'],['PASS','정상'],['FAIL','문제 있음']]) {
        const option = document.createElement('option');
        option.value = value;
        option.textContent = text;
        select.append(option);
      }
      row.append(label, select);
      host.append(row);
    }
  }

  function renderArchive() {
    const query = el('historySearch').value.trim().toLocaleLowerCase();
    const type = el('typeFilter').value;
    let visible = sortedRecords().filter(record => {
      const text = [record.workId,record.title,record.summary,record.parentWorkId,...(record.relatedWork || [])].filter(Boolean).join(' ').toLocaleLowerCase();
      const typeMatches = !type || record.type === type || (record.secondaryTypes || []).includes(type);
      return typeMatches && (!query || text.includes(query));
    });
    el('recordCount').textContent = `${visible.length}개 기록 · 최신 배포 기록부터 표시`;
    const host = el('historyList');
    host.replaceChildren();
    if (el('groupByWork').checked) {
      const groups = new Map();
      for (const record of visible) {
        const key = record.parentWorkId || record.workId;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(record);
      }
      for (const [group, items] of groups) {
        const heading = document.createElement('h3');
        heading.textContent = group;
        heading.className = 'eyebrow';
        host.append(heading);
        for (const record of items) host.append(makeRecordButton(record));
      }
    } else {
      visible.forEach(record => host.append(makeRecordButton(record)));
    }
    if (!visible.length) {
      const empty = document.createElement('p');
      empty.className = 'muted';
      empty.textContent = '검색 조건에 맞는 기록이 없습니다.';
      host.append(empty);
    }
    if (selectedRecordId && !visible.some(record => record.recordId === selectedRecordId)) {
      selectedRecordId = '';
      el('recordDetail').innerHTML = '<p class="muted">선택한 기록은 현재 검색 결과에 없습니다.</p>';
    }
  }

  function makeRecordButton(record) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'record-button';
    button.setAttribute('aria-current', String(selectedRecordId === record.recordId));
    const title = document.createElement('strong');
    title.textContent = record.title;
    const work = document.createElement('span');
    work.textContent = `${record.workId} · ${record.type}`;
    const status = document.createElement('small');
    const deployment = latestDeployment(record);
    status.textContent = `${stateLabel(record.status.overall || 'UNVERIFIED')}${deployment?.pagesRunId ? ` · Pages ${deployment.pagesRunId}` : ''}`;
    button.append(title, work, status);
    button.addEventListener('click', () => selectRecord(record.recordId));
    return button;
  }

  function selectRecord(id) {
    selectedRecordId = id;
    renderArchive();
    const record = records.find(item => item.recordId === id);
    if (record) renderDetail(record);
  }

  function renderDetail(record) {
    const host = el('recordDetail');
    host.replaceChildren();
    const title = document.createElement('h3');
    title.textContent = `${record.workId} · ${record.title}`;
    const summary = document.createElement('p');
    summary.textContent = record.summary;
    const badges = document.createElement('div');
    badges.className = 'record-meta';
    for (const text of [record.type,...(record.secondaryTypes || []),record.targetMode,record.recordLevel]) {
      const badge = document.createElement('span');
      badge.className = 'status-chip unverified';
      badge.textContent = text;
      badges.append(badge);
    }
    const statusGrid = document.createElement('div');
    statusGrid.className = 'record-status';
    for (const [key,label] of statusKeys) {
      if (!(key in record.status)) continue;
      const item = document.createElement('div');
      const name = document.createElement('strong');
      name.textContent = label;
      const value = document.createElement('span');
      value.textContent = stateLabel(record.status[key]);
      item.append(name,value);
      statusGrid.append(item);
    }
    host.append(title,badges,summary,statusGrid);
    if (record.purposeDetail) appendSection(host,'목적 상세',[record.purposeDetail]);
    appendSection(host,'실제 변경 내용',record.changes);
    if (record.verificationItems?.length) {
      appendSection(host,'확인 항목',record.verificationItems.map(item=>`${item.id} · ${item.target} — ${stateLabel(item.status)}${item.evidence ? ` (${item.evidence})` : ''}`));
    }
    if (record.historySummaryChecks?.length) {
      appendSection(host,'개발 히스토리 요약 검증',record.historySummaryChecks.map(item=>`${item.id} · ${item.target} — ${stateLabel(item.status)}${item.evidence ? ` (${item.evidence})` : ''}`));
    }
    if (record.knownIssues?.length) appendSection(host,'제한 및 미확인 사항',record.knownIssues);
    if (record.promotedFrom || record.rollbackTarget || record.sourceSha || record.candidateId || record.pullRequest || record.pagesRunId || record.deployedAt) {
      const meta = [];
      if (record.promotedFrom) meta.push(`승격 출처: ${record.promotedFrom}`);
      if (record.rollbackTarget) meta.push(`복구 기준: ${record.rollbackTarget}`);
      if (record.sourceSha) meta.push(`소스 SHA: ${record.sourceSha}`);
      if (record.candidateId) meta.push(`검토 후보: ${record.candidateId}`);
      if (record.pullRequest) meta.push(`PR #${record.pullRequest}`);
      if (record.pagesRunId) meta.push(`Pages 실행 ID: ${record.pagesRunId}`);
      if (record.deployedAt) meta.push(`확인된 배포 시각: ${record.deployedAt}`);
      appendSection(host,'버전 및 배포 연결',meta);
    }
    if (record.deployments?.length) {
      appendSection(host,'배포 이력',record.deployments.map(deployment=>`${deployment.targetMode} · ${deployment.result} · PR #${deployment.pullRequest} · Pages ${deployment.pagesRunId} · ${deployment.sourceSha}`));
    }
    if (record.evidenceLinks?.length) {
      const heading = document.createElement('h4'); heading.textContent = '근거 링크';
      const links = document.createElement('div'); links.className = 'record-links';
      record.evidenceLinks.forEach(url=>{
        let parsed; try { parsed=new URL(url); } catch { return; }
        if(parsed.protocol!=='https:') return;
        const anchor=document.createElement('a'); anchor.href=parsed.href; anchor.target='_blank'; anchor.rel='noopener noreferrer'; anchor.textContent=shortLink(url); links.append(anchor);
      });
      host.append(heading,links);
    }
  }

  function appendSection(host,title,items) {
    const heading=document.createElement('h4'); heading.textContent=title;
    const list=document.createElement('ul');
    for(const text of items){const li=document.createElement('li');li.textContent=text;list.append(li);}
    host.append(heading,list);
  }

  async function recheckVersion() {
    const button=el('recheckVersion');
    button.disabled=true;
    el('versionMessage').textContent='공개 매니페스트와 중요 자산을 한 번 확인하고 있습니다. 저장 데이터는 조회하지 않습니다.';
    try {
      const [nextBuild,nextManifest,nextHistory] = await Promise.all([
        getJson(new URL(`build-info.json?check=${Date.now()}`,BASE)),
        getJson(new URL(`version-manifest.json?check=${Date.now()}`,BASE)),
        getJson(new URL(`development-history.json?check=${Date.now()}`,BASE))
      ]);
      if (!validateHistory(nextHistory)) throw new Error('개발 히스토리 스키마 또는 필수 필드 검사 실패');
      if (nextBuild.schemaVersion!==1 || !nextBuild.buildId || !/^[a-f0-9]{40}$/i.test(nextBuild.sourceSha || '') || !/^[a-f0-9]{64}$/i.test(nextBuild.manifestSha256 || '') ||
          !nextBuild.assets || requiredPublicAssets.some(path=>!(/^[a-f0-9]{64}$/i.test(nextBuild.assets[path]?.sha256 || '')))) {
        throw new Error('빌드 식별 정보 또는 핵심 자산 목록이 불완전합니다.');
      }
      const checks=[];
      for (const [path,expected] of Object.entries(nextBuild.assets || {})) {
        if (path.split('/').includes('..') || path.startsWith('/') || /^https?:/i.test(path)) { checks.push({path,state:'ERROR'}); continue; }
        try {
          const response=await fetch(new URL(`../../${path}?check=${Date.now()}`,location.href),{cache:'no-store',credentials:'same-origin'});
          if(!response.ok){checks.push({path,state:'ERROR'});continue;}
          const bytes=await response.arrayBuffer();
          const digest=await sha256(bytes);
          checks.push({path,state:digest===expected.sha256?'MATCH':'MISMATCH',actual:digest,expected:expected.sha256});
        } catch { checks.push({path,state:'ERROR'}); }
      }
      const run=await getRunStatus(nextBuild.githubRun?.id);
      const runtime=readRuntime();
      const executed=runtime?.executedCode;
      const executedMatches=Boolean(executed?.buildId===nextBuild.buildId && executed?.sourceSha===nextBuild.sourceSha);
      const runtimeMatches=Boolean(runtime?.initialized && executedMatches);
      const hashesMismatch=checks.some(item=>item.state==='MISMATCH');
      const hashesError=checks.some(item=>item.state==='ERROR');
      const manifestResponse=await fetch(new URL(`version-manifest.json?digest=${Date.now()}`,BASE),{cache:'no-store',credentials:'same-origin'});
      const manifestDigest=manifestResponse.ok ? await sha256(await manifestResponse.arrayBuffer()) : '';
      const currentWork=nextHistory.records.find(record=>record.workId==='DEV-HIST-01');
      const manifestValid=nextManifest.schemaVersion===1 && nextManifest.history?.recordsPath==='development-history.json' &&
        nextManifest.build?.id===nextBuild.buildId && nextManifest.build?.sourceSha===nextBuild.sourceSha &&
        currentWork?.sourceSha===nextBuild.sourceSha && currentWork?.candidateId===nextBuild.candidateId &&
        manifestDigest===nextBuild.manifestSha256;
      let state='MATCH';
      if(!manifestValid || (executed && !executedMatches)) state='MISMATCH';
      else if(hashesMismatch) state='MISMATCH';
      else if(run.state==='FAIL') state='FAIL';
      else if(hashesError || run.state==='ERROR') state='ERROR';
      else if(run.state!=='PASS' || !runtimeMatches) state='PARTIAL';
      const publicState=run.state;
      lastBuildRun=run;
      const message=`공개 파일 무결성 ${checks.filter(item=>item.state==='MATCH').length}/${checks.length} 일치 · Pages 실행 ${stateLabel(publicState)} · 이 탭의 게임 초기화 ${runtimeMatches?'확인':'미확인/다른 빌드'}.`;
      lastVersionReport={state,checks,run,runtime,runtimeMatches,checkedAt:new Date().toISOString(),message};
      buildInfo=nextBuild; manifest=nextManifest; records=nextHistory.records; historyAvailable=true;
      renderOverview(); renderArchive();
      renderCurrentVersion({state,message,run,runtime,runtimeMatches,checks});
      el('versionMessage').textContent=state==='MATCH'?'공개 파일, 매니페스트, Pages 실행 및 이 탭의 초기화 기록이 일치합니다.':message;
    } catch(error) {
      lastVersionReport={state:'ERROR',message:safeError(error),checkedAt:new Date().toISOString()};
      renderCurrentVersion({state:'ERROR',message:`다시 확인하지 못했습니다: ${safeError(error)}`});
      el('versionMessage').textContent='오류 원인: 공개 연결, JSON 형식, 브라우저 보안 기능 또는 자산 해시 조회를 확인하세요. 저장 초기화나 강제 재시작은 필요하지 않습니다.';
    } finally { button.disabled=false; }
  }

  function renderCurrentVersion(report) {
    const state=report.state || 'UNVERIFIED';
    const chip=el('versionState');
    chip.textContent=stateLabel(state);
    chip.className=`status-chip ${String(state).toLowerCase().replace('_','-')}`;
    el('versionSummary').textContent=report.message || '버전 정보를 확인할 수 없습니다.';
    const runtime=report.runtime || readRuntime();
    const run=report.run || lastBuildRun || null;
    const buildId=buildInfo?.buildId || '미확인';
    const source=buildInfo?.sourceSha || '미확인';

    renderCurrentImprovement();
    renderFactList(el('versionCoreFacts'),[
      ['실행 모드','개발자 후보'],
      ['제품 버전',manifest?.productVersion || '미확인'],
      ['작업·후보 코드',`${manifest?.remediation?.id || '연결 미확인'} · ${buildInfo?.candidateId || '후보 미확인'}`]
    ]);
    renderFactList(el('versionBuildFacts'),[
      ['Build ID',buildId],
      ['실제 코드 실행',runtime?.initialized ? `초기화 완료 · ${runtime.buildId || '빌드 미확인'}` : stateLabel(runtime?.state || 'NOT_RUN')]
    ]);
    renderFactList(el('versionFacts'),[
      ['소스 SHA',source],
      ['Pages 실행',buildInfo?.githubRun?.id ? `#${buildInfo.githubRun.number || '—'} · ${buildInfo.githubRun.id}` : '미확인'],
      ['배포 결과',stateLabel(run?.state || 'UNVERIFIED')],
      ['배포 확인 시각',run?.updatedAt || '배포 후 확인 시 미확인'],
      ['공개 버전 일치',stateLabel(state)],
      ['일반 안정 제품 기준',buildInfo?.normalStableMainSha || manifest?.normalStableMainSha || '미확인']
    ]);
    const runtimeMatches=Boolean(runtime?.initialized && runtime.executedCode?.buildId===buildInfo?.buildId && runtime.executedCode?.sourceSha===buildInfo?.sourceSha);
    const runtimeText=runtimeMatches
      ? `이 브라우저 탭에서 실행된 후보 코드(Build ID ${runtime.executedCode.buildId}, source SHA ${runtime.executedCode.sourceSha})와 공개 빌드가 일치하고 게임 초기화가 완료되었습니다. 실행 식별자만 sessionStorage에 기록하며 게임 저장은 읽지 않습니다.`
      : runtime?.initialized && runtime.executedCode
        ? `이 탭의 실행 식별 정보(Build ID ${runtime.executedCode.buildId || '미확인'}, source SHA ${runtime.executedCode.sourceSha || '미확인'})와 공개 빌드(Build ID ${buildInfo?.buildId || '미확인'}, source SHA ${buildInfo?.sourceSha || '미확인'})가 일치하지 않습니다. 요약은 공개 빌드 기준이며 실행 중인 코드에 적용됐다고 단정하지 않습니다.`
        : '현재 이 탭에서 실행된 후보 코드의 빌드 식별 및 게임 초기화는 확인되지 않았습니다. 요약은 공개 빌드 기준이며 실행 완료를 뜻하지 않습니다.';
    el('runtimeMessage').textContent=runtimeText;
  }

  function renderFactList(host,items) {
    host.replaceChildren();
    for(const [label,value] of items){
      const wrap=document.createElement('div');
      const dt=document.createElement('dt');dt.textContent=label;
      const dd=document.createElement('dd');dd.textContent=value;
      wrap.append(dt,dd);host.append(wrap);
    }
  }

  function resolveCurrentRecords() {
    if(!historyAvailable) return {state:'LOAD_ERROR',records:[]};
    if(!buildInfo || !manifest) return {state:'UNRESOLVED',records:[]};
    const identity=manifest.remediation;
    if(!manifest.build || manifest.build.id!==buildInfo.buildId || manifest.build.sourceSha!==buildInfo.sourceSha) {
      return {state:'UNRESOLVED',records:[]};
    }
    const workIds=[...new Set([identity?.id,...(Array.isArray(identity?.workIds)?identity.workIds:[])].filter(value=>typeof value==='string'&&value))];
    if(!workIds.length) return {state:'UNRESOLVED',records:[]};

    const publicCandidate=buildInfo.candidateId;
    const publicRunId=String(buildInfo.githubRun?.id || '');
    const pullRequestMatch=String(manifest.candidateSource?.pullRequest || '').match(/\/pull\/(\d+)/);
    const publicPullRequest=pullRequestMatch ? Number(pullRequestMatch[1]) : null;
    const selected=[];
    for(const workId of workIds) {
      const candidates=records.filter(record=>{
        if(record.workId!==workId) return false;
        if(publicCandidate && record.candidateId && record.candidateId!==publicCandidate) return false;
        if(publicPullRequest && record.pullRequest && Number(record.pullRequest)!==publicPullRequest) return false;
        return true;
      });
      if(!candidates.length) return {state:'UNRESOLVED',records:[]};
      const exactRun=candidates.filter(record=>{
        const recordedRuns=[
          record.pagesRunId,
          ...(record.deployments||[]).map(item=>item.pagesRunId)
        ].filter(Boolean).map(String);
        return publicRunId && recordedRuns.includes(publicRunId);
      });
      if(exactRun.length===1) selected.push(exactRun[0]);
      else if(exactRun.length>1) return {state:'UNRESOLVED',records:[]};
      else if(candidates.length===1) selected.push(candidates[0]);
      else return {state:'UNRESOLVED',records:[]};
    }
    if(selected.some(record=>!String(record.summary||'').trim())) return {state:'NO_SUMMARY',records:selected};
    return {state:'MATCH',records:selected};
  }

  function renderCurrentImprovement() {
    const state=el('improvementState');
    const host=el('improvementRecords');
    host.replaceChildren();
    const resolved=resolveCurrentRecords();
    if(resolved.state==='LOAD_ERROR') {
      state.textContent='개선 요약 자료를 불러오지 못했습니다. 버전 확인과 진단 복사 기능은 계속 사용할 수 있습니다.';
      return;
    }
    if(resolved.state==='NO_SUMMARY') {
      state.textContent='이 공개 빌드에 대응하는 기록은 있지만 개선 요약이 등록되어 있지 않습니다. 전체 개발 기록에서 세부 정보를 확인하세요.';
      appendCurrentRecordLink(host,resolved.records[0]);
      return;
    }
    if(resolved.state!=='MATCH') {
      state.textContent='현재 공개 빌드와 대응하는 개발 기록을 확인하지 못했습니다. 다른 기록을 임의로 대신 표시하지 않습니다.';
      return;
    }
    state.textContent='아래 내용은 현재 공개 빌드에 선언된 작업 코드와 일치하는 개발 기록입니다. 검증 상태는 각 기록에 등록된 결과를 따릅니다.';
    for(const record of resolved.records) {
      const section=document.createElement('article');
      section.className='improvement-record';
      const title=document.createElement('h4');title.textContent=`${record.workId} · ${record.title}`;
      const purpose=document.createElement('p');
      purpose.textContent=record.purposeDetail || record.summary;
      section.append(title,purpose);
      const list=document.createElement('ul');
      for(const change of (record.changes||[])) {
        const item=document.createElement('li');item.textContent=change;list.append(item);
      }
      if(list.childElementCount) section.append(list);
      const scope=document.createElement('p');
      scope.className='improvement-meta';
      scope.textContent=`적용 범위: ${record.targetMode==='DEVELOPER'?'개발자 모드':record.targetMode==='NORMAL'?'일반 모드':'전체 모드'} · 검증: ${stateLabel(record.status?.overall || 'UNVERIFIED')} · 사용자 검증: ${stateLabel(record.status?.userVerification || 'UNVERIFIED')}`;
      section.append(scope);
      if(record.knownIssues?.length) {
        const limits=document.createElement('ul');limits.className='improvement-limits';
        for(const issue of record.knownIssues) {const item=document.createElement('li');item.textContent=issue;limits.append(item);}
        section.append(limits);
      }
      appendCurrentRecordLink(section,record);
      host.append(section);
    }
  }

  function appendCurrentRecordLink(host,record) {
    if(!record) return;
    const link=document.createElement('a');
    link.className='record-link';
    link.href='#recordDetail';
    link.textContent='상세 개발 기록 보기';
    link.addEventListener('click',event=>{
      event.preventDefault();
      selectedRecordId=record.recordId;
      renderDetail(record);
      el('recordDetail').scrollIntoView({block:'start',behavior:'smooth'});
    });
    host.append(link);
  }

  async function getRunStatus(id) {
    if(!id) return {state:'UNVERIFIED'};
    try {
      const response=await fetch(`https://api.github.com/repos/ksh0080/estate-tictactoe/actions/runs/${encodeURIComponent(id)}`,{cache:'no-store',headers:{Accept:'application/vnd.github+json'}});
      if(!response.ok) return {state:response.status===404?'UNVERIFIED':'ERROR'};
      const run=await response.json();
      const state=run.status==='completed' ? (run.conclusion==='success'?'PASS':'FAIL') : 'PENDING';
      return {state,number:run.run_number,updatedAt:run.updated_at,htmlUrl:run.html_url,conclusion:run.conclusion};
    } catch { return {state:'ERROR'}; }
  }

  function readRuntime() {
    try {
      const value=sessionStorage.getItem(RUNTIME_KEY);
      return value ? JSON.parse(value) : null;
    } catch { return null; }
  }

  async function copyChecklist() {
    const values=[...el('verificationChecklist').querySelectorAll('select[data-check-id]')].map(select=>`${select.dataset.checkId}: ${stateLabel(select.value)}`);
    if(!values.length){el('checklistMessage').textContent='복사할 확인 항목이 없습니다.';return;}
    const text=[`DEV-HIST-01 임시 사용자 확인 (${buildInfo?.buildId || '빌드 미확인'})`,...values,'','이 선택은 공식 검증 상태나 게임 저장을 변경하지 않습니다.'].join('\n');
    el('checklistMessage').textContent=await copyText(text);
  }

  async function copyDiagnostics() {
    const runtime=readRuntime();
    const checks=lastVersionReport?.checks?.map(item=>({path:item.path,state:item.state,expected:item.expected,actual:item.actual})) || [];
    const clean={
      workId:'DEV-HIST-01',
      mode:'DEVELOPER',
      candidateId:buildInfo?.candidateId || null,
      sourceSha:buildInfo?.sourceSha || null,
      buildId:buildInfo?.buildId || null,
      pagesRunId:buildInfo?.githubRun?.id || null,
      normalStableMainSha:buildInfo?.normalStableMainSha || null,
      publicVersionState:lastVersionReport?.state || 'NOT_RUN',
      publicFileChecks:checks,
      runtime:runtime ? {state:runtime.state,initialized:Boolean(runtime.initialized),stage:runtime.stage,buildId:runtime.buildId,executedCode:runtime.executedCode,updatedAt:runtime.updatedAt} : {state:'NOT_RUN'},
      checkedAt:lastVersionReport?.checkedAt || null,
      note:'No save payload, account, access code, credentials, or personal data included.'
    };
    el('versionMessage').textContent=await copyText(JSON.stringify(clean,null,2));
  }

  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return '복사했습니다.'; }
    catch {
      const area=document.createElement('textarea'); area.value=text; area.setAttribute('readonly',''); area.style.position='fixed'; area.style.opacity='0'; document.body.append(area); area.select();
      const ok=document.execCommand('copy'); area.remove();
      return ok?'복사했습니다.':'자동 복사가 제한되어 있습니다. 화면의 결과를 선택해 복사하세요.';
    }
  }

  async function sha256(buffer) {
    const digest=await crypto.subtle.digest('SHA-256',buffer);
    return [...new Uint8Array(digest)].map(byte=>byte.toString(16).padStart(2,'0')).join('');
  }

  function sortedRecords() {
    return [...records].sort((a,b)=>{
      if(a.workId==='DEV-HIST-01') return -1;
      if(b.workId==='DEV-HIST-01') return 1;
      return String(latestDeployment(b)?.deployedAt || '').localeCompare(String(latestDeployment(a)?.deployedAt || '')) || a.title.localeCompare(b.title,'ko');
    });
  }
  function latestDeployment(record) { return [...(record.deployments || [])].sort((a,b)=>String(b.deployedAt || '').localeCompare(String(a.deployedAt || '')))[0] || null; }
  function stateLabel(state) { const key=state==='N/A'?'N_A':state; return states[key] || String(state || '미확인'); }
  function safeId(value) { return String(value).replace(/[^a-zA-Z0-9_-]/g,'-'); }
  function shortLink(url) { try { const parsed=new URL(url); return parsed.hostname==='github.com'?`${parsed.pathname.replace(/^\//,'')}`:parsed.hostname; } catch { return '근거 링크'; } }
  function safeError(error) { return String(error?.message || error || '알 수 없는 오류').replace(/[\r\n]/g,' ').slice(0,180); }
  function showPageError(error) { el('versionState').textContent='오류'; el('versionState').className='status-chip error'; el('versionMessage').textContent=`개발 히스토리 자료를 표시할 수 없습니다. ${safeError(error)}`; }
})();
