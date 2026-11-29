// VoiceShop server: zero dependencies, so `docker compose up` needs nothing but Node.
const http = require('http');
const fs = require('fs');
const path = require('path');

const { PRODUCTS, GROUPS } = require('./catalogue');
const { parseOrderText } = require('./parser');
const { replyText, upiLink, priceLine } = require('./billing');
const orders = require('./orders');
const store = require('./store');
const llm = require('./llm');
const stt = require('./stt');
const samples = require('./samples');
const prices = require('./prices');
const shop = require('./shop');
const credit = require('./credit');

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const MAX_BODY = 15 * 1024 * 1024;

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2',
};

function send(res, status, body, headers = {}) {
  const isJson = typeof body !== 'string' && !Buffer.isBuffer(body);
  res.writeHead(status, { 'Content-Type': isJson ? 'application/json; charset=utf-8' : 'text/plain; charset=utf-8', ...headers });
  res.end(isJson ? JSON.stringify(body) : body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) { reject(Object.assign(new Error('Body too large'), { status: 413 })); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function readJson(req) {
  const buf = await readBody(req);
  if (!buf.length) return {};
  try { return JSON.parse(buf.toString('utf8')); } catch { throw Object.assign(new Error('Invalid JSON'), { status: 400 }); }
}

function serveStatic(req, res) {
  const urlPath = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = path.normalize(path.join(PUBLIC_DIR, urlPath === '/' ? 'index.html' : urlPath));
  if (!file.startsWith(PUBLIC_DIR)) return send(res, 403, 'Forbidden');
  fs.readFile(file, (err, data) => {
    if (err) return send(res, 404, 'Not found');
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
}

async function understand(transcript) {
  if (llm.enabled()) {
    try {
      return { parsed: await llm.parseWithGemini(transcript), engine: `gemini (${llm.MODEL})` };
    } catch (err) {
      console.warn(`Gemini failed, using built-in parser: ${err.message}`);
      return { parsed: parseOrderText(transcript), engine: 'built-in (Gemini failed)' };
    }
  }
  return { parsed: parseOrderText(transcript), engine: 'built-in' };
}

function withReply(order, lang) {
  const details = shop.get();
  return { ...order, reply: replyText(order, details, lang), upi: upiLink(order, details) };
}

const routes = [
  ['GET', /^\/api\/health$/, async () => ({
    ok: true, shop: shop.get(),
    understanding: llm.enabled() ? `gemini (${llm.MODEL})` : 'built-in',
    speechToText: stt.enabled() ? `sarvam (${stt.MODEL})` : 'key not set',
  })],
  ['GET', /^\/api\/shop$/, async () => ({ shop: shop.get() })],
  ['PATCH', /^\/api\/shop$/, async (req) => {
    const result = shop.update(await readJson(req));
    return result.error ? [result.status, { error: result.error }] : result;
  }],
  ['GET', /^\/api\/credit$/, async () => ({ entries: credit.all() })],
  ['POST', /^\/api\/credit$/, async (req) => {
    const result = credit.add(await readJson(req));
    return result.error ? [result.status, { error: result.error }] : [201, result];
  }],
  ['PATCH', /^\/api\/credit\/([\w-]+)$/, async (req, [id]) => {
    const body = await readJson(req);
    const result = credit.setStatus(id, body.status);
    return result.error ? [result.status, { error: result.error }] : result;
  }],
  ['GET', /^\/api\/catalogue$/, async () => ({ products: PRODUCTS, groups: GROUPS })],
  ['PATCH', /^\/api\/catalogue\/([\w-]+)\/price$/, async (req, [id]) => {
    const body = await readJson(req);
    const result = prices.update(id, body.price);
    return result.error ? [result.status, { error: result.error }] : result;
  }],
  ['GET', /^\/api\/samples$/, async () => samples],
  ['GET', /^\/api\/orders$/, async () => store.all()],
  ['POST', /^\/api\/preview$/, async (req) => {
    const body = await readJson(req);
    const transcript = String(body.transcript || '').trim();
    if (!transcript) return [400, { error: 'Speak or type an order first.' }];
    if (transcript.length > 4000) return [400, { error: 'That order is too long.' }];
    const { parsed, engine } = await understand(transcript);
    const items = parsed.items.map((item) => priceLine(item.productId, item.qty)).filter(Boolean);
    return {
      transcript, engine, items,
      clarifications: parsed.clarifications.map((item) => ({ ...item, groupName: GROUPS[item.groupId]?.name || item.groupId })),
      unmatched: parsed.unmatched, deliveryNote: parsed.deliveryNote,
      total: Math.round(items.reduce((sum, item) => sum + item.lineTotal, 0) * 100) / 100,
    };
  }],

  ['POST', /^\/api\/orders$/, async (req) => {
    const body = await readJson(req);
    const transcript = String(body.transcript || '').trim();
    if (!transcript) return [400, { error: 'Say or paste an order first.' }];
    if (transcript.length > 4000) return [400, { error: 'That order is too long.' }];
    const { parsed, engine } = await understand(transcript);
    if (body.choices && typeof body.choices === 'object') {
      const remaining = [];
      for (const question of parsed.clarifications) {
        const selected = body.choices[question.groupId];
        if (!selected) { remaining.push(question); continue; }
        if (!question.options.includes(selected)) return [400, { error: `That ${question.groupId} choice is not available.` }];
        parsed.items.push({ productId: selected, qty: question.qty, heard: question.heard });
      }
      parsed.clarifications = remaining;
    }
    const order = orders.createOrder({ transcript, parsed, engine, source: body.source, customer: body.customer, phone: body.phone, language: body.language });
    return [201, withReply(order, body.replyLang)];
  }],

  ['GET', /^\/api\/orders\/([\w-]+)$/, async (req, [id], url) => {
    const order = store.find(id);
    return order ? withReply(order, url.searchParams.get('lang')) : [404, { error: 'Order not found' }];
  }],

  ['POST', /^\/api\/orders\/([\w-]+)\/command$/, async (req, [id]) => {
    const order = store.find(id);
    if (!order) return [404, { error: 'Order not found' }];
    const body = await readJson(req);
    const text = String(body.text || '').trim();
    if (!text) return [400, { error: 'Nothing was said.' }];
    const message = orders.applyCommand(order, text);
    return { message, order: withReply(order, body.replyLang) };
  }],

  ['POST', /^\/api\/orders\/([\w-]+)\/resolve$/, async (req, [id]) => {
    const order = store.find(id);
    if (!order) return [404, { error: 'Order not found' }];
    const body = await readJson(req);
    const message = orders.resolveClarification(order, body.clarificationId, body.productId);
    if (!message) return [400, { error: 'That choice is not available.' }];
    return { message, order: withReply(order, body.replyLang) };
  }],

  ['PATCH', /^\/api\/orders\/([\w-]+)$/, async (req, [id]) => {
    const order = store.find(id);
    if (!order) return [404, { error: 'Order not found' }];
    const body = await readJson(req);
    if (body.status && !orders.setStatus(order, body.status)) return [400, { error: 'Unknown status' }];
    if (body.productId && !orders.setQty(order, body.productId, Number(body.qty))) return [400, { error: 'Item not in order' }];
    if (typeof body.customer === 'string') { order.customer = body.customer.trim(); store.save(); }
    return withReply(order, body.replyLang);
  }],

  ['POST', /^\/api\/transcribe$/, async (req) => {
    if (!stt.enabled()) return [501, { error: 'key not set', detail: 'Set SARVAM_API_KEY to transcribe uploaded voice notes. Live mic and samples still work.' }];
    const audio = await readBody(req);
    if (!audio.length) return [400, { error: 'No audio received' }];
    const name = String(req.headers['x-filename'] || 'voice-note').replace(/[^\w.-]/g, '_');
    return stt.transcribe(audio, req.headers['content-type'], name);
  }],

];

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  if (!url.pathname.startsWith('/api/')) return serveStatic(req, res);
  const route = routes.find(([method, re]) => method === req.method && re.test(url.pathname));
  if (!route) return send(res, 404, { error: 'No such API route' });
  try {
    const params = url.pathname.match(route[1]).slice(1);
    const out = await route[2](req, params, url);
    // Handlers return either data, or [statusCode, body] for non-200 replies.
    if (Array.isArray(out) && out.length === 2 && typeof out[0] === 'number') send(res, out[0], out[1]);
    else send(res, 200, out);
  } catch (err) {
    console.error(err);
    send(res, err.status || 500, { error: err.status ? err.message : 'Something went wrong on the server.', detail: err.message });
  }
});

if (require.main === module) {
  server.listen(PORT, () => {
    console.log(`VoiceShop running on http://localhost:${PORT}`);
    console.log(`Understanding: ${llm.enabled() ? `Gemini (${llm.MODEL})` : 'built-in Hinglish parser (no key needed)'}`);
    console.log(`Voice-note transcription: ${stt.enabled() ? `Sarvam (${stt.MODEL})` : 'key not set (live mic + samples still work)'}`);
  });
}

module.exports = server;
