'use strict';

const query = new URLSearchParams(location.search);
const unlocked = DeveloperMode.unlocked();
const validSnapshot = unlocked && query.has('developer') && !query.has('tutorial') && Boolean(TestEconomy);
const validTutorial = unlocked && query.has('tutorial') && Boolean(Tutorial.open());

if (!validSnapshot && !validTutorial) {
  location.replace('../../developer/settings/');
} else {
  const load = source => new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = new URL(source, location.href).href;
    script.onload = resolve;
    script.onerror = () => reject(new Error('개발자 게임 UI 스크립트를 불러오지 못했습니다.'));
    document.head.append(script);
  });

  load('../../assets/property-presentation.js')
    .then(() => load('../../assets/game-graphics.js'))
    .then(() => load('../assets/game.js?v=scr-dd05-r1'))
    .catch(error => {
      document.body.textContent = error.message;
    });
}
