const fs = require('fs');
const path = require('path');

const dataDir = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const file = path.join(dataDir, 'shop.json');
const defaults = {
  name: process.env.SHOP_NAME || 'Sharma General Store',
  owner: '',
  language: 'hi-IN',
  replyLanguage: 'hinglish',
  voiceFeedback: true,
  upiId: process.env.SHOP_UPI_ID || '',
};
let current = { ...defaults };

try {
  const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (saved && typeof saved === 'object') current = { ...current, ...saved };
} catch (error) {
  if (error.code !== 'ENOENT') console.warn(`Could not read shop settings: ${error.message}`);
}

const get = () => ({ ...current });

function update(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { status: 400, error: 'Invalid shop details.' };
  const next = { ...current };
  if ('name' in input) {
    if (typeof input.name !== 'string' || !input.name.trim() || input.name.trim().length > 80) return { status: 400, error: 'Enter a shop name up to 80 characters.' };
    next.name = input.name.trim();
  }
  if ('owner' in input) {
    if (typeof input.owner !== 'string' || input.owner.trim().length > 80) return { status: 400, error: 'Owner name is too long.' };
    next.owner = input.owner.trim();
  }
  if ('language' in input) {
    if (!['hi-IN', 'en-IN'].includes(input.language)) return { status: 400, error: 'Choose a supported language.' };
    next.language = input.language;
  }
  if ('replyLanguage' in input) {
    if (!['hinglish', 'hi', 'en'].includes(input.replyLanguage)) return { status: 400, error: 'Choose a supported reply language.' };
    next.replyLanguage = input.replyLanguage;
  }
  if ('voiceFeedback' in input) next.voiceFeedback = Boolean(input.voiceFeedback);
  if ('upiId' in input) {
    if (typeof input.upiId !== 'string' || input.upiId.trim().length > 100) return { status: 400, error: 'UPI ID is too long.' };
    next.upiId = input.upiId.trim();
  }
  try {
    fs.mkdirSync(dataDir, { recursive: true });
    const temporary = `${file}.tmp`;
    fs.writeFileSync(temporary, JSON.stringify(next, null, 2));
    fs.renameSync(temporary, file);
    current = next;
    return { shop: get() };
  } catch (error) {
    return { status: 500, error: `Could not save shop details: ${error.message}` };
  }
}

module.exports = { get, update };
