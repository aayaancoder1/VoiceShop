(() => {
  const root = document.querySelector('#onboarding');
  const content = document.querySelector('#onboardContent');
  const progress = document.querySelector('#onboardProgress');
  const progressText = document.querySelector('#onboardProgressText');
  const back = document.querySelector('#onboardBack');
  const next = document.querySelector('#onboardNext');
  const skip = document.querySelector('#onboardSkip');
  const key = 'voiceshop:onboarding:v1';
  const steps = ['welcome', 'language', 'shop', 'preferences', 'voice', 'practice', 'preview', 'done'];
  const example = 'do kilo aata aur ek Amul Taaza';
  const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  let data;
  try { data = JSON.parse(localStorage.getItem(key)) || {}; } catch { data = {}; }
  data = { step: 0, mode: 'demo', language: 'hi-IN', replyLanguage: 'hinglish', voiceFeedback: true, heard: '', ...data };
  let recognition;
  let createdOrder;
  let preview;
  let catalogue = [];
  let choices = {};

  function save() { localStorage.setItem(key, JSON.stringify(data)); }
  function message(text) { const node = content.querySelector('#onboardError'); if (node) node.textContent = text; }
  function close() {
    root.hidden = true;
    document.body.classList.remove('onboarding-open');
    if (recognition) { recognition.stop(); recognition = null; }
  }
  async function finish() {
    if (!createdOrder && data.firstOrderId) {
      try {
        const response = await fetch(`/api/orders/${data.firstOrderId}?lang=${data.replyLanguage}`);
        if (response.ok) createdOrder = await response.json();
      } catch { /* The order remains available from Orders after reconnecting. */ }
    }
    data.completed = true;
    save();
    close();
    try {
      const response = await fetch('/api/shop');
      if (response.ok) showShopSettings((await response.json()).shop);
    } catch { /* The app remains usable with its last loaded shop details. */ }
    if (createdOrder) { showOrder(createdOrder); switchView('viewNew'); }
    else switchView('viewHome');
  }
  function setStep(step) {
    data.step = Math.max(0, Math.min(steps.length - 1, step));
    save();
    render();
  }
  function shell(title, body, label = '') {
    return `${label ? `<p class="onboard-kicker">${label}</p>` : ''}<h2>${title}</h2>${body}<p id="onboardError" class="onboard-error" role="alert"></p>`;
  }
  function render() {
    const stage = steps[data.step];
    progressText.textContent = data.step === 0 ? 'Welcome' : `Step ${data.step} of ${steps.length - 2}`;
    progress.innerHTML = steps.slice(1, -1).map((_, index) => `<span class="${index < data.step ? 'done' : ''}"></span>`).join('');
    back.hidden = data.step === 0 || stage === 'done';
    skip.hidden = stage === 'done';
    next.disabled = false;
    if (stage === 'welcome') {
      content.innerHTML = shell('Orders, understood.', `<p>Turn a spoken kirana order into a clear bill and a reply, even when the words are messy.</p>
        <button type="button" class="onboard-choice" data-mode="demo" aria-pressed="${data.mode === 'demo'}"><strong>Explore the demo shop</strong><span>Try a sample order with no setup or API keys.</span></button>
        <button type="button" class="onboard-choice" data-mode="owner" aria-pressed="${data.mode === 'owner'}"><strong>Set up my shop</strong><span>Add your name and preferred language first.</span></button>`, 'Welcome to VoiceShop');
      next.textContent = data.mode === 'demo' ? 'Explore demo' : 'Set up my shop';
    } else if (stage === 'language') {
      content.innerHTML = shell('How do you speak at the counter?', `<p>Choose the language for the browser mic. You can change it later.</p>
        <button type="button" class="onboard-choice" data-language="hi-IN" aria-pressed="${data.language === 'hi-IN'}"><strong>Hindi / Hinglish</strong><span>हिंदी और रोज़ की मिली-जुली भाषा</span></button>
        <button type="button" class="onboard-choice" data-language="en-IN" aria-pressed="${data.language === 'en-IN'}"><strong>English (India)</strong><span>Use English names and quantities.</span></button>`, 'Your voice');
      next.textContent = 'Continue';
    } else if (stage === 'shop') {
      content.innerHTML = shell('Make it yours.', `<p>The shop name appears on customer replies. This demo uses one shared local shop.</p>
        <label for="onboardShopName">Shop name</label><input id="onboardShopName" maxlength="80" autocomplete="organization" value="${escape(data.shopName || 'Sharma General Store')}">
        <label for="onboardOwner">Your name <span class="muted">(optional)</span></label><input id="onboardOwner" maxlength="80" autocomplete="name" value="${escape(data.owner || '')}">`, 'Your shop');
      next.textContent = 'Save shop';
    } else if (stage === 'preferences') {
      content.innerHTML = shell('A reply that sounds like you.', `<p>Choose the default reply language. Voice feedback can read totals aloud after a bill is made.</p>
        <label for="onboardReply">Customer reply language</label><select id="onboardReply"><option value="hinglish">Hinglish</option><option value="hi">हिंदी</option><option value="en">English</option></select>
        <label class="onboard-check"><input id="onboardVoiceFeedback" type="checkbox" ${data.voiceFeedback ? 'checked' : ''}> Read totals aloud when supported</label>`, 'Preferences');
      content.querySelector('#onboardReply').value = data.replyLanguage;
      next.textContent = 'Save preferences';
    } else if (stage === 'voice') {
      content.innerHTML = shell('Let your voice do the first draft.', `<p>Wispr Flow works by dictating straight into VoiceShop’s order box. The built-in mic is another option in supported browsers.</p>
        <button type="button" class="onboard-choice" id="onboardMicPermission"><strong>Check microphone access</strong><span>We ask only when you tap. You can also type or use Flow.</span></button>
        <p id="onboardMicResult" class="onboard-hint" role="status">No microphone check yet.</p>`, 'Voice setup');
      next.textContent = 'Try an order';
    } else if (stage === 'practice') {
      content.innerHTML = shell('Say it the way a customer would.', `<p>Use Wispr Flow, the browser mic, or type into this box. This example is sample data.</p>
        <label for="onboardTranscript">Customer order</label><textarea id="onboardTranscript" rows="4" placeholder="${example}">${escape(data.heard)}</textarea>
        <button type="button" class="onboard-choice" id="onboardListen"><strong>Use browser mic</strong><span id="onboardListenState">Tap to speak; tap again to stop.</span></button>
        <button type="button" class="onboard-link" id="onboardUseExample">Fill sample order</button>
        <p class="onboard-demo-note">Sample order · Prices are illustrative and can be edited later.</p>`, 'Practice');
      next.textContent = 'Review words';
    } else if (stage === 'preview') {
      const selected = (preview?.clarifications || []).map((question) => {
        const product = catalogue.find((item) => item.id === choices[question.groupId]);
        return product ? { ...product, qty: question.qty, lineTotal: product.price * question.qty } : null;
      }).filter(Boolean);
      const items = [...(preview?.items || []), ...selected];
      const total = items.reduce((sum, item) => sum + item.lineTotal, 0);
      content.innerHTML = shell('Check before making the bill.', `<p>These are the items VoiceShop understood. Go back to fix the words, or confirm the bill.</p>
        <div class="onboard-receipt"><strong>Heard order</strong><p>${escape(data.heard)}</p>${items.map((item) => `<div><span>${escape(item.name)} · ${escape(item.qty)} ${item.sellBy === 'kg' ? 'kg' : 'pc'}</span><b>₹${item.lineTotal}</b></div>`).join('')}<strong><span>Estimated total</span><span>₹${total}</span></strong></div>
        ${(preview?.clarifications || []).map((question) => `<div class="onboard-variant"><p>Which ${escape(question.groupName)}?</p>${question.options.map((id) => { const product = catalogue.find((item) => item.id === id); return product ? `<button type="button" data-onboard-group="${escape(question.groupId)}" data-onboard-product="${escape(id)}" aria-pressed="${choices[question.groupId] === id}">${escape(product.name)} · ₹${product.price}</button>` : ''; }).join('')}</div>`).join('')}
        ${preview?.unmatched?.length ? `<p class="onboard-demo-note">Not found in catalogue: ${preview.unmatched.map(escape).join(', ')}</p>` : ''}
        <p class="onboard-demo-note">${data.mode === 'demo' ? 'Demo sample · ' : ''}Creating this bill saves it in the shared shop.</p>`, 'Confirm');
      next.textContent = 'Create first bill';
    } else {
      const items = createdOrder?.items || [];
      content.innerHTML = shell('Your first bill is ready.', `<p>${escape(data.shopName || 'Your shop')} is ready to take voice orders. Check the bill, then choose how to reply.</p>
        <div class="onboard-receipt">${items.map((item) => `<div><span>${escape(item.name)} · ${escape(item.qty)} ${item.sellBy === 'kg' ? 'kg' : 'pc'}</span><b>₹${item.lineTotal}</b></div>`).join('')}
        <strong><span>Total</span><span>₹${createdOrder?.total ?? 0}</span></strong></div>
        <p class="onboard-demo-note">${data.mode === 'demo' ? 'Demo order · ' : ''}You can edit this order in the app.</p>`, 'Ready');
      next.textContent = 'Open my bill';
    }
  }

  async function patchShop(values) {
    const response = await fetch('/api/shop', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(values) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Could not save your shop. Try again.');
    return result.shop;
  }

  async function loadPreview() {
    const [response, catalogueResponse] = await Promise.all([
      fetch('/api/preview', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ transcript: data.heard }) }),
      fetch('/api/catalogue'),
    ]);
    preview = await response.json();
    if (!response.ok) throw new Error(preview.error || 'Could not understand that order. Try again.');
    if (!preview.items.length && !preview.clarifications.length) throw new Error('No catalogue items found. Try the sample order or name a product.');
    if (!catalogueResponse.ok) throw new Error('Could not load shop prices. Try again.');
    catalogue = (await catalogueResponse.json()).products;
  }

  async function advance() {
    const stage = steps[data.step];
    if (stage === 'done') return finish();
    next.disabled = true;
    try {
      if (stage === 'shop') {
        const name = content.querySelector('#onboardShopName').value.trim();
        const owner = content.querySelector('#onboardOwner').value.trim();
        if (!name) throw new Error('Enter a shop name to continue.');
        await patchShop({ name, owner, language: data.language });
        data.shopName = name; data.owner = owner;
      }
      if (stage === 'preferences') {
        data.replyLanguage = content.querySelector('#onboardReply').value;
        data.voiceFeedback = content.querySelector('#onboardVoiceFeedback').checked;
        await patchShop({ replyLanguage: data.replyLanguage, voiceFeedback: data.voiceFeedback });
      }
      if (stage === 'practice') {
        data.heard = content.querySelector('#onboardTranscript').value.trim();
        if (!data.heard) throw new Error('Speak, type, or choose the sample order first.');
        await loadPreview();
        choices = {};
      }
      if (stage === 'preview') {
        const response = await fetch('/api/orders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ transcript: data.heard, choices, source: data.mode === 'demo' ? 'sample' : 'onboarding', replyLang: data.replyLanguage, language: data.language }) });
        createdOrder = await response.json();
        if (!response.ok) throw new Error(createdOrder.error || 'Could not create the bill. Try again.');
        data.firstOrderId = createdOrder.id;
        document.dispatchEvent(new Event('voiceshop:order-created'));
      }
      setStep(data.step + 1);
    } catch (error) {
      message(error.message);
      next.disabled = false;
    }
  }

  content.addEventListener('click', async (event) => {
    const variant = event.target.closest('[data-onboard-product]');
    if (variant) { choices[variant.dataset.onboardGroup] = variant.dataset.onboardProduct; render(); return; }
    const mode = event.target.closest('[data-mode]');
    const language = event.target.closest('[data-language]');
    if (mode) { data.mode = mode.dataset.mode; save(); render(); }
    if (language) { data.language = language.dataset.language; save(); render(); }
    if (event.target.closest('#onboardUseExample')) {
      content.querySelector('#onboardTranscript').value = example;
      data.heard = example; save();
    }
    if (event.target.closest('#onboardMicPermission')) {
      const status = content.querySelector('#onboardMicResult');
      if (!navigator.mediaDevices?.getUserMedia) { status.textContent = 'This browser cannot request microphone access. You can still type or use Wispr Flow.'; return; }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((track) => track.stop());
        status.textContent = 'Microphone ready. You can try a spoken order next.';
      } catch { status.textContent = 'Microphone blocked. Allow access in the browser, or use Wispr Flow or typing.'; }
    }
    if (event.target.closest('#onboardListen')) {
      if (recognition) { recognition.stop(); recognition = null; return; }
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const label = content.querySelector('#onboardListenState');
      if (!SpeechRecognition) { label.textContent = 'Live mic needs Chrome or Edge. Use Wispr Flow or type here.'; return; }
      recognition = new SpeechRecognition();
      recognition.lang = data.language;
      recognition.interimResults = true;
      recognition.onresult = (result) => {
        const text = [...result.results].map((part) => part[0].transcript).join(' ');
        const field = content.querySelector('#onboardTranscript');
        if (field) field.value = text;
        data.heard = text; save();
      };
      recognition.onerror = () => { if (label) label.textContent = 'Mic could not hear you. Try Flow or type instead.'; };
      recognition.onend = () => { recognition = null; if (label) label.textContent = 'Stopped listening. Check the words above.'; };
      try { recognition.start(); label.textContent = 'Listening… tap again to stop.'; }
      catch { recognition = null; label.textContent = 'Mic unavailable. Try Flow or type instead.'; }
    }
  });
  content.addEventListener('input', (event) => {
    if (event.target.id === 'onboardTranscript') { data.heard = event.target.value; save(); }
  });
  next.addEventListener('click', advance);
  back.addEventListener('click', () => setStep(data.step - 1));
  skip.addEventListener('click', finish);

  if (!data.completed) {
    root.hidden = false;
    document.body.classList.add('onboarding-open');
    if (data.step === steps.length - 1 && data.firstOrderId) {
      fetch(`/api/orders/${data.firstOrderId}?lang=${data.replyLanguage}`)
        .then((response) => response.ok ? response.json() : null)
        .then((order) => { createdOrder = order; render(); })
        .catch(render);
    } else if (steps[data.step] === 'preview' && data.heard) {
      loadPreview().then(render).catch((error) => { setStep(steps.indexOf('practice')); message(error.message); });
    } else render();
  }
})();
