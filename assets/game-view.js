'use strict';

const GameView = (() => {
  const labels = {
    portrait: '모바일 세로형',
    landscape: '모바일 가로형',
    desktop: 'PC형'
  };

  function isMobile() {
    const {userAgent, userAgentData, maxTouchPoints, platform} = navigator;
    return userAgentData?.mobile === true || /Android|iPhone|iPad|iPod|Mobile/i.test(userAgent) ||
      (maxTouchPoints > 0 && (platform === 'MacIntel' || matchMedia('(pointer: coarse) and (hover: none)').matches));
  }

  const mobileView = orientation => orientation.matches ? 'portrait' : 'landscape';
  function defaultView() {
    return isMobile() ? mobileView(matchMedia('(orientation: portrait)')) : 'desktop';
  }

  const isValid = view => Object.hasOwn(labels, view);

  function applyDeveloperLayout() {
    const play = document.querySelector('#play');
    const board = play.querySelector('.boardwrap');
    const notice = play.querySelector('#viewLayoutNotice');
    board.before(play.querySelector('#deed'));
    const url = new URL(location.href);
    const requested = url.searchParams.get('view');

    function applyView(view) {
      play.dataset.view = view;
      notice.hidden = view === 'portrait';
      notice.textContent = view === 'portrait' ? '' : labels[view]+' · 공통 임시 레이아웃';
    }

    applyView(isValid(requested) ? requested : 'portrait');
    if (isMobile()) {
      const orientation = matchMedia('(orientation: portrait)');
      orientation.addEventListener('change', () => {
        const view = mobileView(orientation);
        applyView(view);
        const current = new URL(location.href);
        current.searchParams.set('view', view);
        history.replaceState(history.state, '', current);
      });
    }
  }

  return {defaultView, isValid, applyDeveloperLayout};
})();
