/* Mobile slide-in navigation. Desktop behaviour is deliberately untouched. */
(() => {
  const query = window.matchMedia('(max-width: 960px)');
  const nav = document.querySelector('.main-nav');
  const menu = document.querySelector('.menu-button');
  const close = document.querySelector('.nav-close');
  const overlay = document.querySelector('.nav-overlay');
  if (!nav || !menu) return;

  const setOpen = open => {
    nav.classList.toggle('open', open);
    menu.setAttribute('aria-expanded', String(open));
    document.body.classList.toggle('nav-open', open);
    if (overlay) overlay.hidden = !open;
    if (open) close?.focus({ preventScroll: true });
    else menu.focus({ preventScroll: true });
  };

  document.addEventListener('click', event => {
    if (!query.matches) return;
    if (event.target.closest('.menu-button')) {
      event.preventDefault();
      event.stopImmediatePropagation();
      setOpen(!nav.classList.contains('open'));
      return;
    }
    if (event.target.closest('.nav-close') || (overlay && event.target === overlay)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      setOpen(false);
      return;
    }
    if (nav.classList.contains('open') && event.target.closest('.main-nav a')) setOpen(false);
  }, true);

  document.querySelectorAll('.mobile-services-toggle').forEach(button => {
    button.addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();
      const group = button.closest('.mobile-services-group');
      const menu = group?.querySelector('.mobile-services-menu');
      if (!menu) return;
      const open = menu.hidden;
      menu.hidden = !open;
      button.setAttribute('aria-expanded', String(open));
      button.textContent = open ? '−' : '+';
    });
  });

  document.addEventListener('keydown', event => {
    if (query.matches && event.key === 'Escape' && nav.classList.contains('open')) setOpen(false);
  });
  query.addEventListener?.('change', () => setOpen(false));
})();
