'use strict';

(() => {
  const runtimeKey = 'estate-tictactoe.dev-history-runtime';
  let stage = 'INIT-02';
  let failed = false;
  let buildInfo = null;
  let executedCode = null;

  const buildInfoRequest = fetch(new URL('../build-info.json', location.href), {cache:'no-store'})
    .then(response => response.ok ? response.json() : null)
    .then(value => { buildInfo = value; persistRuntime(); })
    .catch(() => null);

  function persistRuntime(state) {
    try {
      const value = {
        mode: 'DEVELOPER',
        state: state || (failed ? 'failed' : document.documentElement.dataset.gameInit || 'starting'),
        initialized: document.documentElement.dataset.gameInit === 'complete',
        stage,
        candidateId: buildInfo?.candidateId || null,
        sourceSha: buildInfo?.sourceSha || null,
        buildId: buildInfo?.buildId || null,
        executedCode,
        updatedAt: new Date().toISOString()
      };
      sessionStorage.setItem(runtimeKey, JSON.stringify(value));
    } catch { /* History runtime evidence is optional and is never game-save data. */ }
  }

  document.documentElement.dataset.gameInit = stage;
  persistRuntime('starting');

  function fail(code, detail='') {
    if (failed || document.documentElement.dataset.gameInit === 'complete') return;
    failed = true;
    document.documentElement.dataset.gameInit = 'failed';
    persistRuntime('failed');
    const panel = document.querySelector('#developerInitError');
    if (!panel) return;
    panel.hidden = false;
    panel.textContent = `게임 초기화에 실패했습니다. 단계: ${stage} · 오류 코드: ${code} · 후보: SCR-DD05-R3${detail ? ` · ${detail}` : ''}`;
  }

  window.__estateGameInit = {
    setStage(value) {
      stage = value;
      document.documentElement.dataset.gameInit = value;
      persistRuntime();
    },
    identifyCandidate(code) {
      executedCode = code && typeof code === 'object' ? code : null;
      persistRuntime();
    },
    complete() {
      stage = 'INIT-10';
      document.documentElement.dataset.gameInit = 'complete';
      Promise.resolve(buildInfoRequest).finally(() => persistRuntime('complete'));
    },
    isFailed() {
      return failed;
    },
    fail
  };

  window.addEventListener('error', event => {
    const resource = event.target && event.target !== window;
    if (resource && event.target.tagName !== 'SCRIPT') return;
    const name = resource ? event.target.src || event.target.href : '';
    const file = name ? new URL(name, location.href).pathname.split('/').pop() : '';
    fail(resource ? 'INIT-ASSET' : 'INIT-RUNTIME', file);
  }, true);
  window.addEventListener('unhandledrejection', () => fail('INIT-ASYNC'));
})();
