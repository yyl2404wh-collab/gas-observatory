import { login } from './fixture.mjs';
import { preview } from 'vite';
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
process.env.VITE_SOURCE = 'demo';
const browser = await chromium.launch({ channel: 'chrome' });
let server;
try {
  server = await preview({
    preview: { host: '127.0.0.1', port: 5195, strictPort: true },
  });
  const p = await browser.newPage({ viewport: { width: 1440, height: 940 } });
  await p.goto('http://127.0.0.1:5195');
  await login(p);
  await p.locator('aside').getByText('大规模分析').click();
  const measure = async (name, n) => {
    const b = p.getByRole('button', { name });
    await b.click();
    await p.waitForFunction(
      (n) =>
        document
          .querySelector('.metric')
          ?.textContent.startsWith('绘制 ' + n + ' 点'),
      n,
    );
    return Number(
      (await p.locator('.metric').innerText()).split(' · ')[1].split(' ')[0],
    );
  };
  const full = [],
    worker = [];
  for (let i = 0; i < 21; i++) {
    const a = await measure('全量绘制', 100000);
    const b = await measure('Worker 降采样', 1200);
    if (i) {
      full.push(a);
      worker.push(b);
    }
  }
  assert.equal(await p.locator('.sample').count(), 14);
  await p.screenshot({ path: 'volume.jpg' });
  function stats(arr) {
    const sorted = [...arr].sort((a, b) => a - b);
    return { median: (sorted[9] + sorted[10]) / 2, p95: sorted[18], ms: arr };
  }
  const result = {
    chrome: browser.version(),
    platform: process.platform,
    full: stats(full),
    worker: stats(worker),
  };
  console.log(result);
  writeFileSync('benchmark.json', JSON.stringify(result, null, 2) + '\n');
} finally {
  await browser.close();
  server?.httpServer.close();
}
