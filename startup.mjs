import './fixture.mjs';
import { preview } from 'vite';
import { chromium } from 'playwright-core';
import { writeFileSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
process.env.VITE_SOURCE = 'demo';
const browser = await chromium.launch({ channel: 'chrome' });
const server = await preview({
  preview: { host: '127.0.0.1', port: 5196, strictPort: true },
});
try {
  const runs = [];
  for (let i = 0; i < 8; i++) {
    const p = await browser.newPage();
    await p.goto('http://127.0.0.1:5196');
    await p.waitForSelector('form button:not(:disabled)');
    await p.waitForTimeout(200);
    const result = await p.evaluate(() => ({
      fcp: performance.getEntriesByName('first-contentful-paint')[0]?.startTime,
      files: performance
        .getEntriesByType('resource')
        .map((e) => new URL(e.name).pathname)
        .filter((s) => /\.(js|css)$/.test(s)),
    }));
    if (!result.fcp) throw Error('missing FCP');
    if (i) runs.push(result);
    await p.close();
  }
  const files = runs[0].files.map((file) => {
    const data = readFileSync('dist' + file);
    return { file, bytes: data.length, gzip: gzipSync(data).length };
  });
  const ms = runs.map((r) => r.fcp);
  const report = {
    chrome: browser.version(),
    files,
    gzip: files.reduce((a, b) => a + b.gzip, 0),
    ms,
    median: [...ms].sort((a, b) => a - b)[3],
  };
  console.log(report);
  writeFileSync(
    'startup-' + (process.argv[2] === 'before' ? 'before' : 'after') + '.json',
    JSON.stringify(report, null, 2) + '\n',
  );
} finally {
  await browser.close();
  server.httpServer.close();
}
