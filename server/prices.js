// Shop-specific price overrides. Catalogue names and aliases remain fixed for the prototype.
const fs = require('fs');
const path = require('path');
const { getProduct, PRODUCTS } = require('./catalogue');

const dataDir = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const file = path.join(dataDir, 'prices.json');

function load() {
  let saved;
  try {
    saved = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') console.warn(`Could not read prices: ${error.message}`);
    return;
  }
  if (!saved || typeof saved !== 'object') return;
  for (const [id, value] of Object.entries(saved)) {
    const product = getProduct(id);
    if (product && Number.isFinite(value) && value > 0 && value <= 100000) product.price = value;
  }
}

function update(id, value) {
  const product = getProduct(id);
  if (!product) return { error: 'Product not found', status: 404 };
  const price = Number(value);
  if (!Number.isFinite(price) || price <= 0 || price > 100000 || Math.round(price * 100) !== price * 100) {
    return { error: 'Enter a price from ₹0.01 to ₹100,000 with at most two decimals.', status: 400 };
  }
  const previous = product.price;
  product.price = price;
  try {
    fs.mkdirSync(dataDir, { recursive: true });
    const prices = Object.fromEntries(PRODUCTS.map((item) => [item.id, item.price]));
    const temporary = `${file}.tmp`;
    fs.writeFileSync(temporary, JSON.stringify(prices, null, 2));
    fs.renameSync(temporary, file);
  } catch (error) {
    product.price = previous;
    return { error: `Could not save the price: ${error.message}`, status: 500 };
  }
  return { product };
}

load();
module.exports = { update };
