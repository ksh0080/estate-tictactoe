'use strict';
document.title += ' · v'+Config.version;
document.querySelector('#homeVersion').textContent='VERSION '+Config.version;
const confirmation = document.querySelector('#startConfirm');
document.querySelector('#start').onclick = () => {
  const slot=GameSave.inspect('normal');
  const warning=document.querySelector('#replaceGameWarning');
  warning.textContent=GameSave.replacementMessage(slot,'새 게임');
  warning.hidden=!warning.textContent;
  confirmation.showModal();
};
document.querySelector('#cancelStart').onclick = () => confirmation.close();
window.addEventListener('pagehide', () => confirmation.close());

GameSave.resumeButton(document.querySelector('#continueGame'),'normal',slot=>{
  location.assign('game/?save='+GameSave.launchParameter(slot));
});
