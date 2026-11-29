// All money is calculated here, in plain code. The AI model never does arithmetic.
const { getProduct } = require('./catalogue');

const round2 = (x) => Math.round(x * 100) / 100;

function priceLine(productId, qty) {
  const p = getProduct(productId);
  if (!p) return null;
  const q = p.sellBy === 'kg' ? round2(qty) : Math.max(1, Math.round(qty));
  return { productId, name: p.name, sellBy: p.sellBy, qty: q, unitPrice: p.price, lineTotal: round2(p.price * q) };
}

function recalc(order) {
  order.items = order.items.map((i) => priceLine(i.productId, i.qty)).filter(Boolean);
  order.total = round2(order.items.reduce((s, i) => s + i.lineTotal, 0));
  return order;
}

function formatQty(item) {
  if (item.sellBy === 'kg') return item.qty < 1 ? `${Math.round(item.qty * 1000)} g` : `${item.qty} kg`;
  return `× ${item.qty}`;
}

const rupees = (x) => `₹${Number.isInteger(x) ? x : x.toFixed(2)}`;

function upiLink(order, shop) {
  if (!shop.upiId) return null;
  const params = new URLSearchParams({
    pa: shop.upiId, pn: shop.name, am: order.total.toFixed(2), cu: 'INR', tn: `Order ${order.id}`,
  });
  return `upi://pay?${params.toString()}`;
}

const REPLY = {
  hinglish: {
    hello: (n) => `Namaste${n ? ` ${n} ji` : ''}! Aapka order note kar liya hai 🙏`,
    total: 'Total',
    pay: 'UPI se pay karein',
    pending: (list) => `Ek baat confirm karni hai: ${list}`,
    missing: (list) => `Yeh abhi stock mein nahi hai: ${list}`,
    delivery: { 'Deliver by evening': 'Shaam tak bhej denge.', 'Deliver in the morning': 'Subah bhej denge.', 'Deliver as soon as possible': 'Abhi bhej rahe hain.', 'Deliver tomorrow': 'Kal bhej denge.', 'Customer will pick up': 'Aap aake le jaiye, packed rahega.' },
    thanks: 'Dhanyavaad',
  },
  hi: {
    hello: (n) => `नमस्ते${n ? ` ${n} जी` : ''}! आपका ऑर्डर नोट कर लिया है 🙏`,
    total: 'कुल',
    pay: 'UPI से भुगतान करें',
    pending: (list) => `एक बात पक्की करनी है: ${list}`,
    missing: (list) => `यह अभी स्टॉक में नहीं है: ${list}`,
    delivery: { 'Deliver by evening': 'शाम तक भेज देंगे।', 'Deliver in the morning': 'सुबह भेज देंगे।', 'Deliver as soon as possible': 'अभी भेज रहे हैं।', 'Deliver tomorrow': 'कल भेज देंगे।', 'Customer will pick up': 'आप आकर ले जाइए, पैक रहेगा।' },
    thanks: 'धन्यवाद',
  },
  en: {
    hello: (n) => `Hello${n ? ` ${n}` : ''}! We've noted your order 🙏`,
    total: 'Total',
    pay: 'Pay by UPI',
    pending: (list) => `Please confirm: ${list}`,
    missing: (list) => `Not in stock right now: ${list}`,
    delivery: { 'Deliver by evening': "We'll deliver by evening.", 'Deliver in the morning': "We'll deliver in the morning.", 'Deliver as soon as possible': "We're sending it now.", 'Deliver tomorrow': "We'll deliver tomorrow.", 'Customer will pick up': "It'll be packed and ready for pickup." },
    thanks: 'Thank you',
  },
};

function replyText(order, shop, lang = 'hinglish') {
  const t = REPLY[lang] || REPLY.hinglish;
  const lines = [t.hello(order.customer)];
  lines.push('');
  order.items.forEach((i, n) => lines.push(`${n + 1}. ${i.name} ${formatQty(i)} = ${rupees(i.lineTotal)}`));
  lines.push('');
  lines.push(`*${t.total}: ${rupees(order.total)}*`);
  if (order.clarifications.length) {
    lines.push(t.pending(order.clarifications.map((c) => c.options.map((id) => getProduct(id).name).join(' / ')).join('; ')));
  }
  if (order.unmatched.length) lines.push(t.missing(order.unmatched.join(', ')));
  if (order.deliveryNote && t.delivery[order.deliveryNote]) lines.push(t.delivery[order.deliveryNote]);
  lines.push('');
  if (shop.upiId) {
    lines.push(`${t.pay}: ${shop.upiId}`);
    lines.push(upiLink(order, shop));
  }
  lines.push(`${t.thanks}, ${shop.name}`);
  return lines.join('\n');
}

module.exports = { priceLine, recalc, formatQty, replyText, upiLink, round2 };
