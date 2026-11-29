const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

test('credit ledger records and settles a customer balance', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'voiceshop-credit-'));
  process.env.DATA_DIR = directory;
  const credit = require('../server/credit');
  try {
    assert.equal(credit.add({ customer: '', amount: 20 }).status, 400);
    assert.equal(credit.add({ customer: 'Asha', amount: -3 }).status, 400);
    const { entry } = credit.add({ customer: 'Asha', amount: 125.5, note: 'Atta and tea' });
    assert.equal(entry.status, 'open');
    assert.equal(credit.all().length, 1);
    assert.equal(credit.setStatus(entry.id, 'settled').entry.status, 'settled');
    assert.ok(credit.all()[0].settledAt);
    assert.equal(JSON.parse(fs.readFileSync(path.join(directory, 'credit.json')))[0].status, 'settled');
    assert.equal(credit.setStatus(entry.id, 'open').entry.settledAt, null);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
