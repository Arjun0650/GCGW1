/* GCGW AI assistant — front end.
   The panel opens from local HTML/CSS, never from a network call. Backend
   answers come from the same-origin Netlify proxy at /.netlify/functions/chat.
   A lightweight /.netlify/functions/chat-health call warms the Render service
   after the page has loaded and the browser is idle. */
(() => {
  if (window.__gcgwChatLoaded) return;
  window.__gcgwChatLoaded = true;

  const CHAT_URL = '/.netlify/functions/chat';
  const HEALTH_URL = '/.netlify/functions/chat-health';
  const MAX_LENGTH = 500;
  const MAX_INPUT_HEIGHT = 120;
  const REQUEST_TIMEOUT_MS = 55000;
  const WAKE_HINT_MS = 2000;
  const LAUNCHER_DELAY_MS = 150;
  const WARM_KEY = 'gcgw-chat-warm-v1';

  const CONTACT = {
    phone: '+919398577232',
    phoneLabel: '+91 93985 77232',
    phone2: '+916354867785',
    email: 'gnchavan75@gmail.com',
    whatsapp: 'https://wa.me/919398577232?text=' + encodeURIComponent('Hello GCGW, I have a question from your website.')
  };

  const QUICK_QUESTIONS = [
    'What services does GCGW provide?',
    'Where are your projects located?',
    'How do I request a free site inspection?',
    'How can I contact GCGW?'
  ];

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* ---------- Launcher ---------- */
  const launcher = document.createElement('button');
  launcher.type = 'button';
  launcher.className = 'gcgw-chat-launcher';
  launcher.setAttribute('aria-label', 'Open GCGW AI assistant');
  launcher.setAttribute('aria-haspopup', 'dialog');
  launcher.setAttribute('aria-controls', 'gcgw-chat');
  launcher.innerHTML = `
    <span class="gcgw-chat-launcher-icon" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
        <path d="M21 11.5a8.4 8.4 0 0 1-8.5 8.4 8.8 8.8 0 0 1-3.8-.9L3 21l1.9-5.2A8.3 8.3 0 0 1 4 11.5 8.4 8.4 0 0 1 12.5 3 8.4 8.4 0 0 1 21 11.5Z"/>
        <path d="M8.5 10.5h7M8.5 13.8h4.5"/>
      </svg>
    </span>
    <span class="gcgw-chat-launcher-label">Ask GCGW</span>`;

  /* ---------- Panel ---------- */
  const dialog = document.createElement('dialog');
  dialog.id = 'gcgw-chat';
  dialog.className = 'gcgw-chat';
  dialog.setAttribute('aria-labelledby', 'gcgw-chat-title');
  dialog.innerHTML = `
    <div class="gcgw-chat-shell">
      <header class="gcgw-chat-head">
        <span class="gcgw-chat-logo"><img src="/assets/img/gcgw-logo.webp" width="42" height="42" alt="GCGW logo"></span>
        <div class="gcgw-chat-title">
          <h2 id="gcgw-chat-title">GCGW Assistant</h2>
          <p>Gopal Chavan Guniting Work</p>
        </div>
        <button type="button" class="gcgw-chat-close" aria-label="Close assistant">×</button>
      </header>
      <div class="gcgw-chat-log" role="log" aria-live="polite" aria-label="Conversation" tabindex="0"></div>
      <div class="gcgw-chat-status" role="status" aria-live="polite"></div>
      <form class="gcgw-chat-form" novalidate>
        <label class="gcgw-sr-only" for="gcgw-chat-input">Ask a question about GCGW</label>
        <textarea id="gcgw-chat-input" rows="1" maxlength="${MAX_LENGTH}" placeholder="Ask about GCGW…" autocomplete="off" enterkeyhint="send"></textarea>
        <button type="submit" aria-label="Send message" disabled>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M21 3 10.5 13.5M21 3l-6.5 18-4-7.5L3 9.5 21 3Z"/>
          </svg>
        </button>
      </form>
      <p class="gcgw-chat-note">Answers come from GCGW's information. For site-specific advice or pricing, please contact the team.</p>
    </div>`;

  document.body.append(launcher, dialog);

  const log = dialog.querySelector('.gcgw-chat-log');
  const statusEl = dialog.querySelector('.gcgw-chat-status');
  const form = dialog.querySelector('.gcgw-chat-form');
  const input = dialog.querySelector('#gcgw-chat-input');
  const sendButton = form.querySelector('button[type="submit"]');
  const closeButton = dialog.querySelector('.gcgw-chat-close');

  let isOpen = false;
  let closeTimer = 0;
  let pending = false;
  let lastQuestion = '';
  let chipsEl = null;

  /* ---------- Messages ---------- */
  function scrollToBottom() {
    requestAnimationFrame(() => { log.scrollTop = log.scrollHeight; });
  }

  function addMessage(text, role = 'bot', extraClass = '') {
    const item = document.createElement('div');
    item.className = `gcgw-chat-msg is-${role}${extraClass ? ' ' + extraClass : ''}`;
    item.textContent = text;
    log.appendChild(item);
    scrollToBottom();
    return item;
  }

  function addContactOptions() {
    const wrap = document.createElement('div');
    wrap.className = 'gcgw-chat-contact';

    const call = document.createElement('a');
    call.className = 'gcgw-chat-action';
    call.href = 'tel:' + CONTACT.phone;
    call.textContent = 'Call ' + CONTACT.phoneLabel;

    const wa = document.createElement('a');
    wa.className = 'gcgw-chat-action';
    wa.href = CONTACT.whatsapp;
    wa.target = '_blank';
    wa.rel = 'noopener noreferrer';
    wa.textContent = 'WhatsApp';

    const email = document.createElement('a');
    email.className = 'gcgw-chat-action is-outline';
    email.href = 'mailto:' + CONTACT.email;
    email.textContent = 'Email';

    wrap.append(call, wa, email);
    log.appendChild(wrap);
    scrollToBottom();
  }

  function addChips() {
    if (chipsEl) return;
    chipsEl = document.createElement('div');
    chipsEl.className = 'gcgw-chat-chips';
    QUICK_QUESTIONS.forEach(question => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'gcgw-chat-chip';
      chip.textContent = question;
      chip.addEventListener('click', () => submitQuestion(question));
      chipsEl.appendChild(chip);
    });
    log.appendChild(chipsEl);
  }

  function addWelcome() {
    addMessage("Hello! I'm the GCGW assistant. Ask me about our services, project locations, free site inspection or how to contact the team.");
    addChips();
  }

  function addTyping() {
    const item = document.createElement('div');
    item.className = 'gcgw-chat-typing';
    item.setAttribute('aria-label', 'GCGW assistant is typing');
    item.innerHTML = '<span></span><span></span><span></span><small>Thinking…</small>';
    log.appendChild(item);
    scrollToBottom();
    return item;
  }

  function resizeInput() {
    input.style.height = 'auto';
    const next = Math.min(input.scrollHeight, MAX_INPUT_HEIGHT);
    input.style.height = next + 'px';
    // Show a scrollbar only after the text passes the maximum height.
    input.style.overflowY = input.scrollHeight > MAX_INPUT_HEIGHT ? 'auto' : 'hidden';
  }

  function syncSendButton() {
    sendButton.disabled = pending || !input.value.trim();
  }

  /* ---------- Background warm-up ---------- */
  let warmStarted = false;
  function warmUp() {
    if (warmStarted || !navigator.onLine) return;
    warmStarted = true;
    try {
      if (sessionStorage.getItem(WARM_KEY) === '1') return;
    } catch { /* storage can be blocked */ }
    fetch(HEALTH_URL, { method: 'GET', cache: 'no-store', keepalive: true })
      .then(response => {
        if (!response.ok) return;
        return response.json().then(data => {
          if (data && data.warm) {
            try { sessionStorage.setItem(WARM_KEY, '1'); } catch { /* ignore */ }
          }
        });
      })
      .catch(() => { /* warm-up is best effort */ });
  }

  function afterLoadIdle(task) {
    const schedule = () => {
      if ('requestIdleCallback' in window) window.requestIdleCallback(task, { timeout: 2500 });
      else setTimeout(task, 1200);
    };
    if (document.readyState === 'complete') schedule();
    else window.addEventListener('load', schedule, { once: true });
  }

  /* ---------- Open and close ---------- */
  function openPanel() {
    if (isOpen) return;
    isOpen = true;
    window.clearTimeout(closeTimer);
    if (!dialog.open) dialog.showModal();
    document.body.classList.add('gcgw-chat-open');
    requestAnimationFrame(() => dialog.classList.add('is-open'));
    if (window.matchMedia('(min-width: 641px)').matches) {
      setTimeout(() => { try { input.focus({ preventScroll: true }); } catch { input.focus(); } }, reducedMotion.matches ? 0 : 180);
    }
    warmUp();
    scrollToBottom();
  }

  function closePanel() {
    if (!isOpen) return;
    isOpen = false;
    dialog.classList.remove('is-open');
    document.body.classList.remove('gcgw-chat-open');
    window.clearTimeout(closeTimer);
    if (dialog.open) {
      closeTimer = window.setTimeout(() => {
        if (!isOpen && dialog.open) dialog.close();
      }, reducedMotion.matches ? 0 : 230);
    }
  }

  launcher.addEventListener('click', openPanel);
  launcher.addEventListener('pointerenter', warmUp, { passive: true });
  launcher.addEventListener('touchstart', warmUp, { passive: true });
  launcher.addEventListener('focus', warmUp);
  closeButton.addEventListener('click', closePanel);

  dialog.addEventListener('click', event => {
    if (event.target === dialog) closePanel();
  });
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    closePanel();
  });
  dialog.addEventListener('close', () => {
    isOpen = false;
    dialog.classList.remove('is-open');
    document.body.classList.remove('gcgw-chat-open');
  });

  /* Keep the input above the mobile keyboard. */
  function syncKeyboardInset() {
    const vv = window.visualViewport;
    if (!vv) return;
    const inset = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
    document.documentElement.style.setProperty('--gcgw-kb', inset + 'px');
  }
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', () => {
      syncKeyboardInset();
      if (isOpen) scrollToBottom();
    });
    window.visualViewport.addEventListener('scroll', syncKeyboardInset);
    syncKeyboardInset();
  }

  /* ---------- Send a question ---------- */
  async function requestAnswer(question) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const response = await fetch(CHAT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: question }),
        signal: controller.signal
      });
      let data = null;
      try { data = await response.json(); } catch { data = null; }
      return { ok: response.ok, status: response.status, data };
    } finally {
      window.clearTimeout(timer);
    }
  }

  function errorTextFor(status, data) {
    const code = data && data.code;
    if (status === 429) return 'You are sending questions too quickly. Please wait a moment and try again.';
    if (status === 400) return (data && typeof data.error === 'string') ? data.error : 'Please check your question and try again.';
    if (status === 403) return 'This assistant is only available on the GCGW website.';
    if (status === 404) return 'The assistant service is not deployed on this site yet. Please try again on https://gcgw.co.in/ or contact GCGW directly.';
    if (status === 504) return 'The assistant is taking too long to wake up. Please try again in a moment, or contact GCGW directly.';
    if (code === 'not_configured') return 'The assistant is not available right now. Please contact GCGW directly.';
    if (code === 'upstream_error' || code === 'upstream_unreachable') return 'The assistant did not respond. It may be starting up. Please try again in a moment, or contact GCGW directly.';
    return 'The assistant is unavailable right now. Please try again, or contact GCGW directly.';
  }

  async function submitQuestion(rawText, options = {}) {
    const question = String(rawText || '').replace(/\s+/g, ' ').trim();
    if (!question || pending) return;
    if (question.length > MAX_LENGTH) {
      addMessage('Please keep your question under ' + MAX_LENGTH + ' characters.', 'bot', 'is-error');
      return;
    }

    const isRetry = Boolean(options.retry);
    lastQuestion = question;
    pending = true;
    if (chipsEl) chipsEl.hidden = true;

    // A retry keeps the original user message, so it is not added again.
    if (!isRetry) addMessage(question, 'user');
    input.value = '';
    resizeInput();
    syncSendButton();

    const typing = addTyping();
    const typingLabel = typing.querySelector('small');
    statusEl.textContent = '';

    const wakeTimer = window.setTimeout(() => {
      if (!pending) return;
      if (typing.isConnected && typingLabel) typingLabel.textContent = 'Waking the assistant…';
      statusEl.textContent = 'The assistant may be starting up. The first reply can take up to a minute.';
    }, WAKE_HINT_MS);

    let result = null;
    let failed = false;
    try {
      result = await requestAnswer(question);
    } catch (error) {
      failed = true;
      result = { ok: false, status: 0, data: { code: error && error.name === 'AbortError' ? 'client_timeout' : 'network_error' }, error };
    }

    window.clearTimeout(wakeTimer);
    pending = false;
    typing.remove();
    statusEl.textContent = '';

    if (!failed && result && result.ok && result.data && typeof result.data.answer === 'string') {
      addMessage(result.data.answer, 'bot');
      if (result.data.matched === false) addContactOptions();
    } else {
      const status = failed ? 0 : (result ? result.status : 0);
      console.warn('GCGW chat request failed', { status, code: (result && result.data && result.data.code) || 'unknown' });
      let text;
      if (failed) {
        text = result && result.data && result.data.code === 'client_timeout'
          ? 'The assistant is taking too long to respond. Please check your connection and try again, or contact GCGW directly.'
          : 'I could not reach the assistant. Please check your connection and try again, or contact GCGW directly.';
      } else {
        text = errorTextFor(status, result && result.data);
      }
      const bubble = addMessage(text, 'bot', 'is-error');
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'gcgw-chat-retry';
      retry.textContent = 'Try again';
      retry.addEventListener('click', () => {
        if (pending) return;
        const contact = bubble.nextElementSibling && bubble.nextElementSibling.classList.contains('gcgw-chat-contact') ? bubble.nextElementSibling : null;
        bubble.remove();
        if (contact) contact.remove();
        submitQuestion(lastQuestion || question, { retry: true });
      });
      bubble.appendChild(retry);
      addContactOptions();
    }

    syncSendButton();
    if (isOpen && !window.matchMedia('(min-width: 641px)').matches) input.blur();
    scrollToBottom();
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    submitQuestion(input.value);
  });

  input.addEventListener('input', () => {
    if (input.value.length > MAX_LENGTH) input.value = input.value.slice(0, MAX_LENGTH);
    resizeInput();
    syncSendButton();
  });

  input.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      submitQuestion(input.value);
    }
  });

  input.addEventListener('focus', () => {
    if (!window.matchMedia('(min-width: 641px)').matches) {
      setTimeout(() => { if (isOpen) scrollToBottom(); }, 250);
    }
  });

  /* ---------- Reveal immediately; CSS handles the entrance animation ---------- */
  function revealLauncher() {
    launcher.classList.add('is-ready');
  }
  window.setTimeout(revealLauncher, LAUNCHER_DELAY_MS);

  resizeInput();
  addWelcome();
  afterLoadIdle(warmUp);
})();
