/* GCGW premium industrial heading treatment and scroll reveals.
   Progressive enhancement: content stays visible if this script never runs. */
(() => {
  if (window.__gcgwPremiumLoaded) return;
  window.__gcgwPremiumLoaded = true;

  const root = document.documentElement;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (reduced.matches) {
    root.classList.add('reduce-motion');
    return;
  }
  if (!('IntersectionObserver' in window)) return;
  root.classList.add('reveal-ready');

  const ACCENT_WORDS = new Set([
    'strength', 'restoring', 'expertise', 'engineering', 'engineered',
    'services', 'service', 'projects', 'project', 'inspection',
    'handover', 'vision', 'mission', 'commitment', 'leadership',
    'contact', 'people', 'work', 'specialised', 'specialized',
    'rehabilitation', 'guniting', 'industrial', 'durability'
  ]);
  const SKIP_WORDS = new Set(['a', 'an', 'the', 'of', 'to', 'in', 'on', 'for', 'and', 'or', 'from', 'with', 'at', 'is', 'are', 'our', 'your', 'every', 'how', 'what', 'who']);

  const tokens = text => text.split(/(\s+)/).filter(part => part.length > 0);

  function pickAccent(words) {
    const lower = words.map(w => w.replace(/[^\w]/g, '').toLowerCase());
    for (let i = 0; i < lower.length; i += 1) {
      if (ACCENT_WORDS.has(lower[i])) return i;
    }
    for (let i = lower.length - 1; i >= 0; i -= 1) {
      if (lower[i].length > 3 && !SKIP_WORDS.has(lower[i])) return i;
    }
    return -1;
  }

  function splitHeading(heading) {
    if (heading.dataset.premiumSplit === '1') return;
    heading.dataset.premiumSplit = '1';
    heading.classList.add('premium-heading');
    if (heading.closest('.page-hero, .cta-band, .quotes, .contact-band')) {
      heading.classList.add('is-on-dark');
    }

    let index = 0;
    const nodes = [...heading.childNodes].filter(node => node.nodeType === Node.TEXT_NODE && node.textContent.trim());
    if (!nodes.length) return;
    const allWords = nodes.flatMap(node => tokens(node.textContent).filter(t => !/^\s+$/.test(t)));
    const accentIndex = pickAccent(allWords);

    nodes.forEach(node => {
      const frag = document.createDocumentFragment();
      tokens(node.textContent).forEach(token => {
        if (/^\s+$/.test(token)) {
          frag.appendChild(document.createTextNode(token));
          return;
        }
        const span = document.createElement('span');
        span.className = 'reveal-word';
        span.style.setProperty('--i', String(index));
        if (index === accentIndex) span.classList.add('accent-word');
        span.textContent = token;
        frag.appendChild(span);
        index += 1;
      });
      node.replaceWith(frag);
    });
  }

  const headings = [...new Set([...document.querySelectorAll('main h1, main h2')])];
  headings.forEach(splitHeading);

  /* Hero statement: cinematic word mask, synchronised with entrance */
  const statement = document.querySelector('.hero-statement');
  if (statement) {
    const lines = [...statement.children].filter(el => el.tagName === 'SPAN');
    let lineIndex = 0;
    lines.forEach(line => {
      const words = tokens(line.textContent.trim()).filter(t => !/^\s+$/.test(t));
      line.textContent = '';
      words.forEach((word, i) => {
        if (i > 0) line.appendChild(document.createTextNode(' '));
        const span = document.createElement('span');
        span.className = 'reveal-word' + (word.toLowerCase() === 'layer' ? ' accent-word' : '');
        span.style.setProperty('--i', String(lineIndex + i));
        span.textContent = word;
        line.appendChild(span);
      });
      lineIndex += words.length;
    });
    requestAnimationFrame(() => statement.classList.add('is-visible'));
  }

  /* Staggered service rows, process steps and About timeline */
  document.querySelectorAll('.service-index, .process-list, .about-timeline').forEach(group => {
    [...group.children].forEach((child, i) => child.style.setProperty('--i', String(i)));
  });

  const targets = [...document.querySelectorAll('.premium-heading, .service-index, .process-list, .about-timeline')]
    .filter(el => !el.closest('.hero'));

  const reveal = el => {
    el.classList.add('is-visible');
    observer.unobserve(el);
  };

  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting) reveal(entry.target);
    });
  }, { threshold: 0.02 });

  targets.forEach(el => observer.observe(el));

  // Fallback for fast scrolling or short viewports: reveal anything currently
  // intersecting or already scrolled past so content is never left hidden.
  let checkQueued = false;
  function checkVisible() {
    checkQueued = false;
    for (const el of targets) {
      if (el.classList.contains('is-visible')) continue;
      const rect = el.getBoundingClientRect();
      if (rect.top < window.innerHeight && rect.bottom > 0) reveal(el);
    }
    if (!targets.some(el => !el.classList.contains('is-visible'))) stopChecks();
  }
  function onScroll() {
    if (checkQueued) return;
    checkQueued = true;
    requestAnimationFrame(checkVisible);
  }
  const stopChecks = () => {
    window.removeEventListener('scroll', onScroll);
    window.clearInterval(safetyTimer);
  };
  const safetyTimer = window.setInterval(checkVisible, 600);
  window.addEventListener('scroll', onScroll, { passive: true });
  checkVisible();
})();
