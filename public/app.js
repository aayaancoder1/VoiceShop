// VoiceShop front end. Plain JavaScript, no build step.
const $ = (sel) => document.querySelector(sel);
const state = { order: null, replyLang: 'hinglish', orders: [], samples: [], shop: null };
const STATUS_LABEL = { new: 'New', packed: 'Packed', delivered: 'Delivered', paid: 'Paid' };
const NEXT_STATUS = { new: 'packed', packed: 'delivered', delivered: 'paid' };
const NEXT_LABEL = { new: 'Mark packed', packed: 'Mark delivered', delivered: 'Mark paid' };
const orderKind = (order) => order.source === 'sample' ? ' · Demo sample' : '';

// ---------- helpers ----------
async function api(path, options = {}) {
  const res = await fetch(path, {
    ...options,
    headers: options.body && !(options.body instanceof Blob) ? { 'Content-Type': 'application/json', ...options.headers } : options.headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || `Request failed (${res.status})`), { status: res.status, data });
  return data;
}

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove('show'), 3200);
}

const rupees = (x) => `₹${Number.isInteger(x) ? x : Number(x).toFixed(2)}`;
const qtyText = (i) => (i.sellBy === 'kg' ? (i.qty < 1 ? `${Math.round(i.qty * 1000)} g` : `${i.qty} kg`) : `× ${i.qty}`);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function speak(text, lang = 'hi-IN') {
  if (!('speechSynthesis' in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang;
  u.rate = 0.95;
  speechSynthesis.speak(u);
}

function spokenTotal(order) {
  const n = order.items.length;
  return `${n} cheezein. Total ${Math.round(order.total)} rupaye.`;
}

// ---------- speech recognition (browser, no key needed) ----------
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;

function listen({ button, lang, onText, onDone, stateEl }) {
  if (!Recognition) {
    toast('Live mic needs Chrome or Edge. You can upload a voice note, type, or try a sample.');
    return null;
  }
  const rec = new Recognition();
  rec.lang = lang;
  rec.continuous = true;
  rec.interimResults = true;
  let finalText = '';
  rec.onresult = (e) => {
    let interim = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) finalText += `${r[0].transcript} `;
      else interim += r[0].transcript;
    }
    onText((finalText + interim).trim());
  };
  rec.onerror = (e) => {
    const msg = e.error === 'not-allowed' ? 'Microphone permission was blocked. Allow it in the address bar.' : `Mic error: ${e.error}`;
    toast(msg);
  };
  rec.onend = () => {
    button.classList.remove('listening');
    if (stateEl) stateEl.textContent = 'Tap the mic and speak';
    onDone(finalText.trim());
  };
  rec.start();
  button.classList.add('listening');
  if (stateEl) stateEl.textContent = 'Listening… tap again to stop';
  return rec;
}

let activeRec = null;
function toggleListen(opts) {
  if (activeRec) { activeRec.stop(); activeRec = null; return; }
  activeRec = listen({ ...opts, onDone: (t) => { activeRec = null; opts.onDone(t); } });
}

// ---------- new order ----------
$('#micBtn').addEventListener('click', () => {
  toggleListen({
    button: $('#micBtn'),
    lang: $('#lang').value,
    stateEl: $('#micState'),
    onText: (t) => { $('#transcript').value = t; },
    onDone: (t) => {
      $('#inputCard').classList.remove('is-listening');
      $('#captureStatus').textContent = t ? 'Heard you' : 'Ready';
      if (t) { $('#transcript').value = t; makeBill('live_mic'); }
    },
  });
  if (activeRec) { $('#inputCard').classList.add('is-listening'); $('#captureStatus').textContent = 'Listening'; }
});

$('#sampleSelect').addEventListener('change', (e) => {
  const s = state.samples.find((x) => x.id === e.target.value);
  if (!s) return;
  $('#transcript').value = s.transcript;
  $('#customer').value = s.customer || '';
  e.target.value = '';
  makeBill('sample');
});

$('#audioFile').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  $('#micState').textContent = `Transcribing ${file.name}…`;
  try {
    const out = await api('/api/transcribe', {
      method: 'POST', body: file, headers: { 'Content-Type': file.type || 'audio/ogg', 'X-Filename': file.name },
    });
    $('#transcript').value = out.transcript;
    $('#micState').textContent = 'Transcribed. Check it, then make the bill.';
    if (out.transcript) makeBill('voice_note');
  } catch (err) {
    $('#micState').textContent = 'Tap the mic and speak';
    toast(err.status === 501 ? 'Voice-note transcription key not set. Play the note aloud and use the mic instead.' : err.message);
  }
});

$('#makeBill').addEventListener('click', () => makeBill('text'));
$('#transcript').addEventListener('input', () => {
  state.preview = null;
  state.previewChoices = {};
  $('#draftPreview').classList.add('hidden');
  $('#viewNew').classList.remove('has-preview');
  $('#captureStatus').textContent = 'Edited';
});

function renderDraftPreview() {
  const preview = state.preview;
  const choices = state.previewChoices || {};
  const chosenItems = preview.clarifications.map((question) => {
    const product = state.catalogue.find((item) => item.id === choices[question.groupId]);
    if (!product) return null;
    const unitPrice = Number(product.price);
    return { ...product, qty: question.qty, unitPrice, lineTotal: unitPrice * question.qty };
  }).filter(Boolean);
  const items = [...preview.items, ...chosenItems];
  $('#draftItems').innerHTML = items.length ? items.map((item) => `<li><span><strong>${esc(item.name)}</strong><small>${esc(qtyText(item))} × ${rupees(item.unitPrice)}</small></span><b>${rupees(item.lineTotal)}</b></li>`).join('') : '<li>No priced items recognized yet.</li>';
  $('#draftTotal').textContent = rupees(items.reduce((sum, item) => sum + item.lineTotal, 0));
  $('#draftQuestions').innerHTML = preview.clarifications.map((question) => `<div class="draft-choice"><p>Which ${esc(question.groupName)}? ${esc(question.qty)} requested</p><div class="draft-choice-options">${question.options.map((id) => {
    const product = state.catalogue.find((item) => item.id === id);
    return product ? `<button type="button" data-choice-group="${esc(question.groupId)}" data-choice-product="${esc(id)}" aria-pressed="${choices[question.groupId] === id}">${esc(product.name)} · ${rupees(product.price)}</button>` : '';
  }).join('')}</div></div>`).join('');
  $('#draftQuestions').classList.toggle('hidden', !preview.clarifications.length);
  $('#confirmBill').disabled = !items.length && !preview.clarifications.length;
}

$('#draftQuestions').addEventListener('click', (event) => {
  const button = event.target.closest('[data-choice-product]');
  if (!button || !state.preview) return;
  state.previewChoices[button.dataset.choiceGroup] = button.dataset.choiceProduct;
  renderDraftPreview();
});

async function makeBill(source) {
  const transcript = $('#transcript').value.trim();
  if (!transcript) { toast('Speak, upload or paste an order first.'); return; }
  const btn = $('#makeBill');
  btn.disabled = true;
  btn.textContent = 'Interpreting…';
  $('#inputCard').classList.add('is-processing');
  $('#captureStatus').textContent = 'Interpreting';
  try {
    const preview = await api('/api/preview', { method: 'POST', body: JSON.stringify({ transcript }) });
    state.preview = preview;
    state.previewChoices = {};
    state.previewSource = source;
    renderDraftPreview();
    $('#draftDelivery').textContent = preview.deliveryNote || '';
    $('#draftDelivery').classList.toggle('hidden', !preview.deliveryNote);
    $('#draftUnmatched').textContent = preview.unmatched.length ? `Not found in your catalogue: ${preview.unmatched.join(', ')}` : '';
    $('#draftUnmatched').classList.toggle('hidden', !preview.unmatched.length);
    $('#draftPreview').classList.remove('hidden');
    $('#viewNew').classList.add('has-preview');
    $('#captureStatus').textContent = 'Ready to review';
    if (window.innerWidth < 1050) $('#draftPreview').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' });
  } catch (err) {
    toast(err.message);
    $('#captureStatus').textContent = 'Could not interpret';
  } finally {
    $('#inputCard').classList.remove('is-processing');
    btn.disabled = false;
    btn.textContent = 'Review interpretation';
  }
}

$('#confirmBill').addEventListener('click', async () => {
  if (!state.preview) return;
  const button = $('#confirmBill');
  button.disabled = true;
  button.textContent = 'Saving bill…';
  try {
    const order = await api('/api/orders', { method: 'POST', body: JSON.stringify({
      transcript: state.preview.transcript, source: state.previewSource,
      choices: state.previewChoices,
      customer: $('#customer').value, phone: $('#phone').value,
      language: $('#lang').value, replyLang: state.replyLang,
    }) });
    showOrder(order);
    $('#feedback').textContent = '';
    if (state.shop?.voiceFeedback !== false) speak(order.clarifications.length ? `Ek sawaal: ${order.clarifications[0].groupName} kaunsa?` : spokenTotal(order));
    refreshBoard();
  } catch (error) { toast(`Could not save bill: ${error.message}`); }
  finally { button.disabled = false; button.textContent = 'Confirm and save bill'; }
});

// ---------- order view ----------
function showOrder(order) {
  state.order = order;
  state.preview = null;
  $('#inputCard').classList.add('hidden');
  $('#draftPreview').classList.add('hidden');
  $('#viewNew').classList.remove('has-preview');
  $('#viewNew').classList.add('has-order');
  $('#orderCard').classList.remove('hidden');
  $('#orderTitle').textContent = `${order.id}${order.customer ? ` · ${order.customer}` : ''}`;
  $('#orderMeta').textContent = `${new Date(order.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · ${STATUS_LABEL[order.status]}${orderKind(order)}`;
  $('#orderTranscript').textContent = order.transcript;

  const chips = [];
  if (order.deliveryNote) chips.push(`Delivery: ${order.deliveryNote}`);
  $('#orderChips').innerHTML = chips.map((c) => `<span class="chip">${esc(c)}</span>`).join('');

  $('#questions').innerHTML = order.clarifications.map((c) => `
    <div class="question">
      <p>Which ${esc(c.groupName)}? <span class="small">(heard “${esc(c.heard)}”${c.qty !== 1 ? `, ${c.qty}` : ''})</span></p>
      <div class="row">
        ${c.options.map((id) => `<button class="btn" data-resolve="${esc(c.id)}" data-product="${esc(id)}">${esc(productName(id))}</button>`).join('')}
      </div>
      <p class="small">Or say it: ${c.options.map((id) => `“${esc(spokenHint(id))}”`).join(' or ')}</p>
    </div>`).join('');

  $('#items').innerHTML = order.items.length ? order.items.map((i) => `
    <li class="item">
      <div><div class="name">${esc(i.name)}</div><div class="heardas">${rupees(i.unitPrice)} ${i.sellBy === 'kg' ? 'per kg' : 'each'}</div></div>
      <div class="qty">
        <button aria-label="Less ${esc(i.name)}" data-step="-1" data-product="${esc(i.productId)}">−</button>
        <span>${esc(qtyText(i))}</span>
        <button aria-label="More ${esc(i.name)}" data-step="1" data-product="${esc(i.productId)}">+</button>
      </div>
      <div class="line">${rupees(i.lineTotal)}</div>
    </li>`).join('') : '<li class="empty">No items yet. Answer the question above or speak a correction.</li>';

  const um = $('#unmatched');
  um.classList.toggle('hidden', !order.unmatched.length);
  um.textContent = order.unmatched.length ? `Not in your catalogue: ${order.unmatched.join(' · ')}` : '';

  $('#total').textContent = rupees(order.total);
  $('#replyText').textContent = order.reply;
  const phone = order.phone ? (order.phone.length === 10 ? `91${order.phone}` : order.phone) : '';
  $('#waBtn').href = `https://wa.me/${phone}?text=${encodeURIComponent(order.reply)}`;
  $('#packedBtn').textContent = NEXT_STATUS[order.status] ? NEXT_LABEL[order.status] : 'Paid';
  $('#packedBtn').disabled = !NEXT_STATUS[order.status];
}

let catalogue = {};
const productName = (id) => catalogue[id]?.name || id;
// A short phrase the shopkeeper can say to pick this option, e.g. "taaza wala" or "500 gram wala".
function spokenHint(id) {
  const p = catalogue[id];
  if (!p) return id;
  if (p.aliases?.length) return `${p.aliases[0]} wala`;
  return p.size ? `${p.size >= 1000 ? `${p.size / 1000} kilo` : `${p.size} gram`} wala` : p.name;
}

$('#questions').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-resolve]');
  if (!b) return;
  const out = await api(`/api/orders/${state.order.id}/resolve`, {
    method: 'POST', body: JSON.stringify({ clarificationId: b.dataset.resolve, productId: b.dataset.product, replyLang: state.replyLang }),
  }).catch((err) => toast(err.message));
  if (out) afterChange(out);
});

$('#items').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-step]');
  if (!b) return;
  const item = state.order.items.find((i) => i.productId === b.dataset.product);
  const step = item.sellBy === 'kg' ? (item.qty < 1 || (item.qty === 1 && b.dataset.step === '-1') ? 0.25 : 0.5) : 1;
  const qty = Math.round((item.qty + Number(b.dataset.step) * step) * 100) / 100;
  const order = await api(`/api/orders/${state.order.id}`, {
    method: 'PATCH', body: JSON.stringify({ productId: item.productId, qty, replyLang: state.replyLang }),
  }).catch((err) => toast(err.message));
  if (order) { showOrder(order); refreshBoard(); }
});

async function applyCorrection(text) {
  if (!text || !state.order) return;
  try {
    const out = await api(`/api/orders/${state.order.id}/command`, {
      method: 'POST', body: JSON.stringify({ text, replyLang: state.replyLang }),
    });
    afterChange(out);
  } catch (err) { toast(err.message); }
}

function afterChange({ message, order }) {
  showOrder(order);
  $('#feedback').textContent = `✓ ${message}`;
  if (state.shop?.voiceFeedback !== false) speak(order.clarifications.length ? `${message}. Ab ${order.clarifications[0].groupName} kaunsa?` : `${message}. ${spokenTotal(order)}`);
  refreshBoard();
}

$('#fixMic').addEventListener('click', () => {
  toggleListen({
    button: $('#fixMic'),
    lang: $('#lang').value,
    onText: (t) => { $('#fixText').value = t; },
    onDone: (t) => { if (t) { applyCorrection(t); $('#fixText').value = ''; } },
  });
});

$('#fixForm').addEventListener('submit', (e) => {
  e.preventDefault();
  applyCorrection($('#fixText').value.trim());
  $('#fixText').value = '';
});

document.querySelectorAll('.seg button').forEach((b) => b.addEventListener('click', async () => {
  const previous = state.replyLang;
  state.replyLang = b.dataset.lang;
  document.querySelectorAll('.seg button').forEach((x) => x.classList.toggle('on', x === b));
  try {
    if (state.order) showOrder(await api(`/api/orders/${state.order.id}?lang=${state.replyLang}`));
  } catch (error) {
    state.replyLang = previous;
    document.querySelectorAll('.seg button').forEach((x) => x.classList.toggle('on', x.dataset.lang === previous));
    toast(`Could not change reply language: ${error.message}`);
  }
}));

$('#copyBtn').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText($('#replyText').textContent); toast('Reply copied'); }
  catch { toast('Copy blocked by the browser. Select the text and copy it.'); }
});
$('#speakBtn').addEventListener('click', () => state.order && speak(spokenTotal(state.order)));

$('#packedBtn').addEventListener('click', async () => {
  const next = NEXT_STATUS[state.order?.status];
  if (!next) return;
  const button = $('#packedBtn');
  button.disabled = true;
  try {
    const order = await api(`/api/orders/${state.order.id}`, { method: 'PATCH', body: JSON.stringify({ status: next, replyLang: state.replyLang }) });
    showOrder(order);
    toast(`${order.id}: ${STATUS_LABEL[next]}`);
    refreshBoard();
  } catch (error) {
    toast(`Could not update order: ${error.message}`);
    button.disabled = false;
  }
});

$('#newOrderBtn').addEventListener('click', () => {
  state.order = null;
  state.preview = null;
  $('#orderCard').classList.add('hidden');
  $('#draftPreview').classList.add('hidden');
  $('#inputCard').classList.remove('hidden');
  $('#viewNew').classList.remove('has-order', 'has-preview');
  $('#captureStatus').textContent = 'Ready';
  ['#transcript', '#customer', '#phone'].forEach((s) => { $(s).value = ''; });
  $('#transcript').focus();
});

// ---------- board ----------
async function refreshBoard() {
  state.orders = await api('/api/orders').catch(() => state.orders);
  renderHome();
  $('#orderCount').textContent = state.orders.filter((o) => o.status !== 'paid').length;
  $('#board').innerHTML = Object.keys(STATUS_LABEL).map((status) => {
    const list = state.orders.filter((o) => o.status === status);
    return `<div class="col"><h3>${STATUS_LABEL[status]} <span class="count">${list.length}</span></h3>
      ${list.map((o) => `<div class="ocard">
        <div class="top-line"><span>${esc(o.customer || o.id)}</span><span>${rupees(o.total)}</span></div>
        <p>${esc(o.id)} · ${o.items.length} items${orderKind(o)}${o.clarifications.length ? ' · question open' : ''}${o.deliveryNote ? ` · ${esc(o.deliveryNote)}` : ''}</p>
        <div class="row"><button class="btn ghost" data-open="${esc(o.id)}">Open</button>
        ${NEXT_STATUS[status] ? `<button class="btn primary" data-advance="${esc(o.id)}" data-next="${NEXT_STATUS[status]}">${NEXT_LABEL[status]}</button>` : ''}</div>
      </div>`).join('') || '<p class="muted small">Nothing here</p>'}</div>`;
  }).join('');
}

function renderHome() {
  const now = new Date();
  const today = state.orders.filter((order) => new Date(order.createdAt).toDateString() === now.toDateString());
  $('#todayDate').textContent = now.toLocaleDateString([], { day: 'numeric', month: 'short' });
  $('#homeGreeting').textContent = state.shop?.owner ? `${state.shop.owner}'s counter` : 'Your counter';
  $('#homeShopName').textContent = state.shop?.name ? `Ready at ${state.shop.name}.` : 'Ready for the next order.';
  $('#homeTodayCount').textContent = today.length;
  $('#homeTodayTotal').textContent = rupees(today.reduce((sum, order) => sum + order.total, 0));
  const current = state.orders.filter((order) => order.status !== 'paid').slice(0, 3);
  $('#homeRecent').innerHTML = current.length ? current.map((order) => `<button type="button" class="home-order" data-home-order="${esc(order.id)}"><span><strong>${esc(order.customer || order.id)}</strong><small>${STATUS_LABEL[order.status]} · ${order.items.length} items${orderKind(order)}</small></span><b>${rupees(order.total)}</b></button>`).join('')
    : '<div class="home-empty"><p>No open orders. Your next voice order starts here.</p><button type="button" data-start-order>Start an order</button></div>';
}

$('#homeReview').addEventListener('click', () => {
  const transcript = $('#homeQuickInput').value.trim();
  if (!transcript) { toast('Speak or type an order to review.'); $('#homeQuickInput').focus(); return; }
  $('#transcript').value = transcript;
  $('#inputCard').classList.remove('hidden');
  $('#orderCard').classList.add('hidden');
  $('#draftPreview').classList.add('hidden');
  $('#viewNew').classList.remove('has-preview', 'has-order');
  state.order = null;
  state.preview = null;
  switchView('viewNew');
  $('#transcript').focus();
  $('#voiceStateLabel').textContent = 'READY TO LISTEN';
});

$('#homeMic').addEventListener('click', () => {
  const surface = $('.voice-center');
  if (activeRec) { activeRec.stop(); activeRec = null; return; }
  toggleListen({
    button: $('#homeMic'), lang: $('#lang').value,
    onText: (text) => { $('#homeQuickInput').value = text; },
    onDone: () => {
      surface.classList.remove('is-listening');
      $('#homeMic').setAttribute('aria-label', 'Start listening');
      $('#voiceStateLabel').textContent = $('#homeQuickInput').value.trim() ? 'READY TO REVIEW' : 'READY TO LISTEN';
      $('#homeVoiceHint').textContent = $('#homeQuickInput').value.trim() ? 'Check the words, then review the order.' : 'Tap the mic to speak, or type with Wispr Flow.';
    },
  });
  if (activeRec) {
    surface.classList.add('is-listening');
    $('#homeMic').setAttribute('aria-label', 'Stop listening');
    $('#voiceStateLabel').textContent = 'LISTENING';
    $('#homeVoiceHint').textContent = 'Listening now. Tap again to stop.';
  }
});

$('#homeRecent').addEventListener('click', async (event) => {
  if (event.target.closest('[data-start-order]')) { switchView('viewNew'); return; }
  const button = event.target.closest('[data-home-order]');
  if (!button) return;
  try { showOrder(await api(`/api/orders/${button.dataset.homeOrder}?lang=${state.replyLang}`)); switchView('viewNew'); }
  catch (error) { toast(`Could not open order: ${error.message}`); }
});
$('#homeAllOrders').addEventListener('click', () => switchView('viewBoard'));
document.addEventListener('voiceshop:order-created', refreshBoard);

function showShopSettings(shop) {
  state.shop = shop;
  $('#shopName').textContent = shop.name;
  $('#settingsName').value = shop.name;
  $('#settingsOwner').value = shop.owner || '';
  $('#settingsUpi').value = shop.upiId || '';
  $('#settingsLanguage').value = shop.language || 'hi-IN';
  $('#settingsReply').value = shop.replyLanguage || 'hinglish';
  $('#settingsVoice').checked = shop.voiceFeedback !== false;
  $('#lang').value = shop.language || 'hi-IN';
  state.replyLang = shop.replyLanguage || 'hinglish';
  renderHome();
}

$('#shopSettingsForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = $('#saveSettings');
  const status = $('#settingsStatus');
  button.disabled = true;
  status.textContent = 'Saving shop settings…';
  try {
    const response = await api('/api/shop', { method: 'PATCH', body: JSON.stringify({
      name: $('#settingsName').value, owner: $('#settingsOwner').value,
      upiId: $('#settingsUpi').value, language: $('#settingsLanguage').value,
      replyLanguage: $('#settingsReply').value, voiceFeedback: $('#settingsVoice').checked,
    }) });
    showShopSettings(response.shop);
    status.textContent = 'Shop settings saved.';
  } catch (error) {
    status.textContent = `Could not save: ${error.message}`;
  } finally { button.disabled = false; }
});

$('#restartTour').addEventListener('click', () => {
  localStorage.removeItem('voiceshop:onboarding:v1');
  location.reload();
});

$('#board').addEventListener('click', async (e) => {
  const open = e.target.closest('[data-open]');
  const adv = e.target.closest('[data-advance]');
  try {
    if (open) { showOrder(await api(`/api/orders/${open.dataset.open}?lang=${state.replyLang}`)); switchView('viewNew'); }
    if (adv) {
      adv.disabled = true;
      await api(`/api/orders/${adv.dataset.advance}`, { method: 'PATCH', body: JSON.stringify({ status: adv.dataset.next }) });
      await refreshBoard();
    }
  } catch (error) {
    if (adv) adv.disabled = false;
    toast(`Could not update order: ${error.message}`);
  }
});

function switchView(id) {
  document.querySelectorAll('.tabs button').forEach((b) => {
    const selected = b.dataset.view === id;
    b.setAttribute('aria-selected', String(selected));
    b.tabIndex = selected ? 0 : -1;
  });
  document.querySelectorAll('.view').forEach((v) => v.classList.toggle('hidden', v.id !== id));
  if (id === 'viewPrices') renderPrices();
  if (id === 'viewCredit') document.dispatchEvent(new Event('voiceshop:credit-open'));
}
document.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => switchView(b.dataset.view)));
$('.tabs').addEventListener('keydown', (event) => {
  const tabs = [...document.querySelectorAll('.tabs button')];
  const current = tabs.indexOf(document.activeElement);
  if (current < 0) return;
  const next = event.key === 'ArrowRight' ? (current + 1) % tabs.length
    : event.key === 'ArrowLeft' ? (current - 1 + tabs.length) % tabs.length
      : event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : -1;
  if (next < 0) return;
  event.preventDefault();
  tabs[next].focus();
  switchView(tabs[next].dataset.view);
});

// Prices are edited one product at a time so an interrupted save never loses the whole list.
function renderPrices() {
  const products = Object.values(catalogue);
  $('#priceList').innerHTML = products.length ? products.map((product) => `
    <form class="price-row" data-price-id="${esc(product.id)}">
      <label for="price-${esc(product.id)}">
        <strong>${esc(product.name)}</strong>
        <span class="small muted">per ${product.sellBy === 'kg' ? 'kg' : 'piece'}</span>
      </label>
      <div class="price-controls">
        <span aria-hidden="true">₹</span>
        <input id="price-${esc(product.id)}" name="price" type="number" min="0.01" max="100000" step="0.01" required value="${product.price}" inputmode="decimal">
        <button class="btn" type="submit">Save</button>
      </div>
      <p class="price-feedback small" role="status"></p>
    </form>`).join('') : '<p class="muted">Prices will appear when the shop catalogue loads.</p>';
}

$('#priceList').addEventListener('submit', async (event) => {
  const form = event.target.closest('[data-price-id]');
  if (!form) return;
  event.preventDefault();
  const input = form.elements.price;
  const feedback = form.querySelector('.price-feedback');
  const button = form.querySelector('button');
  button.disabled = true;
  feedback.textContent = 'Saving…';
  try {
    const result = await api(`/api/catalogue/${form.dataset.priceId}/price`, {
      method: 'PATCH', body: JSON.stringify({ price: input.value }),
    });
    catalogue[result.product.id] = result.product;
    feedback.textContent = `Saved at ${rupees(result.product.price)}`;
  } catch (error) {
    feedback.textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

// ---------- start ----------
(async function init() {
  try {
    const [health, samples, cat] = await Promise.all([api('/api/health'), api('/api/samples'), api('/api/catalogue')]);
    showShopSettings(health.shop);
    $('#engines').innerHTML = [
      `<span class="pill ${health.understanding.startsWith('gemini') ? 'on' : ''}">Understanding: ${esc(health.understanding)}</span>`,
      `<span class="pill ${health.speechToText.startsWith('sarvam') ? 'on' : ''}">🎧 Voice-note upload: ${esc(health.speechToText)}</span>`,
      `<span class="pill ${Recognition ? 'on' : ''}">Live mic: ${Recognition ? 'browser' : 'not supported here'}</span>`,
    ].join('');
    state.samples = samples;
    $('#sampleSelect').insertAdjacentHTML('beforeend', samples.map((s) => `<option value="${esc(s.id)}">${esc(s.label)}</option>`).join(''));
    catalogue = Object.fromEntries(cat.products.map((p) => [p.id, p]));
    state.catalogue = cat.products;
    renderPrices();
  } catch (err) {
    toast(`Could not reach the server: ${err.message}`);
  }
  refreshBoard();
})();
