'use strict';
document.title += ' · v'+Config.version;
document.querySelector('#homeVersion').textContent='VERSION '+Config.version+' · Developer Mode Update';
const confirmation = document.querySelector('#startConfirm');
document.querySelector('#start').onclick = () => confirmation.showModal();
document.querySelector('#cancelStart').onclick = () => confirmation.close();
window.addEventListener('pagehide', () => confirmation.close());
