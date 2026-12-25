import { login } from './fixture.mjs';
import { preview } from 'vite';
import { chromium } from 'playwright-core';
import { execFileSync } from 'node:child_process';
process.env.VITE_SOURCE = 'demo';
const browser = await chromium.launch({ channel: 'chrome' });
const server = await preview({
  preview: { host: '127.0.0.1', port: 5197, strictPort: true },
});
try {
  const url = 'http://127.0.0.1:5197';
  const auth = await browser.newPage();
  await auth.goto(url);
  await login(auth);
  const size = { width: 1440, height: 940 };
  const p = await browser.newPage({
    storageState: await auth.context().storageState(),
    viewport: size,
    recordVideo: { dir: '.local', size },
  });
  const click = (t) => p.getByText(t, { exact: true }).first().click();
  const wait = (n) => p.waitForTimeout(n);
  await p.goto(url);
  await p.locator('.plot canvas').first().waitFor();
  await wait(900);
  await p.screenshot({ path: 'overview.jpg' });
  async function title(n, t) {
    await p.evaluate(
      ([n, t]) => {
        let el = document.getElementById('caption');
        if (!el) {
          el = document.createElement('div');
          el.id = 'caption';
          el.style.cssText =
            'position:fixed;bottom:23px;left:50%;transform:translateX(-50%);z-index:9999;background:#102942f5;color:white;padding:15px 28px;border-radius:10px;font:20px Microsoft Yahei;white-space:nowrap;border-left:6px solid #35d3b5';
          document.body.append(el);
        }
        el.textContent = n + '  /  ' + t;
      },
      [n, t],
    );
  }
  await title('01', '气脉 · 工业时序数据治理平台　｜　765 个模拟监测点');
  await wait(5200);
  await click('监测点位');
  await title('02', '搜索监测点，查看不同时间窗口的压力趋势');
  await p
    .getByPlaceholder('搜索编号或点位名称')
    .pressSequentially('GM-0001', { delay: 180 });
  await wait(1200);
  await click('查看趋势');
  await wait(2100);
  await click('30 分钟');
  await wait(3200);
  await click('修复工作台');
  await title('03', '选择异常记录，确认邻点插值并核对审计日志');
  await wait(1700);
  await p.locator('tbody .el-checkbox').first().click();
  await wait(1000);
  await p.getByText(/批量修复.*1/).click();
  await wait(2300);
  await click('确认执行');
  await wait(2000);
  await click('操作日志');
  await wait(3200);
  await click('实时监控');
  await title('04', 'WebSocket 每秒推送　｜　暂停后恢复最近 120 秒的样本');
  await p.getByText('已连接').waitFor();
  await wait(5200);
  await click('暂停推送');
  await wait(1800);
  await click('恢复推送');
  await wait(3800);
  await click('大规模分析');
  await title('05', '10 万点压力序列　｜　对比全量绘制和 Worker 降采样');
  await wait(2400);
  await click('全量绘制');
  await wait(3500);
  await click('Worker 降采样');
  await wait(3400);
  await p
    .locator('.viewport')
    .evaluate((v) => v.scrollTo({ top: v.scrollHeight, behavior: 'smooth' }));
  await wait(2400);
  await click('权限管理');
  await title('06', '管理员、操作员和查看员　｜　服务端校验操作权限');
  await wait(4600);
  await click('监控总览');
  await title(
    'GAS PULSE',
    'Vue 3   ·   TypeScript   ·   ECharts   ·   WebSocket',
  );
  await wait(3600);
  const video = p.video();
  await p.close();
  execFileSync(process.env.FFMPEG || 'ffmpeg', [
    '-loglevel',
    'error',
    '-y',
    '-i',
    await video.path(),
    '-an',
    '-c:v',
    'libx264',
    '-crf',
    '19',
    '-pix_fmt',
    'yuv420p',
    '-movflags',
    '+faststart',
    'demo.mp4',
  ]);
} finally {
  await browser.close();
  server.httpServer.close();
}
