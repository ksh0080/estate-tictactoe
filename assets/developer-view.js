'use strict';

const tutorialIntent = new URLSearchParams(location.search).get('tutorial');
if (tutorialIntent) document.querySelector('#cancelView').href='../tutorial/basic/';

const viewForm = document.querySelector('#viewForm');
viewForm.elements.view.value = GameView.defaultView();
viewForm.addEventListener('submit', event => {
  event.preventDefault();
  const message = document.querySelector('#viewMessage');
  const view = viewForm.elements.view.value;
  if (!GameView.isValid(view)) {
    message.textContent = '화면 유형을 선택하세요.';
    return;
  }
  try {
    if (tutorialIntent) {
      const url=new URL('../../game/',location.href);
      url.searchParams.set('tutorial',Tutorial.prepare(tutorialIntent));
      url.searchParams.set('view',view);
      location.assign(url);
      return;
    }
    const slot=GameSave.inspect('developer');
    if (!['empty','ended'].includes(slot.status) &&
        !confirm('새 테스트 게임의 첫 저장이 성공하면 기존 진행을 교체합니다. 시작할까요?')) return;
    const defaults = DefaultConfig.economy;
    const {economy, warning} = DeveloperMode.load(defaults);
    if (warning) throw new Error(warning);
    const url = DeveloperMode.launch('../../game/', economy, defaults);
    url.searchParams.set('view', view);
    url.searchParams.set('new','1');
    location.assign(url);
  } catch (error) {
    message.textContent = error.message;
  }
});

const continueTest=document.querySelector('#continueTest');
continueTest.hidden=Boolean(tutorialIntent);
if (!tutorialIntent) {
  GameSave.resumeButton(continueTest,'developer',slot=>{
    const url=DeveloperMode.launch('../../game/',slot.state.economy,DefaultConfig.economy);
    url.searchParams.set('save',GameSave.launchParameter(slot));
    if (slot.state.view) url.searchParams.set('view',slot.state.view);
    location.assign(url);
  });
}
