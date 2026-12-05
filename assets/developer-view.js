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
    const defaults = DefaultConfig.economy;
    const {economy, warning} = DeveloperMode.load(defaults);
    if (warning) throw new Error(warning);
    const url = DeveloperMode.launch('../../game/', economy, defaults);
    url.searchParams.set('view', view);
    location.assign(url);
  } catch (error) {
    message.textContent = error.message;
  }
});
