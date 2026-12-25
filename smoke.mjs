import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const p = await browser.newPage();
  p.setDefaultTimeout(15000);
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto('http://127.0.0.1:5188');
  await p.locator('.plot canvas').first().waitFor();
  assert.equal(await p.getByRole('button', { name: '权限管理' }).count(), 0);
  for (const path of ['users', 'logs'])
    assert.equal(
      (await p.request.get(new URL('/control/' + path, p.url()).href)).status(),
      404,
    );
  assert.equal(
    (await p.request.post(new URL('/control/repair', p.url()).href)).status(),
    405,
  );
  await p.locator('aside').getByText('实时监控').click();
  await p.getByText('已连接').waitFor();
  await p.locator('aside').getByText('大规模分析').click();
  await p.getByText(/绘制 1200 点/).waitFor();
  assert.deepEqual(errors, []);
  console.log('Guest access, read-only API, WebSocket and Worker passed');
} finally {
  await browser.close();
}
