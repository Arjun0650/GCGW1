/* Moves the existing header "FREE SITE INSPECTION" anchor into a fixed layer.
   Desktop: interpolates its position/size between the hero and its header slot
   based on scroll position (0–300px), using requestAnimationFrame.
   Mobile (<= 767px): CSS runs a coordinated bottom swap — the primary button
   sits bottom-centre, then rises and fades while the Call / Discuss bar enters
   once the page is scrolled past 50px. */
(() => {
  const cta = document.querySelector('.site-head .nav-cta');
  const heroImg = document.querySelector('.hero-media img');
  if (!cta || !heroImg) return;

  const slot = document.createElement('span');
  slot.className = 'nav-cta-slot';
  slot.setAttribute('aria-hidden', 'true');
  const original = cta.getBoundingClientRect();
  slot.style.width = original.width + 'px';
  slot.style.height = original.height + 'px';
  cta.replaceWith(slot);
  cta.classList.add('cta-float');
  document.body.appendChild(cta);

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const lerp = (a, b, t) => a + (b - a) * t;
  let queued = false;
  let lastRun = 0;
  let mode = '';

  function update() {
    lastRun = performance.now();
    const isMobile = window.innerWidth <= 767;
    const scroll = window.scrollY || window.pageYOffset || 0;

    if (isMobile) {
      // Mobile: positions and the swap state come from cta-dock.css.
      if (mode !== 'mobile') cta.removeAttribute('style');
      mode = 'mobile';
      document.body.classList.remove('cta-docking');
      document.body.classList.toggle('scrolled', scroll > 50);
      cta.classList.remove('is-floating');
      return;
    }

    // Desktop: hero-to-header docking (unchanged behaviour).
    if (mode !== 'desktop') document.body.classList.remove('scrolled');
    mode = 'desktop';
    document.body.classList.remove('cta-docking');

    const slotRect = slot.getBoundingClientRect();
    if (!slotRect.width || !slotRect.height) return;
    const imgRect = heroImg.getBoundingClientRect();

    let t = Math.max(0, Math.min(1, scroll / 300));
    if (reduced.matches) t = scroll >= 150 ? 1 : 0;

    const startW = 420;
    const startH = 72;
    const startLeft = imgRect.left + (imgRect.width - startW) / 2;
    const startTop = imgRect.bottom - 30 - startH;

    cta.style.left = lerp(startLeft, slotRect.left, t) + 'px';
    cta.style.top = lerp(startTop, slotRect.top, t) + 'px';
    cta.style.width = lerp(startW, slotRect.width, t) + 'px';
    cta.style.height = lerp(startH, slotRect.height, t) + 'px';
    cta.style.borderRadius = lerp(999, 4, t) + 'px';
    cta.style.fontSize = lerp(15, 11.5, t) + 'px';
    cta.style.letterSpacing = lerp(0.08, 0.04, t) + 'em';
    cta.style.boxShadow = t < 0.02
      ? '0 12px 32px rgba(17, 17, 17, .28), 0 2px 8px rgba(17, 17, 17, .14)'
      : 'none';
    cta.classList.toggle('is-floating', t < 0.02 && !reduced.matches);
  }

  const request = () => {
    if (!('requestAnimationFrame' in window) || document.hidden) { update(); return; }
    if (queued) {
      if (performance.now() - lastRun < 32) return;
      queued = false;
    }
    queued = true;
    const fire = () => { if (queued) { queued = false; update(); } };
    requestAnimationFrame(fire);
    setTimeout(fire, 40);
  };
  window.addEventListener('scroll', request, { passive: true });
  window.addEventListener('resize', request);
  window.addEventListener('orientationchange', request);
  reduced.addEventListener?.('change', request);
  request();
})();
