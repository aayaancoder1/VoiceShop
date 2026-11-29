const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { upiLink, replyText } = require('../server/billing');

test('reply omits payment instructions when the shop has no UPI ID', () => {
  const order = { id: 'VS-101', items: [], total: 0, clarifications: [], unmatched: [], deliveryNote: '' };
  const shop = { name: 'Test Kirana', upiId: '' };
  assert.equal(upiLink(order, shop), null);
  assert.doesNotMatch(replyText(order, shop), /upi:\/\/pay|UPI se pay/);
});

test('shop price saves, validates, and changes the calculated line', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'voiceshop-prices-'));
  process.env.DATA_DIR = directory;
  const { update } = require('../server/prices');
  const { priceLine } = require('../server/billing');
  const original = priceLine('atta', 2).unitPrice;
  try {
    assert.equal(update('atta', 52).product.price, 52);
    assert.equal(priceLine('atta', 2).lineTotal, 104);
    assert.equal(JSON.parse(fs.readFileSync(path.join(directory, 'prices.json'))).atta, 52);
    assert.equal(update('atta', -1).status, 400);
    assert.equal(update('not-a-product', 10).status, 404);
    assert.equal(priceLine('atta', 2).lineTotal, 104);
  } finally {
    update('atta', original);
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
