/* Trigger the hanging stat card drop and number count-up once when the
   section enters view. */
(() => {
  const proof = document.querySelector('.proof');
  if (!proof) return;

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const numbers = [...proof.querySelectorAll('.proof-grid strong')];
  let counted = false;

  function countUp(element, delay) {
    const finalText = element.dataset.target || element.textContent.trim();
    const match = finalText.match(/^(\d+)(\+?)$/);
    if (!match || reduced.matches) { element.textContent = finalText; return; }
    const target = Number(match[1]);
    const suffix = match[2];
    const duration = 1100;
    let start = 0;
    setTimeout(() => {
      const frame = now => {
        if (!start) start = now;
        const progress = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - progress, 3);
        element.textContent = Math.round(target * eased) + suffix;
        if (progress < 1) requestAnimationFrame(frame);
        else element.textContent = finalText;
      };
      requestAnimationFrame(frame);
    }, delay);
  }

  function reveal() {
    proof.classList.add('is-visible');
    if (counted) return;
    counted = true;
    numbers.forEach((el, index) => {
      el.dataset.target = el.textContent.trim();
      countUp(el, 350 + index * 160);
    });
  }

  if (!('IntersectionObserver' in window)) { reveal(); return; }
  const observer = new IntersectionObserver(entries => {
    if (entries.some(entry => entry.isIntersecting)) {
      reveal();
      observer.disconnect();
    }
  }, { threshold: 0.15 });
  observer.observe(proof);
})();
