<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue';
import { init, use, type ECharts } from 'echarts/core';
import { LineChart } from 'echarts/charts';
import {
  GridComponent,
  TooltipComponent,
  DataZoomComponent,
} from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import { ElTag, ElButton } from 'element-plus';
import { account, pages } from './access';
use([
  LineChart,
  GridComponent,
  TooltipComponent,
  DataZoomComponent,
  CanvasRenderer,
]);
const props = defineProps<{ large: boolean }>();
type Tick = { seq: number; time: number; value: number };
const status = ref('连接中'),
  ticks = ref<Tick[]>([]),
  node = ref<HTMLDivElement>(),
  elapsed = ref(0),
  shown = ref(0),
  running = ref(false),
  scroll = ref(0),
  paused = ref(false);
let ws: WebSocket | undefined,
  retry: number,
  watchdog: number,
  attempt = 0,
  frame: number,
  chart: ECharts,
  worker: Worker | undefined;
const resize = new ResizeObserver(() => chart.resize());
const values = new Float64Array(props.large ? 100000 : 0);
for (let i = 0; i < values.length; i++)
  values[i] =
    5 +
    0.24 * Math.sin(i / 620) +
    0.08 * Math.cos(i / 124) +
    0.045 * Math.sin(i / 11) +
    (i % 7501 === 300 ? 1.25 : 0);
function paint(data: number[][], large: boolean) {
  chart.setOption(
    {
      animation: false,
      grid: { left: 48, right: 25, top: 36, bottom: 62 },
      tooltip: { trigger: 'axis' },
      xAxis: { type: large ? 'value' : 'time', scale: true },
      yAxis: {
        type: 'value',
        scale: true,
        name: 'MPa',
        splitLine: { lineStyle: { type: 'dashed' } },
      },
      dataZoom: [{ type: 'inside' }, { type: 'slider', height: 18, bottom: 8 }],
      series: [
        {
          type: 'line',
          showSymbol: false,
          lineStyle: { width: 1.5, color: '#008b80' },
          data,
        },
      ],
    },
    large,
  );
}
function render(sample: boolean) {
  const start = performance.now();
  running.value = true;
  status.value = '';
  function finish(indices: number[]) {
    paint(
      indices.map((i) => [i, values[i]]),
      true,
    );
    shown.value = indices.length;
    frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        elapsed.value = +(performance.now() - start).toFixed(1);
        running.value = false;
      });
    });
  }
  if (!sample) return finish(Array.from(values.keys()));
  worker ??= new Worker(new URL('./sample.worker.ts', import.meta.url), {
    type: 'module',
  });
  worker.onmessage = (e) => finish(e.data);
  worker.onerror = () => {
    worker?.terminate();
    worker = undefined;
    running.value = false;
    status.value = '采样失败';
  };
  const copy = values.slice();
  worker.postMessage({ values: copy, limit: 1200 }, [copy.buffer]);
}
let localTimer: number;
function stop() {
  clearInterval(localTimer);
  clearTimeout(watchdog);
  clearTimeout(retry);
  const old = ws;
  ws = undefined;
  old?.close();
}
function connect() {
  stop();
  // Pages 只托管静态文件，按时间重建窗口以便暂停后恢复。
  if (pages) {
    status.value = '浏览器模拟';
    function update() {
      const now = Math.floor(Date.now() / 1000);
      ticks.value = Array.from({ length: 120 }, (_, i) => {
        const seq = now - 119 + i;
        return {
          seq,
          time: seq * 1000,
          value: +(
            5 +
            Math.sin(seq / 9) * 0.34 +
            Math.cos(seq / 3) * 0.08 +
            (seq % 37 === 0 ? 1 : 0)
          ).toFixed(3),
        };
      });
      paint(
        ticks.value.map((t) => [t.time, t.value]),
        false,
      );
    }
    update();
    localTimer = window.setInterval(update, 1000);
    return;
  }
  status.value = attempt ? '重新连接中' : '连接中';
  const socket = new WebSocket(
    (location.protocol === 'https:' ? 'wss://' : 'ws://') +
      location.host +
      '/telemetry',
  );
  ws = socket;
  function arm() {
    clearTimeout(watchdog);
    watchdog = window.setTimeout(() => socket.close(), 6500);
  }
  arm();
  socket.onmessage = (e) => {
    if (ws !== socket) return;
    arm();
    attempt = 0;
    status.value = '已连接';
    const msg = JSON.parse(e.data);
    if (msg.type === 'snapshot') ticks.value = msg.rows;
    else if (msg.row.seq > (ticks.value.at(-1)?.seq ?? 0))
      ticks.value = [...ticks.value.slice(-119), msg.row];
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() =>
      paint(
        ticks.value.map((t) => [t.time, t.value]),
        false,
      ),
    );
  };
  socket.onclose = (e) => {
    if (ws !== socket) return;
    stop();
    if (e.code === 4001) {
      account.value = undefined;
      return;
    }
    status.value = '等待重连';
    retry = window.setTimeout(connect, Math.min(8000, 500 * 2 ** attempt++));
  };
}
function toggle() {
  paused.value = !paused.value;
  if (paused.value) {
    stop();
    status.value = '已暂停';
  } else connect();
}
onMounted(() => {
  chart = init(node.value!);
  resize.observe(node.value!);
  if (props.large) render(true);
  else connect();
});
onUnmounted(() => {
  stop();
  worker?.terminate();
  cancelAnimationFrame(frame);
  resize.disconnect();
  chart.dispose();
});
</script>
<template>
  <article>
    <div class="bar" v-if="large">
      <h2>压力序列 · 100,000 条模拟采样</h2>
      <div>
        <el-button :disabled="running" @click="render(false)"
          >全量绘制</el-button
        ><el-button type="primary" :disabled="running" @click="render(true)"
          >Worker 降采样</el-button
        >
      </div>
    </div>
    <div v-else class="bar">
      <h2>GM-0001 · 模拟出口压力</h2>
      <el-tag>{{ status }}</el-tag><el-button @click="toggle">{{
        paused ? '恢复推送' : '暂停推送'
      }}</el-button>
    </div>
    <p v-if="large" class="metric">
      {{
        running
          ? '正在计算…'
          : status === '采样失败'
            ? status
            : '绘制 ' + shown + ' 点 · ' + elapsed + ' ms'
      }}
    </p>
    <p v-else class="metric">
      {{ ticks.at(-1)?.value ?? '—' }} MPa · 最新序号
      {{ ticks.at(-1)?.seq ?? '—' }} · 每秒更新，保留最近 120 秒
    </p>
    <div class="plot" ref="node"></div>
    <template v-if="large"
      ><h2>原始明细</h2>
      <div
        class="viewport"
        @scroll="
          scroll = Math.floor(($event.target as HTMLElement).scrollTop / 34)
        "
      >
        <div :style="{ height: values.length * 34 + 'px' }">
          <div :style="{ transform: 'translateY(' + scroll * 34 + 'px)' }">
            <div
              class="sample"
              v-for="(v, k) in values.slice(scroll, scroll + 14)"
              :key="scroll + k"
            >
              <span>序号 {{ scroll + k }}</span
              ><b>{{ v.toFixed(4) }} MPa</b
              ><span :class="v > 6 ? 'warn' : 'ok'">{{
                v > 6 ? '超限' : '正常'
              }}</span>
            </div>
          </div>
        </div>
      </div></template
    >
    <div
      v-else
      class="line"
      v-for="t in ticks.filter((t) => t.value > 5.5).reverse()"
      :key="t.seq"
    >
      <span class="warn">压力超限</span
      >{{ new Date(t.time).toLocaleTimeString() }} · {{ t.value }} MPa
    </div>
  </article>
</template>
<style scoped>
.viewport {
  height: 238px;
  overflow: auto;
  overflow-anchor: none;
  margin-top: 12px;
}
.sample {
  display: grid;
  grid-template-columns: 1fr 1fr auto;
  height: 34px;
  align-items: center;
  border-bottom: 1px solid #edf1f6;
  font-size: 13px;
  padding: 0 6px;
}
.metric {
  color: #087c79;
  font-weight: bold;
}
.plot {
  height: 310px;
}
</style>
