'use strict';

async function loadDeveloperGuide() {
  const intro = document.querySelector('[data-guide-intro]');
  const rules = document.querySelector('[data-guide-rules]');
  try {
    const source = new URL('../../guide/', location.href);
    const response = await fetch(source);
    if (!response.ok) throw new Error('Guide unavailable');
    const guide = new DOMParser().parseFromString(await response.text(), 'text/html');
    intro.textContent = guide.querySelector('[data-guide-intro]').textContent;
    rules.href = new URL(guide.querySelector('[data-guide-rules]').getAttribute('href'), source);
    rules.hidden = false;
  } catch {
    intro.textContent = '게임 안내 자료를 불러오지 못했습니다. 새로고침하여 다시 시도해 주세요.';
  }
}

if (DeveloperMode.unlocked()) loadDeveloperGuide();
