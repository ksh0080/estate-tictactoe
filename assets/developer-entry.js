'use strict';

const access = document.querySelector('#developerAccess');
const code = document.querySelector('#developerCode');
const message = document.querySelector('#developerAccessMessage');
document.querySelector('#launchDeveloper').onclick = () => access.showModal();
document.querySelector('#cancelDeveloper').onclick = () => access.close();
access.addEventListener('close',()=>{
  code.value='';
  message.textContent='';
});
document.querySelector('#developerAccessForm').addEventListener('submit',event=>{
  event.preventDefault();
  try {
    if (DeveloperMode.unlock(code.value)) {
      access.close();
      location.assign('../developer/');
      return;
    }
    message.textContent='접근 코드가 올바르지 않습니다.';
    code.select();
  } catch {
    message.textContent='브라우저에서 세션 저장소를 사용할 수 없습니다.';
  }
});
