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

  function placeSystemPanels() {
    const play = document.querySelector('#play');
    const management = document.querySelector('#managementPanel');
    const drawer = document.querySelector('#drawer');
    const right = play.querySelector('.landscape-right');
    const access = play.querySelector('.access');
    const docked = play.dataset.dock === 'true';
    const desktop = play.dataset.view === 'desktop';

    if (!management.closest('#reviewContent')) {
      if (docked) {
        if (management.parentElement!==right) right.append(management);
      } else {
        const anchor = play.dataset.view==='landscape' ? play.querySelector('.landscape-left')
          : desktop ? play.querySelector('#gameVersion') : access;
        if (management.nextSibling!==anchor) {
          anchor.before(management);
          if (desktop && !management.hidden) management.scrollIntoView({block:'nearest'});
        }
      }
    }
    if (!drawer.closest('#reviewContent')) {
      if (docked || desktop && drawer.dataset.systemPanel==='trade') {
        const host = docked ? right : play;
        if (drawer.parentElement!==host) {
          host.append(drawer);
          if (!docked && !drawer.hidden) drawer.scrollIntoView({block:'nearest'});
        }
      } else if (drawer.parentElement!==document.body) {
        document.querySelector('#drawerBackdrop').after(drawer);
      }
    }
  }

  function applyDeveloperLayout(onLayoutChange) {
    const play = document.querySelector('#play');
    const board = play.querySelector('.boardwrap');
    const requested = new URLSearchParams(location.search).get('view');
    play.querySelector('.top').append(play.querySelector('#developerGameBadge'));
    const left = document.createElement('div');
    const right = document.createElement('div');
    const dockSpace = matchMedia('(min-width: 1120px) and (min-height: 560px)');
    left.className = 'landscape-left';
    right.className = 'landscape-right';

    function place(selector, column) {
      const node = play.querySelector(selector);
      const slot = document.createComment(selector);
      node.before(slot);
      return {node, slot, column};
    }

    const modules = [
      ...['.rival','.player-property','#turn','#rivalActivity','.turn-buttons','.access'].map(selector=>place(selector,left)),
      ...['.actions','#deed','#actionPanel','#tutorialPanel'].filter(selector=>play.querySelector(selector)).map(selector=>place(selector,right))
    ];

    function updatePanels() {
      const focused = document.activeElement;
      play.dataset.dock = String(play.dataset.view==='desktop' && dockSpace.matches);
      placeSystemPanels();
      onLayoutChange();
      if (focused !== document.activeElement && focused?.isConnected) focused.focus({preventScroll:true});
    }

    function applyView(view) {
      const columns = view !== 'portrait';
      const hadColumns = Boolean(play.dataset.view && play.dataset.view !== 'portrait');
      const focused = document.activeElement;
      play.dataset.view = view;
      if (columns && !hadColumns) {
        board.before(left);
        board.after(right);
        for (const {node,column} of modules) column.append(node);
      } else if (hadColumns && !columns) {
        for (const {node,slot} of modules) slot.after(node);
      }

      // Rehome live panels before detaching a column. Review keeps its borrowed panels.
      updatePanels();
      if (!columns) {
        left.remove();
        right.remove();
      }
      if (focused !== document.activeElement && focused?.isConnected) focused.focus({preventScroll:true});
    }

    dockSpace.addEventListener('change', () => {
      if (play.dataset.view==='desktop') updatePanels();
    });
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

  return {defaultView, isValid, applyDeveloperLayout, placeSystemPanels};
})();
