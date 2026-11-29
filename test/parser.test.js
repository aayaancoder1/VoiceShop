const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('os');
const path = require('path');
const fs = require('fs');

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'voiceshop-test-'));
const { parseOrderText, resolveChoice, commandIntent } = require('../server/parser');
const { createOrder, applyCommand } = require('../server/orders');
const samples = require('../server/samples');

const pick = (parsed) => Object.fromEntries(parsed.items.map((i) => [i.productId, i.qty]));

test('Hinglish voice note with a trailing "chhota wala" and a delivery time', () => {
  const p = parseOrderText('Bhaiya do kilo aata, ek Amul Taaza, aur woh wala Surf, chhota wala. Shaam tak bhej dena.');
  assert.deepEqual(pick(p), { atta: 2, 'taaza-500': 1, 'surf-500': 1 });
  assert.equal(p.clarifications.length, 0);
  assert.equal(p.deliveryNote, 'Deliver by evening');
});

test('Devanagari Hindi, where the final "bhej do" is a verb and not the number two', () => {
  const p = parseOrderText('भैया दो किलो आटा, एक किलो चीनी, आधा किलो प्याज़ और दो पैकेट मैगी भेज दो');
  assert.deepEqual(pick(p), { atta: 2, sugar: 1, onion: 0.5, maggi: 2 });
});

test('quantity after the item: "aata do kilo cheeni ek kilo"', () => {
  assert.deepEqual(pick(parseOrderText('aata do kilo cheeni ek kilo')), { atta: 2, sugar: 1 });
});

test('generic names become questions instead of guesses', () => {
  const p = parseOrderText('ek dozen ande, doodh do, aur dal ek kilo');
  assert.deepEqual(pick(p), { eggs: 12 });
  assert.deepEqual(p.clarifications.map((c) => [c.groupId, c.qty]), [['milk', 2], ['dal', 1]]);
});

test('size picks the variant: "do 500 gram wale surf"', () => {
  assert.deepEqual(pick(parseOrderText('do 500 gram wale surf')), { 'surf-500': 2 });
  assert.deepEqual(pick(parseOrderText('ek kilo wala surf')), { 'surf-1000': 1 });
});

test('self-correction: "teen Maggi, nahi nahi, char Maggi" keeps the later amount', () => {
  assert.deepEqual(pick(parseOrderText('Bhaiya teen Maggi, nahi nahi, char Maggi. Do Parle G')), { maggi: 4, 'parle-g': 2 });
});

test('items not in the catalogue are reported, not dropped silently', () => {
  const p = parseOrderText('do maggi, haldi ka ek packet');
  assert.deepEqual(pick(p), { maggi: 2 });
  assert.equal(p.unmatched.length, 1);
});

test('answers to a question: name, size, "chhota", ordinal', () => {
  assert.equal(resolveChoice(['taaza-500', 'gold-500'], 'taaza wala'), 'taaza-500');
  assert.equal(resolveChoice(['surf-500', 'surf-1000'], 'ek kilo wala'), 'surf-1000');
  assert.equal(resolveChoice(['surf-500', 'surf-1000'], 'chhota'), 'surf-500');
  assert.equal(resolveChoice(['toor-dal', 'moong-dal'], 'doosra'), 'moong-dal');
});

test('command intent', () => {
  assert.equal(commandIntent('coke hata do'), 'remove');
  assert.equal(commandIntent('aata teen kilo kar do'), 'set');
  assert.equal(commandIntent('ek maggi aur'), 'add');
  assert.equal(commandIntent('कोक नहीं चाहिए'), 'remove');
});

test('end to end: bill, spoken corrections and totals computed in code', () => {
  const transcript = 'do kilo aata, teen maggi aur ek coke, doodh bhi';
  const order = createOrder({ transcript, parsed: parseOrderText(transcript), engine: 'built-in' });
  assert.equal(order.total, 45 * 2 + 14 * 3 + 40);
  assert.equal(order.clarifications.length, 1);

  applyCommand(order, 'taaza wala');
  assert.equal(order.clarifications.length, 0);
  assert.equal(order.total, 90 + 42 + 40 + 27);

  applyCommand(order, 'coke hata do');
  applyCommand(order, 'aata teen kilo kar do');
  applyCommand(order, 'ek parle g aur');
  assert.deepEqual(Object.fromEntries(order.items.map((i) => [i.productId, i.qty])), { atta: 3, maggi: 3, 'taaza-500': 1, 'parle-g': 1 });
  assert.equal(order.total, 135 + 42 + 27 + 10);

  applyCommand(order, 'maggi hata do aur do coke');
  applyCommand(order, 'parle g, nahi chahiye');
  assert.deepEqual(Object.fromEntries(order.items.map((i) => [i.productId, i.qty])), { atta: 3, 'taaza-500': 1, coke: 2 });
});

test('every sample order produces at least one item', () => {
  for (const s of samples) assert.ok(parseOrderText(s.transcript).items.length > 0, s.id);
});
