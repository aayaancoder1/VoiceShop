// Order lifecycle: create from a transcript, fix it by voice, resolve questions, move through statuses.
const { getProduct, GROUPS } = require('./catalogue');
const { parseOrderText, resolveChoice, commandIntent, splitSegments } = require('./parser');
const { recalc, formatQty } = require('./billing');
const store = require('./store');

const STATUSES = ['new', 'packed', 'delivered', 'paid'];
let clarifySeq = 1;

function toClarification(c) {
  return { id: `c${Date.now().toString(36)}${clarifySeq++}`, groupId: c.groupId, groupName: GROUPS[c.groupId]?.name || c.groupId, heard: c.heard, qty: c.qty, options: c.options };
}

function createOrder({ transcript, parsed, engine, source, customer, phone, language }) {
  const order = {
    id: store.nextOrderId(),
    createdAt: new Date().toISOString(),
    status: 'new',
    source: source || 'text',
    engine,
    language: language || null,
    customer: (customer || '').trim(),
    phone: (phone || '').replace(/[^\d]/g, ''),
    transcript,
    items: parsed.items.map((i) => ({ productId: i.productId, qty: i.qty, heard: i.heard })),
    clarifications: parsed.clarifications.map(toClarification),
    unmatched: parsed.unmatched,
    deliveryNote: parsed.deliveryNote,
    history: [],
  };
  recalc(order);
  return store.insert(order);
}

function addQty(order, productId, qty) {
  const existing = order.items.find((i) => i.productId === productId);
  if (existing) existing.qty += qty;
  else order.items.push({ productId, qty });
}

function label(productId, qty) {
  const p = getProduct(productId);
  return `${p.name} ${formatQty({ sellBy: p.sellBy, qty })}`;
}

function resolveClarification(order, clarificationId, productId) {
  const c = order.clarifications.find((x) => x.id === clarificationId);
  if (!c || !c.options.includes(productId)) return null;
  order.clarifications = order.clarifications.filter((x) => x.id !== clarificationId);
  addQty(order, productId, c.qty);
  recalc(order);
  const msg = `Chosen: ${label(productId, c.qty)}`;
  order.history.push({ at: new Date().toISOString(), said: null, did: msg });
  store.save();
  return msg;
}

// A spoken correction from the shopkeeper: "coke hata do", "aata teen kilo kar do",
// "ek maggi aur", or an answer to an open question: "500 gram wala", "taaza".
function applyCommand(order, text) {
  const did = [];

  if (order.clarifications.length) {
    for (const c of [...order.clarifications]) {
      const choice = resolveChoice(c.options, text);
      if (choice) { did.push(resolveClarification(order, c.id, choice)); break; }
    }
    if (did.length) return finish(order, text, did);
  }

  // "ande hata do aur do maggi" holds two commands: handle each part on its own.
  // A part with no command word borrows one from a following part that names no item ("coke, nahi chahiye").
  const parts = splitSegments(text);
  parts.forEach((part, k) => {
    let intent = commandIntent(part, null);
    const next = parts[k + 1] ? parseOrderText(parts[k + 1]) : null;
    if (!intent && next && !next.items.length && !next.clarifications.length) intent = commandIntent(parts[k + 1], null);
    applyOne(order, part, intent || 'add', did);
  });

  if (!did.length) did.push("Sorry, I didn't catch an item. Try again, e.g. \"Coke hata do\" or \"aata teen kilo kar do\".");
  recalc(order);
  return finish(order, text, did);
}

function applyOne(order, text, intent, did) {
  const parsed = parseOrderText(text);
  const groupItems = (groupId) => order.items.filter((i) => getProduct(i.productId)?.group === groupId);

  if (intent === 'remove') {
    for (const p of parsed.items) {
      if (order.items.some((i) => i.productId === p.productId)) {
        order.items = order.items.filter((i) => i.productId !== p.productId);
        did.push(`Removed ${getProduct(p.productId).name}`);
      }
    }
    for (const c of parsed.clarifications) {
      for (const i of groupItems(c.groupId)) {
        order.items = order.items.filter((x) => x !== i);
        did.push(`Removed ${getProduct(i.productId).name}`);
      }
      const before = order.clarifications.length;
      order.clarifications = order.clarifications.filter((x) => x.groupId !== c.groupId);
      if (order.clarifications.length < before) did.push(`Dropped the ${GROUPS[c.groupId].name} question`);
    }
  } else if (intent === 'set') {
    for (const p of parsed.items.filter((x) => x.explicit)) {
      const existing = order.items.find((i) => i.productId === p.productId);
      if (existing) existing.qty = p.qty; else order.items.push({ productId: p.productId, qty: p.qty });
      did.push(`${label(p.productId, p.qty)} set`);
    }
    for (const c of parsed.clarifications.filter((x) => x.explicit)) {
      const matches = groupItems(c.groupId);
      if (matches.length === 1) { matches[0].qty = c.qty; did.push(`${label(matches[0].productId, c.qty)} set`); }
    }
  } else {
    for (const p of parsed.items) { addQty(order, p.productId, p.qty); did.push(`Added ${label(p.productId, p.qty)}`); }
    for (const c of parsed.clarifications) { order.clarifications.push(toClarification(c)); did.push(`Which ${GROUPS[c.groupId].name}?`); }
  }
}

function finish(order, text, did) {
  const message = did.join('. ');
  order.history.push({ at: new Date().toISOString(), said: text, did: message });
  store.save();
  return message;
}

function setStatus(order, status) {
  if (!STATUSES.includes(status)) return false;
  order.status = status;
  store.save();
  return true;
}

function setQty(order, productId, qty) {
  if (!(qty > 0)) order.items = order.items.filter((i) => i.productId !== productId);
  else {
    const it = order.items.find((i) => i.productId === productId);
    if (!it) return false;
    it.qty = qty;
  }
  recalc(order);
  store.save();
  return true;
}

module.exports = { createOrder, applyCommand, resolveClarification, setStatus, setQty, STATUSES };
