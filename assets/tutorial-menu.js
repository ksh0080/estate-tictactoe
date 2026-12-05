'use strict';

window.addEventListener('pageshow', () => {
  const savedTutorial = Tutorial.progress();
  document.querySelector('[href$="?tutorial=resume"]').hidden = !savedTutorial;
  document.querySelector('[href$="?tutorial=restart"]').hidden = !savedTutorial;
  document.querySelector('#chapterStatus').textContent =
    'CH01 · 토지 매입과 일반 건물 건설'+(Tutorial.completed()?' · 완료 기록 있음':'');
});
