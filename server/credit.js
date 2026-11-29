const fs = require('fs');
const path = require('path');

const dataDir = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const file = path.join(dataDir, 'credit.json');
let entries = [];
try {
  const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (Array.isArray(saved)) entries = saved;
} catch (error) {
  if (error.code !== 'ENOENT') console.warn(`Could not read credit ledger: ${error.message}`);
}

function persist(next) {
  try {
    fs.mkdirSync(dataDir, { recursive: true });
    const temporary = `${file}.tmp`;
    fs.writeFileSync(temporary, JSON.stringify(next, null, 2));
    fs.renameSync(temporary, file);
    entries = next;
    return null;
  } catch (error) { return `Could not save credit ledger: ${error.message}`; }
}

const all = () => entries.map((entry) => ({ ...entry }));

function add(input) {
  const customer = String(input?.customer || '').trim();
  const note = String(input?.note || '').trim();
  const amount = Number(input?.amount);
  if (!customer || customer.length > 80) return { status: 400, error: 'Enter a customer name up to 80 characters.' };
  if (!Number.isFinite(amount) || amount <= 0 || amount > 100000 || Math.round(amount * 100) !== amount * 100) return { status: 400, error: 'Enter an amount from ₹0.01 to ₹100,000.' };
  if (note.length > 200) return { status: 400, error: 'Keep the note under 200 characters.' };
  const entry = {
    id: `CR-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    customer, amount, note, status: 'open', createdAt: new Date().toISOString(), settledAt: null,
  };
  const error = persist([entry, ...entries]);
  return error ? { status: 500, error } : { entry };
}

function setStatus(id, status) {
  if (!['open', 'settled'].includes(status)) return { status: 400, error: 'Unknown credit status.' };
  const current = entries.find((entry) => entry.id === id);
  if (!current) return { status: 404, error: 'Credit entry not found.' };
  const updated = { ...current, status, settledAt: status === 'settled' ? new Date().toISOString() : null };
  const error = persist(entries.map((entry) => entry.id === id ? updated : entry));
  return error ? { status: 500, error } : { entry: updated };
}

module.exports = { all, add, setStatus };
