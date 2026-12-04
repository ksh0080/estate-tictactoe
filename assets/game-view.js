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

  function applyDeveloperLayout(onLayoutChange) {
    const play = document.querySelector('#play');
    const board = play.querySelector('.boardwrap');
    const notice = play.querySelector('#viewLayoutNotice');
    board.before(play.querySelector('#deed'));
    const requested = new URLSearchParams(location.search).get('view');
    const top = play.querySelector('.top');
    const management = play.querySelector('#managementPanel');
    const left = document.createElement('div');
    const right = document.createElement('div');
    left.className = 'landscape-left';
    right.className = 'landscape-right';

    function place(selector, column) {
      const node = play.querySelector(selector);
      const slot = document.createComment(selector);
      node.before(slot);
      return {node, slot, column};
    }

    const modules = [
      place('#developerGameBadge', top),
      ...['.rival','.player-property','#turn','#rivalActivity','.turn-buttons','.access'].map(selector=>place(selector,left)),
      ...['.actions','#deed','#actionPanel'].map(selector=>place(selector,right))
    ];

    function applyView(view) {
      const landscape = view === 'landscape';
      const wasLandscape = play.dataset.view === 'landscape';
      const focused = document.activeElement;
      play.dataset.view = view;
      if (landscape && !wasLandscape) {
        board.before(left);
        board.after(right);
        for (const {node,column} of modules) column.append(node);
      } else if (wasLandscape && !landscape) {
        for (const {node,slot} of modules) slot.after(node);
        left.remove();
        right.remove();
      }

      notice.hidden = view !== 'desktop';
      notice.textContent = view === 'desktop' ? labels[view]+' · 공통 임시 레이아웃' : '';
      if (landscape !== wasLandscape) {
        // A panel borrowed by turn review stays in the dialog until the review closes.
        if (management.parentElement===play) (landscape ? left : play.querySelector('.access')).before(management);
        onLayoutChange();
        if (focused !== document.activeElement && focused?.isConnected) focused.focus({preventScroll:true});
      }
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
