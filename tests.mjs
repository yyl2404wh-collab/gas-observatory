import { login } from './fixture.mjs';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { mkdirSync } from 'node:fs';
mkdirSync('.local', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
let server;
try {
  for (const api of [false, true]) {
    process.env.VITE_SOURCE = api ? 'api' : 'demo';
    server = await createServer({
      server: { port: 5194, open: false },
      logLevel: 'error',
    });
    await server.listen();
    const p = await browser.newPage({ viewport: { width: 1440, height: 940 } });
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    p.setDefaultTimeout(12000);
    const click = (text) => p.getByText(text, { exact: true }).first().click();
    if (api) {
      const row = {
        point: 'TEST',
        sourceTime: '2026-10-01 10:23:00',
        point_value: 5.6,
        is_change: 1,
        repaired_value: 4.2,
        is_anomaly: 1,
        anomaly_type: '尖峰',
      };
      await p.route('**/api/**', (r) => {
        const path = new URL(r.request().url()).pathname;
        assert.equal(r.request().method(), 'GET');
        return r.fulfill({
          json: {
            '/api/points': [
              { point: 'TEST', unit: 'MPa', description: '测试' },
            ],
            '/api/overview': {
              source: { point_count: 1, total: 1 },
              results: { changed: 1, anomalies: 1 },
              period: { date: '2026-10-01' },
            },
            '/api/series': { rows: [{ ...row, is_anomaly: 'True' }] },
            '/api/records': { rows: [row], total: 1 },
          }[path],
        });
      });
    }
    await p.addInitScript(() => {
      window.WebSocket = class extends WebSocket {
        constructor(...args) {
          super(...args);
          if (this.url.endsWith('/telemetry')) window.stream = this;
        }
      };
    });
    await p.goto('http://127.0.0.1:5194');
    if (!api) await login(p);
    await p.locator('.plot canvas').first().waitFor();
    if (api) {
      await p.getByText('5.6', { exact: true }).waitFor();
      await click('变更记录');
      await p.getByText('4.2', { exact: true }).waitFor();
      assert.equal(await p.getByText('确认修复').count(), 0);
    } else {
      await p.waitForTimeout(900);
      await p.screenshot({ path: '.local/home.jpg' });
      const changed = () => p.locator('.cards b').last().innerText();
      const before = Number(await changed());
      await click('监测点位');
      await p.getByPlaceholder('搜索编号或点位名称').fill('GM-0001');
      const download = p.waitForEvent('download');
      await click('导出筛选结果');
      const sheet = new ExcelJS.Workbook();
      await sheet.xlsx.readFile(await (await download).path());
      assert.equal(sheet.worksheets[0].rowCount, 2);
      await click('查看趋势');
      await click('30 分钟');
      await p.getByText(/^30 条/).waitFor();
      await click('修复工作台');
      await p.locator('tbody .el-checkbox').first().click();
      await p.getByText(/批量修复.*1/).click();
      await click('确认执行');
      await p.getByText('已完成 1 条修复').waitFor();
      await p.reload();
      await p.getByRole('heading', { name: '修复工作台' }).waitFor();
      await click('监控总览');
      await p.locator('.cards b').last().waitFor();
      assert.equal(Number(await changed()), before + 1);
      await click('操作日志');
      await p.getByText(/邻点插值/).waitFor();
      await click('模型评估');
      await p.getByText('五点均值').waitFor();
      await click('修复工作台');
      await click('实时监控');
      await p.getByText('已连接').waitFor();
      await p.waitForFunction(() =>
        /最新序号 \d+/.test(document.querySelector('.metric').textContent),
      );
      await p.evaluate(() => {
        window.old = window.stream;
        window.stream.close();
      });
      await p.waitForFunction(
        () => window.old !== window.stream && window.stream.readyState === 1,
      );
      await click('暂停推送');
      await click('恢复推送');
      await p.getByText('已连接').waitFor();
      await click('大规模分析');
      await p.getByText(/绘制 1200 点/).waitFor();
      assert.equal(await p.locator('.sample').count(), 14);
      await p
        .locator('.viewport')
        .evaluate((v) => (v.scrollTop = v.scrollHeight));
      await p.getByText('序号 99999').waitFor();
      await click('权限管理');
      await p.getByText('账号与角色').waitFor();
      const request = (path, body) =>
        p.evaluate(
          async ([path, body]) =>
            (
              await fetch(
                '/control/' + path,
                body
                  ? {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify(body),
                    }
                  : {},
              )
            ).status,
          [path, body],
        );
      assert.equal(
        await request('role', { name: 'admin', role: 'viewer' }),
        400,
      );
      const second = await browser.newPage();
      await second.goto('http://127.0.0.1:5194');
      await login(second, 'operator');
      assert.equal(
        await second.evaluate(
          async () => (await fetch('/control/logs')).status,
        ),
        200,
      );
      assert.equal(
        await request('role', { name: 'operator', role: 'viewer' }),
        200,
      );
      assert.equal(
        await second.evaluate(async () => (await fetch('/control/me')).status),
        401,
      );
      await second.close();
      await click('退出');
      await login(p, 'operator');
      assert.equal(await request('logs'), 403);
      await click('退出');
      await login(p, 'viewer');
      for (const path of ['users', 'logs'])
        assert.equal(await request(path), 403);
      for (const path of ['repair', 'role', 'export'])
        assert.equal(await request(path, {}), 403);
      assert.equal(
        await p.getByRole('button', { name: '修复工作台' }).count(),
        0,
      );
      await p.evaluate(() => (location.hash = '/users'));
      await p.waitForTimeout(250);
      assert.equal(await p.locator('h1').innerText(), '监控总览');
      await p.setViewportSize({ width: 375, height: 830 });
      await p.waitForTimeout(600);
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
    }
    assert.deepEqual(errors, []);
    console.log(
      api
        ? '只读接口契约通过'
        : '模拟数据、Excel、修复、审计、策略评估、权限变更与撤权、重连、虚拟滚动和小屏通过',
    );
    await p.close();
    await server.close();
    server = null;
  }
} finally {
  await server?.close();
  await browser.close();
}
