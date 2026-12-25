/* Independent mobile navigation controller.
   Builds its own DOM; desktop navigation is not touched. */
(() => {
  if (document.querySelector('.mobile-menu-root')) return;

  const services = [
    ['Guniting', '/services/guniting/'],
    ['Structural Repairs', '/services/structural-repairs/'],
    ['Concrete Rehabilitation', '/services/concrete-rehabilitation/'],
    ['Grouting & Crack Treatment', '/services/grouting-crack-treatment/'],
    ['Specialised Civil Works', '/services/specialised-civil-works/'],
    ['Soil Anchoring', '/services/soil-anchoring/'],
    ['Sand Blasting Work', '/services/sand-blasting/'],
    ['Painting of MS Structures', '/services/ms-structure-painting/']
  ];

  const logo = '<img src="/assets/img/gcgw-logo.webp" alt="GCGW logo"><span><strong>GCGW</strong><small>Gopal Chavan Guniting Work</small></span>';
  const root = document.createElement('div');
  root.className = 'mobile-menu-root';
  root.innerHTML = `
    <header class="mm-header">
      <a class="mm-brand" href="/" aria-label="GCGW home">${logo}</a>
      <button class="mm-hamburger" type="button" aria-label="Open navigation" aria-expanded="false" aria-controls="mm-panel"><span aria-hidden="true"></span></button>
    </header>
    <div class="mm-panel" id="mm-panel" role="dialog" aria-modal="true" aria-label="Site navigation" aria-hidden="true" inert>
      <div class="mm-panel-top">
        <span class="mm-brand" aria-hidden="true">${logo}</span>
        <button class="mm-close" type="button" aria-label="Close navigation">×</button>
      </div>
      <nav class="mm-nav" aria-label="Mobile navigation">
        <a href="/">Home</a>
        <a href="/about/">About Us</a>
        <div class="mm-services">
          <a class="mm-services-link" href="/services/">Services</a>
          <button class="mm-services-toggle" type="button" aria-label="Toggle services submenu" aria-expanded="false" aria-controls="mm-services-menu">+</button>
          <div class="mm-services-menu" id="mm-services-menu" hidden>
            ${services.map(([name, href]) => `<a href="${href}">${name}</a>`).join('')}
          </div>
        </div>
        <a href="/how-we-work/">How We Work</a>
        <a href="/projects/">Projects</a>
        <a href="/team/">Team</a>
        <a href="/contact/">Contact</a>
        <a class="mm-cta" href="/contact/">FREE SITE INSPECTION</a>
        <a class="mm-vouch" href="https://vouch-website-omega.vercel.app/" target="_blank" rel="noopener noreferrer">Visit Vouch ↗</a>
      </nav>
    </div>`;
  document.body.prepend(root);

  const panel = root.querySelector('.mm-panel');
  const hamburger = root.querySelector('.mm-hamburger');
  const closeButton = root.querySelector('.mm-close');
  const servicesToggle = root.querySelector('.mm-services-toggle');
  const servicesMenu = root.querySelector('.mm-services-menu');

  const setOpen = (open, restoreFocus = true) => {
    panel.classList.toggle('is-open', open);
    // inert removes closed-menu links from the tab order and blocks pointer events.
    panel.inert = !open;
    panel.setAttribute('aria-hidden', String(!open));
    hamburger.setAttribute('aria-expanded', String(open));
    document.body.classList.toggle('mm-open', open);
    if (open) closeButton.focus({ preventScroll: true });
    else if (restoreFocus) hamburger.focus({ preventScroll: true });
  };

  hamburger.addEventListener('click', event => {
    event.preventDefault();
    event.stopPropagation();
    setOpen(true);
  });
  closeButton.addEventListener('click', event => {
    event.preventDefault();
    event.stopPropagation();
    setOpen(false);
  });
  servicesToggle.addEventListener('click', event => {
    event.preventDefault();
    event.stopPropagation();
    const open = servicesMenu.hidden;
    servicesMenu.hidden = !open;
    servicesToggle.setAttribute('aria-expanded', String(open));
    servicesToggle.textContent = open ? '−' : '+';
  });
  // Navigation links must close the drawer and unlock scrolling before the
  // browser performs its normal navigation or same-page hash scroll.
  panel.querySelectorAll('a').forEach(link => {
    link.addEventListener('click', () => setOpen(false, false));
  });
  panel.addEventListener('click', event => {
    if (event.target.closest('a, button')) return;
    setOpen(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && panel.classList.contains('is-open')) setOpen(false);
  });
  const query = window.matchMedia('(min-width: 768px)');
  query.addEventListener?.('change', event => { if (event.matches) setOpen(false); });
})();
