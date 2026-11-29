const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

test('shop preferences validate and persist without secrets', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'voiceshop-shop-'));
  process.env.DATA_DIR = directory;
  const shop = require('../server/shop');
  try {
    assert.equal(shop.get().language, 'hi-IN');
    assert.equal(shop.update({ name: 'Nayi Kirana', language: 'en-IN', owner: 'Asha' }).shop.name, 'Nayi Kirana');
    assert.equal(shop.get().owner, 'Asha');
    assert.equal(shop.update({ language: 'xx' }).status, 400);
    assert.equal(shop.get().language, 'en-IN');
    assert.equal(JSON.parse(fs.readFileSync(path.join(directory, 'shop.json'))).name, 'Nayi Kirana');
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
