const { test, expect } = require('@playwright/test');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const pageUrl = pathToFileURL(path.join(__dirname, '..', 'public', 'index.html')).href;

test.beforeEach(async ({ page }) => {
  // Keep UI checks usable where localhost traffic is restricted.
  await page.addInitScript(() => {
    try { localStorage.setItem('voiceshop:onboarding:v1', JSON.stringify({ completed: true })); } catch {}
    const products = [{ id: 'atta', name: 'Atta (loose)', price: 45, sellBy: 'kg', aliases: [] }];
    const orders = [];
    window.fetch = async (url, options = {}) => {
      const path = String(url);
      let body;
      if (path === '/api/health') body = { shop: { name: 'Test Kirana' }, understanding: 'built-in', speechToText: 'key not set' };
      else if (path === '/api/samples') body = [{ id: 'sample', label: 'Atta order', transcript: 'do kilo aata', customer: 'Rani' }];
      else if (path === '/api/catalogue') body = { products, groups: {} };
      else if (path === '/api/credit') body = { entries: [] };
      else if (path === '/api/preview') {
        const transcript = JSON.parse(options.body).transcript;
        body = { transcript, items: [{ productId: 'atta', name: 'Atta (loose)', sellBy: 'kg', qty: 2, unitPrice: products[0].price, lineTotal: products[0].price * 2 }], clarifications: [], unmatched: [], deliveryNote: '', total: products[0].price * 2 };
      }
      else if (path === '/api/orders' && options.method === 'POST') {
        const input = JSON.parse(options.body);
        const product = products[0];
        body = {
          id: 'VS-101', customer: input.customer, phone: input.phone, transcript: input.transcript,
          status: 'new', createdAt: new Date().toISOString(), source: input.source,
          items: [{ productId: 'atta', name: product.name, sellBy: 'kg', qty: 2, unitPrice: product.price, lineTotal: product.price * 2 }],
          clarifications: [], unmatched: [], deliveryNote: '', engine: 'built-in', total: product.price * 2,
          reply: 'Atta 2 kg = ₹90', upi: 'upi://pay',
        };
        orders.unshift(body);
      } else if (path === '/api/orders') body = orders;
      else if (path.endsWith('/price') && options.method === 'PATCH') {
        products[0].price = Number(JSON.parse(options.body).price);
        body = { product: products[0] };
      } else if (path === '/api/orders/VS-101' && options.method === 'PATCH') {
        orders[0].status = JSON.parse(options.body).status;
        body = orders[0];
      } else body = orders[0];
      return { ok: true, json: async () => body };
    };
  });
});

for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 900 }]) {
  test(`bill and price flow at ${viewport.width}px`, async ({ page }) => {
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.setViewportSize(viewport);
    await page.goto(pageUrl);
    await expect(page.locator('#shopName')).toHaveText('Test Kirana');
    await page.getByRole('tab', { name: 'Prices' }).click();
    await page.locator('#price-atta').fill('52');
    await page.locator('[data-price-id="atta"] button').click();
    await expect(page.locator('.price-feedback')).toContainText('₹52');
    await page.getByRole('tab', { name: 'New bill' }).click();
    await page.locator('#transcript').fill('do kilo aata');
    await page.locator('#customer').fill('Rani');
    await page.locator('#makeBill').click();
    await expect(page.locator('#draftPreview')).toBeVisible();
    await page.locator('#confirmBill').click();
    await expect(page.locator('#orderTitle')).toContainText('Rani');
    await expect(page.locator('#total')).toHaveText('₹104');
    await expect(page.locator('#inputCard')).toBeHidden();
    await page.locator('#packedBtn').click();
    await expect(page.locator('#orderMeta')).toContainText('Packed');
    await page.getByRole('tab', { name: /Orders/ }).click();
    await expect(page.locator('#viewBoard')).toContainText('Rani');
    await page.locator('[data-open="VS-101"]').click();
    await page.locator('#newOrderBtn').click();
    await expect(page.locator('#inputCard')).toBeVisible();
    await expect(page.locator('#transcript')).toBeEmpty();
    expect(errors).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test('keyboard arrows move between tab panels', async ({ page }) => {
  await page.goto(pageUrl);
  await page.locator('#tabHome').focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#tabNew')).toBeFocused();
  await expect(page.locator('#viewNew')).toBeVisible();
  await page.keyboard.press('End');
  await expect(page.locator('#tabShop')).toBeFocused();
  await expect(page.locator('#viewShop')).toBeVisible();
  await page.keyboard.press('Home');
  await expect(page.locator('#tabHome')).toBeFocused();
});

test('home voice field hands an editable transcript to bill review', async ({ page }) => {
  await page.goto(pageUrl);
  await expect(page.locator('#viewHome')).toBeVisible();
  await page.locator('#homeQuickInput').fill('do kilo aata');
  await page.locator('#homeReview').click();
  await expect(page.locator('#viewNew')).toBeVisible();
  await expect(page.locator('#transcript')).toHaveValue('do kilo aata');
  await expect(page.locator('#transcript')).toBeFocused();
});
