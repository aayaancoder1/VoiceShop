// Built-in Hinglish / Hindi order understanding. Works with no API keys.
// Turns a messy spoken order ("bhaiya do kilo aata aur ek taaza bhej dena")
// into catalogue items, things to clarify, and words we could not place.

const { PRODUCTS, GROUPS, getProduct, groupMembers } = require('./catalogue');

const DEV_DIGITS = '०१२३४५६७८९';
const NUKTA_BASE = { 'क़': 'क', 'ख़': 'ख', 'ग़': 'ग', 'ज़': 'ज', 'ड़': 'ड', 'ढ़': 'ढ', 'फ़': 'फ', 'य़': 'य' };

function normalize(text) {
  let s = String(text || '').normalize('NFC');
  s = s.replace(/[०-९]/g, (d) => String(DEV_DIGITS.indexOf(d)));
  s = s.replace(/[क़-य़]/g, (c) => NUKTA_BASE[c] || c);
  s = s.replace(/़/g, '').replace(/ँ/g, 'ं'); // drop nukta, chandrabindu -> anusvara
  s = s.toLowerCase();
  s = s.replace(/(\d)(kgs?|kilo|gms?|grams?|g|ltr|l|ml)(?![a-z])/g, '$1 $2');
  return s;
}

function cleanSegment(seg) {
  return seg.replace(/[^a-z0-9ऀ-ॿ.\s]/g, ' ').replace(/(?<!\d)\.|\.(?!\d)/g, ' ').replace(/\s+/g, ' ').trim();
}

const SEPARATOR = /(?:[,;!?।\n|]|(?<!\d)\.|\.(?!\d))+|\s(?:aur|and|phir|fir|then|plus|और|फिर|तथा)\s/;

function splitSegments(text) {
  return normalize(text).split(SEPARATOR).map(cleanSegment).filter(Boolean);
}

const NUM_WORDS = {
  ek: 1, ik: 1, one: 1, do: 2, two: 2, teen: 3, three: 3, char: 4, chaar: 4, four: 4,
  paanch: 5, panch: 5, five: 5, chhe: 6, chhah: 6, chah: 6, six: 6, saat: 7, seven: 7,
  aath: 8, eight: 8, nau: 9, nine: 9, das: 10, ten: 10, gyarah: 11, eleven: 11,
  barah: 12, baarah: 12, twelve: 12, pandrah: 15, fifteen: 15, bees: 20, twenty: 20,
  pachas: 50, pachaas: 50, fifty: 50, half: 0.5, aadha: 0.5, adha: 0.5, aadhi: 0.5, adhi: 0.5,
  dedh: 1.5, derh: 1.5, dhai: 2.5, dhaai: 2.5, sawa: 1.25, sava: 1.25, pau: 0.25, paav: 0.25,
  'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पांच': 5, 'छह': 6, 'छः': 6, 'सात': 7, 'आठ': 8,
  'नौ': 9, 'दस': 10, 'ग्यारह': 11, 'बारह': 12, 'पंद्रह': 15, 'बीस': 20, 'पचास': 50,
  'आधा': 0.5, 'आधी': 0.5, 'डेढ': 1.5, 'ढाई': 2.5, 'सवा': 1.25, 'पाव': 0.25,
};
// "do" / "दो" is also the verb "give" ("bhej do"), so it only counts as 2 in a quantity position.
const AMBIGUOUS_NUMBERS = new Set(['do', 'दो']);

const UNIT_WORDS = {
  kg: ['kilo', 'kg', 'kgs', 'kilogram', 'kilograms', 'killo', 'किलो', 'केजी'],
  g: ['gram', 'grams', 'gm', 'gms', 'g', 'ग्राम'],
  l: ['litre', 'liter', 'litres', 'liters', 'ltr', 'l', 'लीटर'],
  ml: ['ml', 'मिली', 'एमएल'],
  pack: ['packet', 'packets', 'pack', 'packs', 'paket', 'pkt', 'पैकेट', 'पैकिट'],
  pc: ['piece', 'pieces', 'pc', 'pcs', 'nag', 'bottle', 'bottles', 'botal', 'पीस', 'बोतल'],
  dozen: ['dozen', 'darjan', 'दर्जन'],
};
const UNIT_OF = {};
for (const [unit, words] of Object.entries(UNIT_WORDS)) for (const w of words) UNIT_OF[w] = unit;

const LINKERS = new Set(['wala', 'wale', 'wali', 'vala', 'vale', 'ka', 'ki', 'ke', 'वाला', 'वाले', 'वाली', 'का', 'की', 'के']);
const SMALL = new Set(['chhota', 'chota', 'chhoti', 'choti', 'chhote', 'chote', 'small', 'छोटा', 'छोटी', 'छोटे']);
const LARGE = new Set(['bada', 'bara', 'badi', 'bari', 'bade', 'bare', 'big', 'large', 'बडा', 'बडी', 'बडे']);

// ---------- alias index ----------
const ALIASES = [];
for (const p of PRODUCTS) for (const a of p.aliases) ALIASES.push({ text: normalize(a), target: { type: 'product', id: p.id } });
for (const [id, g] of Object.entries(GROUPS)) for (const a of g.aliases) ALIASES.push({ text: normalize(a), target: { type: 'group', id } });
for (const a of ALIASES) a.words = a.text.split(' ').length;

function levenshtein(a, b) {
  const dp = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length];
}

function similarity(a, b) {
  if (a === b) return 1;
  return 1 - levenshtein(a, b) / Math.max(a.length, b.length);
}

function isDigitToken(t) {
  return /^\d+(?:\.\d+)?$/.test(t);
}

// Find product / group mentions, longest phrases first, fuzzy for longer words.
function findMentions(tokens) {
  const used = new Array(tokens.length).fill(false);
  const found = [];
  for (let n = 4; n >= 1; n--) {
    for (let i = 0; i + n <= tokens.length; i++) {
      const span = tokens.slice(i, i + n);
      if (used.slice(i, i + n).some(Boolean) || span.some(isDigitToken)) continue;
      if (n === 1 && (UNIT_OF[span[0]] || NUM_WORDS[span[0]] !== undefined)) continue;
      const windowText = span.join(' ');
      let best = null;
      for (const alias of ALIASES) {
        if (alias.words !== n) continue;
        const score = alias.text === windowText ? 1
          : alias.text.length >= 5 ? similarity(alias.text, windowText) : 0;
        if (score >= 0.8 && (!best || score > best.score)) best = { alias, score };
      }
      if (best) {
        for (let k = i; k < i + n; k++) used[k] = true;
        found.push({ start: i, end: i + n - 1, target: best.alias.target, heard: windowText });
      }
    }
  }
  return found.sort((a, b) => a.start - b.start);
}

function numberAt(tokens, i, mentionStarts, mentionEnds) {
  const t = tokens[i];
  if (isDigitToken(t)) return parseFloat(t);
  const v = NUM_WORDS[t];
  if (v === undefined) return null;
  if (AMBIGUOUS_NUMBERS.has(t)) {
    const next = tokens[i + 1];
    const quantityPosition = (next && (UNIT_OF[next] || LINKERS.has(next) || isDigitToken(next) || mentionStarts.has(i + 1)))
      || (mentionEnds.has(i - 1) && next === undefined);
    if (!quantityPosition) return null;
  }
  return v;
}

// Read quantities like "do kilo", "500 gram wala", "ek packet", "aadha kilo".
function readQuantities(tokens, from, to, mentionStarts, mentionEnds) {
  const out = [];
  for (let i = from; i <= to; i++) {
    const value = numberAt(tokens, i, mentionStarts, mentionEnds);
    if (value === null) continue;
    let unit = null;
    for (let j = i + 1; j <= Math.min(to, i + 2); j++) {
      if (UNIT_OF[tokens[j]]) { unit = UNIT_OF[tokens[j]]; i = j; break; }
      if (!LINKERS.has(tokens[j])) break;
    }
    out.push({ value, unit });
  }
  return out;
}

function sizePreference(tokens, from, to) {
  for (let i = from; i <= to; i++) {
    if (SMALL.has(tokens[i])) return 'small';
    if (LARGE.has(tokens[i])) return 'large';
  }
  return null;
}

function toBaseSize(q) {
  if (q.unit === 'g' || q.unit === 'ml') return q.value;
  if (q.unit === 'kg' || q.unit === 'l') return q.value * 1000;
  return null;
}

function countFrom(quantities) {
  const bare = quantities.find((q) => q.unit === null || q.unit === 'pack' || q.unit === 'pc');
  if (bare) return { qty: bare.value, explicit: true };
  const dozen = quantities.find((q) => q.unit === 'dozen');
  if (dozen) return { qty: dozen.value * 12, explicit: true };
  return { qty: 1, explicit: false };
}

function kiloFrom(quantities) {
  const weighed = quantities.find((q) => q.unit === 'kg' || q.unit === 'g');
  if (weighed) return { qty: weighed.unit === 'g' ? weighed.value / 1000 : weighed.value, explicit: true };
  const bare = quantities.find((q) => q.unit === null);
  if (bare) return { qty: bare.value, explicit: true };
  return { qty: 1, explicit: false };
}

function resolveMention(mention, quantities, pref) {
  if (mention.target.type === 'product') {
    const p = getProduct(mention.target.id);
    const q = p.sellBy === 'kg' ? kiloFrom(quantities) : countFrom(quantities);
    return { kind: 'item', productId: p.id, qty: q.qty, explicit: q.explicit, heard: mention.heard };
  }
  const groupId = mention.target.id;
  let options = groupMembers(groupId);
  const loose = options[0].sellBy === 'kg';
  const q = loose ? kiloFrom(quantities) : countFrom(quantities);
  if (!loose) {
    const sizes = quantities.map(toBaseSize).filter((s) => s !== null);
    const bySize = options.filter((p) => sizes.includes(p.size));
    if (bySize.length) options = bySize;
    const distinctSizes = new Set(options.map((p) => p.size));
    if (options.length > 1 && pref && distinctSizes.size === options.length) {
      const sorted = [...options].sort((a, b) => a.size - b.size);
      options = [pref === 'small' ? sorted[0] : sorted[sorted.length - 1]];
    }
  }
  if (options.length === 1) {
    return { kind: 'item', productId: options[0].id, qty: q.qty, explicit: q.explicit, heard: mention.heard };
  }
  return { kind: 'clarify', groupId, options: options.map((p) => p.id), qty: q.qty, explicit: q.explicit, heard: mention.heard };
}

function parseSegment(tokens) {
  const mentions = findMentions(tokens);
  const starts = new Set(mentions.map((m) => m.start));
  const ends = new Set(mentions.map((m) => m.end));
  if (!mentions.length) {
    const qs = readQuantities(tokens, 0, tokens.length - 1, starts, ends);
    return { results: [], leftover: qs.length ? tokens.join(' ') : null };
  }
  // Decide whether quantities come before ("do kilo aata") or after ("aata do kilo") the item.
  const firstPre = readQuantities(tokens, 0, mentions[0].start - 1, starts, ends);
  const before = firstPre.length > 0;
  const results = mentions.map((m, k) => {
    const prevEnd = k === 0 ? -1 : mentions[k - 1].end;
    const nextStart = k === mentions.length - 1 ? tokens.length : mentions[k + 1].start;
    let from = before ? prevEnd + 1 : m.end + 1;
    let to = before ? m.start - 1 : nextStart - 1;
    let qs = readQuantities(tokens, from, to, starts, ends);
    if (!qs.length && before && k === mentions.length - 1) {
      // "aata do kilo" style on the last item of a "before" segment
      from = m.end + 1; to = tokens.length - 1;
      qs = readQuantities(tokens, from, to, starts, ends);
    }
    const prefFrom = mentions.length === 1 ? 0 : Math.min(from, m.start);
    const prefTo = mentions.length === 1 ? tokens.length - 1 : Math.max(to, m.end);
    return resolveMention(m, qs, sizePreference(tokens, prefFrom, prefTo));
  });
  return { results, leftover: null };
}

const DELIVERY_HINTS = [
  { words: ['pickup', 'aake', 'jaunga', 'jaungi', 'lene', 'आके', 'जाऊंगा', 'जाऊंगी'], note: 'Customer will pick up' },
  { words: ['shaam', 'sham', 'evening', 'शाम'], note: 'Deliver by evening' },
  { words: ['subah', 'morning', 'सुबह'], note: 'Deliver in the morning' },
  { words: ['abhi', 'jaldi', 'turant', 'urgent', 'asap', 'अभी', 'जल्दी', 'तुरंत'], note: 'Deliver as soon as possible' },
  { words: ['kal', 'tomorrow', 'कल'], note: 'Deliver tomorrow' },
];

// "teen Maggi, nahi nahi, char Maggi": the speaker corrected themselves, so the later amount wins.
const SELF_CORRECTION = new Set(['nahi', 'nahin', 'nai', 'no', 'sorry', 'matlab', 'galti', 'actually', 'नहीं', 'मतलब', 'सॉरी']);

function deliveryNote(text) {
  const tokens = new Set(cleanSegment(normalize(text)).split(' '));
  const hit = DELIVERY_HINTS.find((h) => h.words.some((w) => tokens.has(w)));
  return hit ? hit.note : null;
}

// Main entry: transcript -> { items, clarifications, unmatched, deliveryNote }
function parseOrderText(text) {
  const items = [];
  const clarifications = [];
  const unmatched = [];
  let last = null;
  let correcting = false;
  const addItem = (r) => {
    const existing = items.find((i) => i.productId === r.productId);
    if (existing && correcting) Object.assign(existing, { qty: r.qty, heard: r.heard });
    else if (existing) existing.qty += r.qty;
    else items.push(r);
  };
  for (const seg of splitSegments(text)) {
    const segTokens = seg.split(' ');
    if (segTokens.some((t) => SELF_CORRECTION.has(t))) correcting = true;
    const { results, leftover } = parseSegment(segTokens);
    // A trailing fragment like ", chhota wala" refines the item just before it.
    if (!results.length && last && last.kind === 'clarify') {
      const chosen = resolveChoice(last.options, seg);
      if (chosen) {
        clarifications.splice(clarifications.indexOf(last), 1);
        addItem({ kind: 'item', productId: chosen, qty: last.qty, explicit: last.explicit, heard: `${last.heard} ${seg}` });
        last = null;
        continue;
      }
    }
    if (leftover) unmatched.push(leftover);
    for (const r of results) {
      last = r;
      if (r.kind === 'clarify') clarifications.push(r);
      else addItem(r);
    }
    if (results.length) correcting = false;
  }
  return { items, clarifications, unmatched, deliveryNote: deliveryNote(text) };
}

// Pick one of several options from a short spoken answer:
// "500 gram wala", "chhota", "pehla", "taaza wala".
function resolveChoice(optionIds, text) {
  const options = optionIds.map(getProduct).filter(Boolean);
  const tokens = cleanSegment(normalize(text)).split(' ').filter(Boolean);
  if (!tokens.length || !options.length) return null;

  const named = findMentions(tokens).map((m) => m.target).filter((t) => t.type === 'product' && optionIds.includes(t.id));
  if (named.length === 1) return named[0].id;

  const ordinalWords = { pehla: 0, pahla: 0, first: 0, 'पहला': 0, doosra: 1, dusra: 1, second: 1, 'दूसरा': 1 };
  const ordinal = tokens.map((t) => ordinalWords[t]).find((v) => v !== undefined);
  if (ordinal !== undefined && options[ordinal]) return options[ordinal].id;

  const quantities = readQuantities(tokens, 0, tokens.length - 1, new Set(), new Set([-1]));
  const sizes = quantities.map(toBaseSize).filter((s) => s !== null);
  const bySize = options.filter((p) => p.size && sizes.includes(p.size));
  if (bySize.length === 1) return bySize[0].id;

  const pref = sizePreference(tokens, 0, tokens.length - 1);
  const distinct = new Set(options.map((p) => p.size));
  if (pref && options.every((p) => p.size) && distinct.size === options.length) {
    const sorted = [...options].sort((a, b) => a.size - b.size);
    return (pref === 'small' ? sorted[0] : sorted[sorted.length - 1]).id;
  }
  return null;
}

// Words that tell us what a spoken correction wants to do.
function commandIntent(text, fallback = 'add') {
  const tokens = new Set(cleanSegment(normalize(text)).split(' '));
  const has = (words) => words.some((w) => tokens.has(w));
  if (has(['hata', 'hatao', 'hatado', 'remove', 'cancel', 'nikal', 'nikaal', 'nikalo', 'delete', 'mat', 'हटा', 'हटाओ', 'हटादो', 'निकाल', 'निकालो', 'मत'])
    || /nahi?n? chahiye|नहीं चाहिए/.test(normalize(text))) return 'remove';
  if (has(['add', 'aur', 'jod', 'jodo', 'daal', 'dalo', 'plus', 'bhi', 'extra', 'और', 'जोड', 'जोडो', 'डाल', 'डालो', 'भी'])) return 'add';
  if (has(['kar', 'karo', 'kardo', 'make', 'change', 'badal', 'कर', 'करो', 'करदो', 'बदल'])) return 'set';
  return fallback;
}

module.exports = { normalize, splitSegments, parseOrderText, resolveChoice, commandIntent, similarity };
