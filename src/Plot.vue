<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue';
import { init, use, type ECharts } from 'echarts/core';
import { LineChart, PieChart, ScatterChart } from 'echarts/charts';
import {
  TooltipComponent,
  LegendComponent,
  GridComponent,
  DataZoomComponent,
} from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import type { Row } from './data';
use([
  LineChart,
  PieChart,
  ScatterChart,
  TooltipComponent,
  LegendComponent,
  GridComponent,
  DataZoomComponent,
  CanvasRenderer,
]);
const props = defineProps<{ rows?: Row[]; parts?: number[]; unit?: string }>();
const node = ref<HTMLDivElement>();
let chart: ECharts;
const emit = defineEmits<{ select: [Row] }>();
const observer = new ResizeObserver(() => chart?.resize());
function draw() {
  const rows = props.rows || [];
  if (props.parts) {
    chart.setOption(
      {
        color: ['#0d9d8c', '#ffad54'],
        tooltip: { trigger: 'item' },
        series: [
          {
            type: 'pie',
            center: ['50%', '44%'],
            radius: ['56%', '73%'],
            padAngle: 3,
            label: { show: false },
            data: props.parts.map((value, i) => ({
              value,
              name: ['已变更', '未变更'][i],
            })),
          },
        ],
      },
      true,
    );
    return;
  }
  const line = (name: string, data: (number | null)[], color: string) => ({
    type: 'line',
    name,
    data,
    showSymbol: false,
    sampling: 'lttb',
    itemStyle: { color },
    lineStyle: { width: 2 },
    areaStyle: name === '治理后' ? { opacity: 0.07 } : undefined,
  });
  chart.setOption(
    {
      animation: false,
      tooltip: { trigger: 'axis', renderMode: 'richText', confine: true },
      legend: {
        right: 10,
        top: 4,
        icon: 'roundRect',
        itemWidth: 13,
        itemHeight: 4,
        textStyle: { color: '#536780' },
      },
      grid: { left: 10, right: 20, bottom: 56, top: 50, containLabel: true },
      xAxis: {
        type: 'category',
        boundaryGap: false,
        data: rows.map((r) => r.sourceTime),
        axisLabel: {
          color: '#708196',
          formatter: (s: string) => s.slice(11, 16),
        },
        axisLine: { show: false },
        axisTick: { show: false },
      },
      yAxis: [
        {
          type: 'value',
          name: props.unit,
          scale: true,
          splitLine: { lineStyle: { type: 'dashed', color: '#e5ebf3' } },
        },
        { type: 'value', show: false, min: 0, max: 1 },
      ],
      dataZoom: [
        { type: 'inside' },
        {
          type: 'slider',
          height: 20,
          bottom: 8,
          borderColor: '#e7ecf3',
          brushSelect: false,
        },
      ],
      series: [
        // 缺测点在独立隐藏轴上定位，避免把空读数误画为零。
        {
          name: '缺测',
          type: 'scatter',
          symbol: 'triangle',
          symbolSize: 11,
          yAxisIndex: 1,
          z: 6,
          itemStyle: { color: '#a45cce' },
          tooltip: { show: false },
          data: rows.flatMap((r, i) =>
            r.value === null && r.anomaly_type ? [[i, 0.06]] : [],
          ),
        },
        line(
          '采集值',
          rows.map((r) => r.value),
          '#7995db',
        ),
        line(
          '治理后',
          rows.map((r) => r.final_value),
          '#099e91',
        ),
        {
          type: 'scatter',
          name: '异常',
          symbolSize: 9,
          z: 5,
          itemStyle: { color: '#f17847' },
          data: rows.flatMap((r, i) =>
            r.anomaly_type && r.value !== null ? [[i, r.value]] : [],
          ),
        },
      ],
    },
    true,
  );
}
onMounted(() => {
  chart = init(node.value!);
  observer.observe(node.value!);
  chart.on('click', (e) => {
    if (e.seriesType === 'scatter') {
      const r = props.rows?.[(e.value as number[])[0]];
      if (r) emit('select', r);
    }
  });
  draw();
});
watch(() => [props.rows, props.parts, props.unit], draw);
onUnmounted(() => {
  observer.disconnect();
  chart.dispose();
});
</script>
<template><div class="plot" ref="node"></div></template>
