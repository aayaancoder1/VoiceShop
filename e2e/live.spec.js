const { test, expect } = require('@playwright/test');

const baseUrl = process.env.LIVE_BASE_URL;
test.skip(!baseUrl, 'Set LIVE_BASE_URL to test a running application');
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('voiceshop:onboarding:v1', JSON.stringify({ completed: true })));
});

test('no-key Docker app completes a kirana order', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(baseUrl);
  await expect(page.locator('#shopName')).not.toHaveText('Loading…');
  await page.getByRole('tab', { name: 'New bill' }).click();
  await page.locator('#transcript').fill('do kilo aata aur doodh');
  await page.locator('#customer').fill('Kiran');
  await page.locator('#makeBill').click();
  await expect(page.locator('#draftPreview')).toBeVisible();
  await page.locator('#confirmBill').click();
  await expect(page.locator('#orderTitle')).toContainText('Kiran');
  await expect(page.locator('#questions')).toContainText('Which Milk?');
  await page.locator('#questions [data-product="taaza-500"]').click();
  await expect(page.locator('#questions')).toBeEmpty();
  await expect(page.locator('#items')).toContainText('Amul Taaza');
  await expect(page.locator('#total')).not.toHaveText('₹0');
  await expect(page.locator('#replyText')).not.toContainText('upi://pay');
  await page.locator('#packedBtn').click();
  await expect(page.locator('#orderMeta')).toContainText('Packed');
  await page.getByRole('tab', { name: /Orders/ }).click();
  await expect(page.locator('#viewBoard')).toContainText('Kiran');
  expect(errors).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('desktop catalogue price can be saved', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(baseUrl);
  await page.getByRole('tab', { name: 'Prices' }).click();
  const input = page.locator('#price-atta');
  const original = await input.inputValue();
  try {
    await input.fill('53');
    await page.locator('[data-price-id="atta"] button').click();
    await expect(page.locator('[data-price-id="atta"] .price-feedback')).toContainText('Saved at ₹53');
    await page.reload();
    await page.getByRole('tab', { name: 'Prices' }).click();
    await expect(page.locator('#price-atta')).toHaveValue('53');
  } finally {
    await page.locator('#price-atta').fill(original);
    await page.locator('[data-price-id="atta"] button').click();
  }
});

test('ambiguous milk is chosen in preview and saved at the quoted total', async ({ page }) => {
  await page.goto(baseUrl);
  await page.getByRole('tab', { name: 'New bill' }).click();
  await page.locator('#transcript').fill('ek doodh');
  await page.locator('#makeBill').click();
  await expect(page.locator('#draftQuestions')).toContainText('Which Milk?');
  await page.locator('[data-choice-product="taaza-500"]').click();
  const quoted = await page.locator('#draftTotal').textContent();
  await page.locator('#confirmBill').click();
  await expect(page.locator('#questions')).toBeEmpty();
  await expect(page.locator('#items')).toContainText('Amul Taaza');
  await expect(page.locator('#total')).toHaveText(quoted);
});

test('spoken-style correction updates a live bill', async ({ page }) => {
  await page.goto(baseUrl);
  await page.getByRole('tab', { name: 'New bill' }).click();
  await page.locator('#transcript').fill('ek maggi');
  await page.locator('#makeBill').click();
  await page.locator('#confirmBill').click();
  await expect(page.locator('#total')).toHaveText('₹14');
  await page.locator('#fixText').fill('ek maggi aur');
  await page.locator('#fixForm button').click();
  await expect(page.locator('#total')).toHaveText('₹28');
  await expect(page.locator('#replyText')).toContainText('₹28');
});

test('upload without a transcription key gives a usable fallback', async ({ page }) => {
  await page.goto(baseUrl);
  await page.getByRole('tab', { name: 'New bill' }).click();
  await page.locator('#audioFile').setInputFiles({
    name: 'note.ogg', mimeType: 'audio/ogg', buffer: Buffer.from('test-audio'),
  });
  await expect(page.locator('#toast')).toContainText('Play the note aloud and use the mic');
  await expect(page.locator('#transcript')).toBeEmpty();
  await expect(page.locator('#makeBill')).toBeEnabled();
});

test('shop preferences save and reload', async ({ page }) => {
  await page.goto(baseUrl);
  await page.getByRole('tab', { name: 'Shop' }).click();
  const owner = page.locator('#settingsOwner');
  const feedback = page.locator('#settingsVoice');
  const oldOwner = await owner.inputValue();
  const oldFeedback = await feedback.isChecked();
  try {
    await owner.fill('Test Owner');
    await feedback.uncheck();
    await page.locator('#saveSettings').click();
    await expect(page.locator('#settingsStatus')).toHaveText('Shop settings saved.');
    await page.reload();
    await page.getByRole('tab', { name: 'Shop' }).click();
    await expect(owner).toHaveValue('Test Owner');
    await expect(feedback).not.toBeChecked();
  } finally {
    await owner.fill(oldOwner);
    if (oldFeedback) await feedback.check();
    else await feedback.uncheck();
    await page.locator('#saveSettings').click();
  }
});

test('all workspaces render without console errors or horizontal overflow', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(baseUrl);
    for (const name of ['Home', 'New bill', 'Orders', 'Prices', 'Udhaar', 'Shop']) {
      await page.getByRole('tab', { name: new RegExp(name) }).click();
      const panel = await page.getByRole('tab', { name: new RegExp(name) }).getAttribute('aria-controls');
      await expect(page.locator(`#${panel}`)).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
  }
  expect(errors).toEqual([]);
});

test('Udhaar entry requires confirmation and can be settled', async ({ page }) => {
  const customer = `Demo Credit ${Date.now()}`;
  await page.goto(baseUrl);
  await page.getByRole('tab', { name: 'Udhaar' }).click();
  await page.locator('#creditCustomer').fill(customer);
  await page.locator('#creditAmount').fill('47');
  await page.locator('#creditNote').fill('Sample groceries');
  await page.locator('#creditForm button').click();
  await expect(page.locator('#creditDialog')).toBeVisible();
  await page.locator('#creditDialog button[value="cancel"]').click();
  await expect(page.locator('#creditList')).not.toContainText(customer);
  await page.locator('#creditForm button').click();
  await page.locator('#creditDialogConfirm').click();
  const row = page.locator('.credit-entry').filter({ hasText: customer }).first();
  await expect(row).toContainText('₹47');
  await row.getByRole('button', { name: 'Mark settled' }).click();
  await expect(page.locator('#creditDialog')).toBeVisible();
  await page.locator('#creditDialogConfirm').click();
  await expect(row).toContainText('Settled');
  await page.reload();
  await page.getByRole('tab', { name: 'Udhaar' }).click();
  await expect(page.locator('.credit-entry').filter({ hasText: customer }).first()).toContainText('Settled');
});
