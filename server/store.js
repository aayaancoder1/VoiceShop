// Tiny JSON-file store. Good enough for a single shop's prototype; swap for a database later.
const fs = require('fs');
const path = require('path');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const FILE = path.join(DATA_DIR, 'orders.json');

let state = { nextId: 101, orders: [] };

function load() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    if (fs.existsSync(FILE)) state = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  } catch (err) {
    console.warn(`Could not read ${FILE}, starting empty: ${err.message}`);
  }
}

function save() {
  try {
    const tmp = `${FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2));
    fs.renameSync(tmp, FILE);
  } catch (err) {
    console.warn(`Could not save orders: ${err.message}`);
  }
}

function nextOrderId() {
  const id = `VS-${state.nextId}`;
  state.nextId += 1;
  return id;
}

const all = () => state.orders;
const find = (id) => state.orders.find((o) => o.id === id) || null;

function insert(order) {
  state.orders.unshift(order);
  save();
  return order;
}

function clear() {
  state = { nextId: 101, orders: [] };
  save();
}

load();

module.exports = { all, find, insert, save, nextOrderId, clear };
