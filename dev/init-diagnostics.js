'use strict';

(() => {
  let stage = 'INIT-02';
  let failed = false;

  function fail(code, detail='') {
    if (failed || document.documentElement.dataset.gameInit === 'complete') return;
    failed = true;
    document.documentElement.dataset.gameInit = 'failed';
    const panel = document.querySelector('#developerInitError');
    if (!panel) return;
    panel.hidden = false;
    panel.textContent = `게임 초기화에 실패했습니다. 단계: ${stage} · 오류 코드: ${code} · 후보: SCR-DD05-R2${detail ? ` · ${detail}` : ''}`;
  }

  window.__estateGameInit = {
    setStage(value) {
      stage = value;
      document.documentElement.dataset.gameInit = value;
    },
    complete() {
      stage = 'INIT-10';
      document.documentElement.dataset.gameInit = 'complete';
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
