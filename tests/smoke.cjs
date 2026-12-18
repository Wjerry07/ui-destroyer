// Chromium exposes action popups as "other" targets, not ordinary tabs.
process.env.PW_CHROMIUM_ATTACH_TO_OTHER = '1';
const path = require('node:path');
const { once } = require('node:events');
const { chromium, expect } = require('@playwright/test');
const server = require('../serve.cjs').listen(0, '127.0.0.1');

async function smoke() {
  await once(server, 'listening');
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium', headless: true,
    args: ['--enable-unsafe-extension-debugging'],
    ignoreDefaultArgs: ['--disable-extensions']
  });
  try {
    context.setDefaultTimeout(5000);
    const page = context.pages()[0];
    await page.goto('http://127.0.0.1:' + server.address().port + '/demo/');
    const session = await context.browser().newBrowserCDPSession();
    const { id } = await session.send('Extensions.loadUnpacked', {
      path: path.resolve(__dirname, '../extension')
    });
    const { targetInfos } = await session.send('Target.getTargets', { filter: [{type: 'tab'}] });
    const targetInfo = targetInfos[0];
    const [popup] = await Promise.all([
      context.waitForEvent('page'),
      session.send('Extensions.triggerAction', { id, targetId: targetInfo.targetId })
    ]);
    await expect(popup).toHaveURL('chrome-extension://' + id + '/popup.html');
    const name = page.locator('.username').first();
    const oldName = await name.textContent();
    const oldSize = await name.evaluate(el => parseFloat(getComputedStyle(el).fontSize));
    await popup.locator('#all').click();
    await popup.locator('#run').click();
    await expect(popup.locator('.issue').first()).toBeVisible();
    await expect(name).toHaveText('A'.repeat(100));
    await expect(name).toHaveCSS('font-size', oldSize * 3 + 'px');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('body')).toContainText('999,999,999');
    await expect(page.locator('body')).toContainText('Donaudampfschiff');
    await expect(page.locator('.identity img')).toHaveJSProperty('naturalWidth', 0);
    await popup.locator('.issue').first().click();
    await expect(popup.locator('#note')).toContainText('已定位');
    await popup.locator('#scan').click();
    await popup.locator('#restore').click();
    await expect(name).toHaveText(oldName);
    await expect(name).toHaveCSS('font-size', oldSize + 'px');
    await expect(page.locator('html')).not.toHaveAttribute('dir', 'rtl');
    await expect(page.locator('.identity img')).not.toHaveJSProperty('naturalWidth', 0);
    await popup.close();
    console.log('PASS · MV3 action, all modes, locate, rescan and restore');

    await page.locator('#ud-launch').click();
    await page.locator('#expandSize').selectOption('50');
    await page.locator('#run').click();
    await expect(page.locator('.issue').first()).toBeVisible();
    await expect(name).toHaveText('A'.repeat(100));
    await page.locator('#restore').click();
    await expect(name).toHaveText(oldName);
    console.log('PASS · built-in playground panel');
  } finally {
    await context.close();
  }
}

smoke().catch(err => {
  console.error(err);
  process.exitCode = 1;
}).finally(() => server.close());
