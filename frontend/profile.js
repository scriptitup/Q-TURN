(() => {
  'use strict';

  const button = document.querySelector('[data-profile-button]');
  const panel = document.querySelector('[data-profile-panel]');
  if (!button || !panel) return;

  let settings = {};
  try {
    settings = JSON.parse(localStorage.getItem('qturn-settings') || '{}');
  } catch (error) {
    console.error('Could not read saved profile settings.', error);
  }

  let role = 'customer';
  try {
    role = localStorage.getItem('qturn-role') === 'host' ? 'host' : 'customer';
  } catch (error) {
    console.error('Could not read the selected profile role.', error);
  }

  const profile = settings[role] || {};
  const name = profile.name || profile.orgName || 'Your profile';
  const email = profile.email || 'Email not set';
  panel.querySelector('[data-profile-name]').textContent = name;
  panel.querySelector('[data-profile-role]').textContent = role === 'host' ? 'Host account' : 'Customer account';
  panel.querySelector('[data-profile-email]').textContent = email;

  const setOpen = open => {
    button.setAttribute('aria-expanded', String(open));
    panel.hidden = !open;
  };

  button.addEventListener('click', () => {
    setOpen(button.getAttribute('aria-expanded') !== 'true');
  });

  document.addEventListener('click', event => {
    if (!event.target.closest('[data-profile]')) setOpen(false);
  });

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      setOpen(false);
      button.focus();
    }
  });
})();
