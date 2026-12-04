'use strict';

window.addEventListener('pageshow', () => {
  const page = document.querySelector('main');
  const unlocked = DeveloperMode.unlocked();
  page.hidden = !unlocked;
  if (!unlocked) location.replace('../../settings/');
});
