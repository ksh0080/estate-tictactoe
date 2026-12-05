'use strict';

window.addEventListener('pageshow', () => {
  const savedTutorial = Tutorial.progress();
  document.querySelector('[href$="?tutorial=resume"]').hidden = !savedTutorial;
  document.querySelector('[href$="?tutorial=restart"]').hidden = !savedTutorial;
  const list=document.querySelector('#chapterStatus');
  const titles=['토지 매입과 일반 건물 건설','건물 운영과 관리','투자와 자산 관리'];
  list.replaceChildren(...Tutorial.chapters.map((chapter,index)=>{
    const item=document.createElement('li');
    item.textContent=chapter+' · '+titles[index]+(Tutorial.completed(chapter)?' · 완료 기록 있음':'');
    return item;
  }));
  const later=document.createElement('li');
  later.textContent='CH04~07 · 준비 중';
  list.append(later);
});
