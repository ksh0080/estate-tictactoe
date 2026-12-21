'use strict';

window.__estateGameInit?.setStage('INIT-03');
const query = new URLSearchParams(location.search);
const unlocked = DeveloperMode.unlocked();
const validSnapshot = unlocked && query.has('developer') && !query.has('tutorial') && Boolean(TestEconomy);
const validTutorial = unlocked && query.has('tutorial') && Boolean(Tutorial.open());

if (!validSnapshot && !validTutorial) {
  location.replace('../../developer/settings/');
} else {
  const load = (source, stage) => new Promise((resolve, reject) => {
    window.__estateGameInit?.setStage(stage);
    const script = document.createElement('script');
    script.src = new URL(source, location.href).href;
    script.onload = () => window.__estateGameInit?.isFailed()
      ? reject(new Error('개발자 게임 초기화 중 스크립트 실행 오류가 발생했습니다.'))
      : resolve();
    script.onerror = () => reject(new Error('개발자 게임 UI 스크립트를 불러오지 못했습니다.'));
    document.head.append(script);
  });

  load('../../assets/property-presentation.js', 'INIT-04')
    .then(() => load('../../assets/game-graphics.js', 'INIT-04'))
    .then(() => load('../assets/game.js?v=scr-layout-sys-final', 'INIT-05'))
    .catch(error => {
      window.__estateGameInit?.fail('INIT-LOAD', error.message);
    });
}
