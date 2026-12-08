'use strict';

(() => {
  const developerEntry = new URL(location.href).searchParams.get('entry') === 'developer';
  const returnPath = developerEntry ? '../developer/guide/' : '../';
  const positionKey = 'estate.rulebook.position.' + (developerEntry ? 'developer' : 'normal');
  const close = document.querySelector('#guideClose');
  close.href = returnPath;
  if (developerEntry) {
    close.textContent = '닫기 · 게임 안내';
    close.setAttribute('aria-label', close.textContent);
  }

  const sheets = [...document.querySelectorAll('.reader-page')];
  const book = document.querySelector('#readerPages');
  const previous = document.querySelector('#previousPage');
  const next = document.querySelector('#nextPage');
  const position = document.querySelector('#readerPosition');
  const spread = matchMedia('(min-width: 48rem) and (orientation: landscape)');
  let saved;
  try { saved = localStorage.getItem(positionKey); } catch { /* Reading remains available. */ }
  const byId = id => sheets.findIndex(sheet => sheet.id === id);
  let current = Math.max(0, byId(location.hash.slice(1) || saved));

  function show(index, moveFocus = false) {
    current = index;
    const paired = spread.matches && index > 0 && index < sheets.length - 1;
    const first = paired && index % 2 === 0 ? index - 1 : index;
    const last = paired ? first + 1 : first;
    book.toggleAttribute('data-spread', paired);
    sheets.forEach((sheet, i) => { sheet.hidden = i < first || i > last; });
    previous.disabled = first === 0;
    next.disabled = last === sheets.length - 1;
    previous.dataset.target = Math.max(0, first - 1);
    next.dataset.target = Math.min(sheets.length - 1, last + 1);
    position.textContent = (first === last ? first + 1 : (first + 1) + '–' + (last + 1)) + ' / ' + sheets.length;
    try { localStorage.setItem(positionKey, sheets[index].id); } catch { /* No persistence in this context. */ }
    if (moveFocus) {
      if (location.hash) history.replaceState(history.state, '', location.pathname + location.search);
      window.scrollTo(0, 0);
      sheets[index].querySelector('h1, h2').focus({preventScroll: true});
    }
  }
  function returnToEntry() {
    if (document.referrer && new URL(document.referrer).pathname === new URL(returnPath, location.href).pathname
      && new URL(document.referrer).origin === location.origin) history.back();
    else location.replace(returnPath);
  }

  close.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    returnToEntry();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') returnToEntry();
  });
  for (const button of [previous, next]) {
    button.addEventListener('click', () => show(Number(button.dataset.target), true));
  }
  document.querySelectorAll('[data-page-link]').forEach(link => link.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    show(byId(link.hash.slice(1)), true);
  }));
  spread.addEventListener('change', () => show(current));
  document.querySelector('.reader-footer').hidden = false;
  show(current);

  document.querySelector('[data-work-example]').insertAdjacentHTML('afterbegin', workToken(1) + workToken(0));

  function sceneTile({owner, type, grade, maintained, listed, level} = {}) {
    return boardSlot() + (owner ? ownershipTile(owner) : '') +
      (type === undefined ? '' : coin(50, 50, 31.25, type, level, grade === 'D')) +
      (grade ? gradeSymbol(grade) : '') + (maintained ? maintenanceSymbol() : '') + (listed ? listingSymbol() : '');
  }
  function tileAt(tile, x, y) {
    return `<g transform="translate(${x} ${y})">${sceneTile(tile)}</g>`;
  }
  function diagramBoard(tiles, winning = false) {
    return boardFrame() + Array.from({length: 9}, (_, index) =>
      tileAt(tiles[index], 6 + index % 3 * 104, 6 + Math.floor(index / 3) * 104)).join('') +
      (winning ? rect(6, 6, 308, 100, 4, 'none', '#41634D', 4) : '');
  }
  const diagrams = {
    cover: [320, 325, diagramBoard([{owner: 1, type: 0}, {}, {owner: 2, type: 2}, {},
      {owner: 1, type: 3}, {}, {}, {owner: 2}, {owner: 1, type: 1}])],
    win: [320, 325, diagramBoard([{owner: 1, type: 0}, {owner: 1, type: 3}, {owner: 1, type: 1},
      {owner: 2, type: 0}], true)],
    sequence: [320, 100, [{}, {owner: 1}, {owner: 1, type: 0}].map((tile, i) => tileAt(tile, i * 110, 0)).join('')],
    ownership: [320, 100, [{}, {owner: 1}, {owner: 2}].map((tile, i) => tileAt(tile, i * 110, 0)).join('')],
    coins: [320, 76, [0, 3, 2, 1].map((type, i) => coin(40 + i * 80, 36, 29, type)).join('')],
    status: [320, 100, [{owner: 1, type: 3, grade: 'A', maintained: true},
      {owner: 2, type: 2, grade: 'B', listed: true}, {owner: 1, type: 1, grade: 'D'}]
      .map((tile, i) => tileAt(tile, i * 110, 0)).join('')],
    influence: [320, 76, [1, 3, 2].map((type, i) => coin(40 + i * 120, 36, 29, type)).join('') +
      '<path d="M80 37h40l-8-7m8 7-8 7m88-7h40l-8-7m8 7-8 7" fill="none" stroke="#237A78" stroke-width="3"/>']
  };
  document.querySelectorAll('[data-diagram]').forEach(svg => {
    const [width, height, markup] = diagrams[svg.dataset.diagram];
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.setAttribute('width', width);
    svg.setAttribute('height', height);
    svg.innerHTML = markup;
  });
})();
