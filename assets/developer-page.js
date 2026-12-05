'use strict';

const developerSettings = new URL('../settings/', document.currentScript.src);

window.addEventListener('pageshow', () => {
  const page = document.querySelector('main');
  const unlocked = DeveloperMode.unlocked();
  page.hidden = !unlocked;
  if (!unlocked) location.replace(developerSettings);
});
