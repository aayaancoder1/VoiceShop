// Optional: Gemini reads the transcript when GEMINI_API_KEY is set.
// It only maps words to catalogue IDs and quantities. Prices and totals stay in billing.js.
// Anything invalid is thrown away, and we fall back to the built-in parser.
const { PRODUCTS, GROUPS, getProduct } = require('./catalogue');

const RAW_KEY = process.env.GEMINI_API_KEY || '';
const KEY = RAW_KEY.startsWith('your-') ? '' : RAW_KEY; // ignore the .env.example placeholder
const MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';

const enabled = () => Boolean(KEY);

function catalogueForPrompt() {
  const products = PRODUCTS.map((p) => `${p.id} | ${p.name} | sold ${p.sellBy === 'kg' ? 'per kg' : 'per piece'}${p.group ? ` | group ${p.group}` : ''} | also called: ${p.aliases.slice(0, 6).join(', ')}`);
  const groups = Object.entries(GROUPS).map(([id, g]) => `${id} | ${g.name} | also called: ${g.aliases.join(', ')}`);
  return `PRODUCTS (id | name | unit | group | aliases)\n${products.join('\n')}\n\nGROUPS (generic names with several products)\n${groups.join('\n')}`;
}

function buildPrompt(transcript) {
  return `You read WhatsApp voice-note orders sent to an Indian kirana store. The text may be Hindi, English, Hinglish or Devanagari, with filler words and repeats.

${catalogueForPrompt()}

Return JSON only:
{"items":[{"product_id":"<id>","quantity":<number>,"heard":"<words used>"}],
 "clarify":[{"group_id":"<group id>","option_ids":["<id>",...],"quantity":<number>,"heard":"<words>"}],
 "unmatched":["<item words not in the catalogue>"],
 "delivery_note":"Deliver by evening" | "Deliver in the morning" | "Deliver as soon as possible" | "Deliver tomorrow" | "Customer will pick up" | null}

Rules:
- quantity is in kg for items sold per kg (500 gram = 0.5), and a count of pieces otherwise (1 dozen = 12).
- If the customer names a group without saying which product or size, put it in "clarify" instead of guessing.
- "chhota" means the smallest size in that group, "bada" the largest.
- Never invent items. Ignore greetings and filler.

Transcript: """${transcript}"""`;
}

function validate(raw) {
  const items = [];
  for (const it of Array.isArray(raw.items) ? raw.items : []) {
    const p = getProduct(it.product_id);
    const qty = Number(it.quantity);
    if (!p || !(qty > 0) || qty > 500) continue;
    items.push({ kind: 'item', productId: p.id, qty, explicit: true, heard: String(it.heard || p.name) });
  }
  const clarifications = [];
  for (const c of Array.isArray(raw.clarify) ? raw.clarify : []) {
    const options = (c.option_ids || []).filter((id) => getProduct(id)?.group === c.group_id);
    if (!GROUPS[c.group_id] || options.length < 2) continue;
    const qty = Number(c.quantity) > 0 ? Number(c.quantity) : 1;
    clarifications.push({ kind: 'clarify', groupId: c.group_id, options, qty, explicit: true, heard: String(c.heard || '') });
  }
  const unmatched = (Array.isArray(raw.unmatched) ? raw.unmatched : []).map(String).filter(Boolean).slice(0, 10);
  const deliveryNote = typeof raw.delivery_note === 'string' ? raw.delivery_note : null;
  return { items, clarifications, unmatched, deliveryNote };
}

async function parseWithGemini(transcript) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(MODEL)}:generateContent`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': KEY },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: buildPrompt(transcript) }] }],
      generationConfig: { responseMimeType: 'application/json', temperature: 0 },
    }),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`Gemini HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
  return validate(JSON.parse(text));
}

module.exports = { enabled, parseWithGemini, MODEL };
