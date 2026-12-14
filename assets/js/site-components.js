// Shared enhancements for the standalone multi-page site.
// Uses the same enquiry endpoint and validation rules as the homepage app.js.
(() => {
  /* Project photograph lightbox */
  const strip = document.querySelector('.gallery-strip');
  if (strip) {
    const images = [...strip.querySelectorAll('img')];
    const box = document.createElement('dialog');
    box.className = 'gcgw-lightbox';
    box.innerHTML = '<img alt=""><div class="gcgw-lightbox-bar"><div><button type="button" data-prev>← Previous</button> <button type="button" data-next>Next →</button></div><button type="button" data-close>Close</button></div>';
    document.body.appendChild(box);
    const view = box.querySelector('img');
    let index = 0;
    const show = next => {
      index = (next + images.length) % images.length;
      view.src = images[index].src;
      view.alt = images[index].alt || 'GCGW project photograph';
    };
    images.forEach((image, i) => image.addEventListener('click', () => { show(i); box.showModal(); }));
    box.querySelector('[data-prev]').onclick = () => show(index - 1);
    box.querySelector('[data-next]').onclick = () => show(index + 1);
    box.querySelector('[data-close]').onclick = () => box.close();
    box.addEventListener('click', event => { if (event.target === box) box.close(); });
    box.addEventListener('keydown', event => {
      if (event.key === 'ArrowLeft') show(index - 1);
      if (event.key === 'ArrowRight') show(index + 1);
    });
    images.forEach(image => { image.style.cursor = 'zoom-in'; });
  }

  /* Enquiry form — same endpoint, same mandatory-field rules as homepage. */
  const form = document.querySelector('[data-inquiry-form]');
  if (!form) return;
  const endpoint = (window.GCGW_CONFIG?.supabaseUrl || '') + '/functions/v1/enquiry-notify';
  const patternPhone = /^[6-9]\d{9}$/;
  const patternEmail = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  const today = () => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  };
  const setError = (name, text) => {
    const target = form.querySelector(`[data-error="${name}"]`);
    if (target) target.textContent = text || '';
  };
  form.elements.preferred_date?.setAttribute('min', today());
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(form));
    const name = String(values.name || '').trim();
    const digits = String(values.phone || '').replace(/\D/g, '');
    const phone = digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits;
    const email = String(values.email || '').trim();
    const message = String(values.message || '').trim();
    const service = String(values.service || '').trim();
    const errors = {
      name: name.length < 2 ? 'Enter your name.' : '',
      phone: !patternPhone.test(phone) ? 'Enter a valid 10-digit Indian mobile number (optional +91 code).' : '',
      email: !patternEmail.test(email) ? 'Enter a valid email address.' : '',
      service: !service ? 'Choose the service you need.' : '',
      message: message.length < 10 ? 'Add at least 10 characters about the work.' : ''
    };
    let valid = true;
    Object.entries(errors).forEach(([field, text]) => { setError(field, text); if (text) valid = false; });
    const status = form.querySelector('.form-status');
    if (!valid) { if (status) status.textContent = 'Please check the highlighted fields.'; return; }
    if (!endpoint) { if (status) status.textContent = 'The enquiry service is not configured. Please call +91 93985 77232.'; return; }
    const button = form.querySelector('[type="submit"]');
    if (button) button.disabled = true;
    if (status) status.textContent = 'Sending your enquiry…';
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          phone: `+91${phone}`,
          email,
          location: String(values.location || '').trim() || null,
          service,
          property_type: String(values.property_type || '').trim() || null,
          preferred_date: String(values.preferred_date || '').trim() || null,
          message,
          source_page: 'Contact page',
          user_agent: navigator.userAgent,
          company: String(values.gcgw_hp || '').trim()
        })
      });
      const details = await response.json().catch(() => ({}));
      if (!response.ok || !details.ref) throw new Error();
      form.reset();
      if (status) status.textContent = `Thank you. Your reference is ${details.ref}. We will contact you shortly.`;
    } catch {
      if (status) status.textContent = 'We could not send the enquiry. Please call +91 93985 77232.';
    } finally {
      if (button) button.disabled = false;
    }
  });
})();
