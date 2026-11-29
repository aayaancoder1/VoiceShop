const { test, expect } = require('@playwright/test');

const baseUrl = process.env.LIVE_BASE_URL;
test.skip(!baseUrl, 'Set LIVE_BASE_URL to test a running application');

test('first launch guides a judge to a real bill and survives refresh', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(baseUrl);
  await expect(page.locator('#onboardContent h2')).toHaveText('Orders, understood.');
  await page.locator('#onboardNext').click();
  await expect(page.locator('#onboardContent h2')).toContainText('counter');
  await page.locator('[data-language="hi-IN"]').click();
  await page.locator('#onboardNext').click();
  await expect(page.locator('#onboardShopName')).toBeVisible();
  await page.locator('#onboardNext').click();
  await expect(page.locator('#onboardReply')).toBeVisible();
  await page.locator('#onboardNext').click();
  await expect(page.locator('#onboardMicPermission')).toBeVisible();
  await page.locator('#onboardNext').click();
  await page.locator('#onboardUseExample').click();
  await expect(page.locator('#onboardTranscript')).toHaveValue(/do kilo aata/);
  await page.locator('#onboardNext').click();
  await expect(page.locator('#onboardContent')).toContainText('Check before making the bill');
  await expect(page.locator('.onboard-receipt')).toContainText('Atta');
  await expect(page.locator('.onboard-receipt')).toContainText('Estimated total');
  await page.reload();
  await expect(page.locator('.onboard-receipt')).toContainText('Amul Taaza');
  await page.locator('#onboardNext').click();
  await expect(page.locator('#onboardContent')).toContainText('Your first bill is ready');
  await page.reload();
  await expect(page.locator('#onboardContent')).toContainText('Your first bill is ready');
  await page.locator('#onboardNext').click();
  await expect(page.locator('#onboarding')).toBeHidden();
  await expect(page.locator('#orderCard')).toBeVisible();
  await expect(page.locator('#total')).not.toHaveText('₹0');
  await expect(page.locator('#orderMeta')).toContainText('Demo sample');
  expect(errors).toEqual([]);
});

test('setup can be skipped and stays dismissed', async ({ page }) => {
  await page.goto(baseUrl);
  await page.locator('#onboardSkip').click();
  await expect(page.locator('#onboarding')).toBeHidden();
  await page.reload();
  await expect(page.locator('#onboarding')).toBeHidden();
});
