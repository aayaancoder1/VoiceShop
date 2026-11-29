(() => {
  const list = document.querySelector('#creditList');
  const dialog = document.querySelector('#creditDialog');
  const form = document.querySelector('#creditForm');
  const total = document.querySelector('#creditOpenTotal');
  const count = document.querySelector('#creditEntryCount');
  let entries = [];
  let pending = null;
  const money = (value) => `₹${Number.isInteger(value) ? value : Number(value).toFixed(2)}`;
  const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));

  async function request(path, options) {
    const response = await fetch(path, options);
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || `Request failed (${response.status})`);
    return result;
  }

  function render() {
    const open = entries.filter((entry) => entry.status === 'open');
    total.textContent = money(open.reduce((sum, entry) => sum + entry.amount, 0));
    count.textContent = `${open.length} open · ${entries.length} total`;
    list.innerHTML = entries.length ? entries.map((entry) => `
      <div class="credit-entry ${entry.status === 'settled' ? 'settled' : ''}">
        <div><strong>${escape(entry.customer)}</strong><span>${escape(entry.note || 'No note added')}</span><small>${new Date(entry.createdAt).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })} · ${entry.status === 'open' ? 'To collect' : 'Settled'}</small></div>
        <div class="credit-entry-amount"><strong>${money(entry.amount)}</strong><button type="button" class="btn" data-credit-id="${escape(entry.id)}" data-credit-action="${entry.status === 'open' ? 'settled' : 'open'}">${entry.status === 'open' ? 'Mark settled' : 'Reopen'}</button></div>
      </div>`).join('') : `<div class="credit-empty"><svg viewBox="0 0 72 72" aria-hidden="true"><path d="M14 9h44v52H14zM22 20h28M22 29h22M22 38h28M22 48h13"/><circle cx="49" cy="49" r="9"/></svg><strong>No credit entries yet</strong><p>When a customer will pay later, record the amount here so it stays easy to find.</p></div>`;
  }

  async function load() {
    list.innerHTML = '<p class="muted">Loading credit activity…</p>';
    try { entries = (await request('/api/credit')).entries; render(); }
    catch (error) { list.innerHTML = `<div class="credit-empty"><strong>Could not load credit</strong><p>${escape(error.message)}</p><button type="button" class="btn" data-credit-retry>Try again</button></div>`; }
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const customer = document.querySelector('#creditCustomer').value.trim();
    const amount = Number(document.querySelector('#creditAmount').value);
    const note = document.querySelector('#creditNote').value.trim();
    pending = { kind: 'add', customer, amount, note };
    document.querySelector('#creditDialogTitle').textContent = 'Record Udhaar?';
    document.querySelector('#creditDialogText').textContent = `${customer} will owe ${money(amount)}${note ? ` for ${note}` : ''}. This will be saved to the shared shop ledger.`;
    document.querySelector('#creditDialogConfirm').textContent = 'Record credit';
    dialog.showModal();
  });

  list.addEventListener('click', (event) => {
    if (event.target.closest('[data-credit-retry]')) { load(); return; }
    const button = event.target.closest('[data-credit-id]');
    if (!button) return;
    const entry = entries.find((item) => item.id === button.dataset.creditId);
    if (!entry) return;
    pending = { kind: 'status', id: entry.id, status: button.dataset.creditAction };
    document.querySelector('#creditDialogTitle').textContent = pending.status === 'settled' ? 'Mark credit as settled?' : 'Reopen this credit?';
    document.querySelector('#creditDialogText').textContent = `${entry.customer} · ${money(entry.amount)}. ${pending.status === 'settled' ? 'Confirm that the customer has paid.' : 'This amount will return to the total still to collect.'}`;
    document.querySelector('#creditDialogConfirm').textContent = pending.status === 'settled' ? 'Mark settled' : 'Reopen credit';
    dialog.showModal();
  });

  dialog.addEventListener('close', async () => {
    const action = pending;
    pending = null;
    if (dialog.returnValue !== 'confirm' || !action) return;
    try {
      if (action.kind === 'add') {
        await request('/api/credit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(action) });
        form.reset();
      } else {
        await request(`/api/credit/${action.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: action.status }) });
      }
      await load();
      toast(action.kind === 'add' ? 'Credit recorded.' : action.status === 'settled' ? 'Credit marked settled.' : 'Credit reopened.');
    } catch (error) { toast(`Could not save credit: ${error.message}`); }
  });

  document.addEventListener('voiceshop:credit-open', load);
})();
