import { http } from './access';
export const live = import.meta.env.VITE_SOURCE === 'api';
export type Point = { point: string; description: string; unit: string };
export type Row = {
  point: string;
  sourceTime: string;
  value: number | null;
  final_value: number | null;
  anomaly_type: string;
  is_change: boolean;
};
export const catalog = Array.from({ length: 765 }, (_, i) => ({
  point: 'GM-' + String(i + 1).padStart(4, '0'),
  description:
    ['北区', '东区', '南区', '西区'][Math.floor(i / 4) % 4] +
    ' ' +
    (Math.floor(i / 16) + 1) +
    ' 号站 · ' +
    ['出口压力', '管道温度', '瞬时流量', '入口压力'][i % 4],
  unit: ['MPa', '°C', 'm³/h', 'MPa'][i % 4],
}));
export const indexOf = (p: string) => Number(p.slice(3)) - 1;
export const stamp = (n: number) =>
  new Date(Date.UTC(2026, 10, 1, 0, n))
    .toISOString()
    .slice(0, 16)
    .replace('T', ' ');
export function signal(i: number, n: number) {
  const k = i % 4;
  return +(
    [5, 32, 850, 7][k] *
    (1 +
      0.06 * Math.sin(n / 97 + i) +
      0.025 * Math.cos(n / 37 + i) +
      0.009 * Math.sin(n * 3.5 + i) +
      0.004 * Math.cos(n * 12))
  ).toFixed(3);
}
// 以点位和分钟作为模拟事件的唯一标识，表格与图表使用同一数据源。
export function sample(i: number, n: number, confirmed = false): Row {
  const expected = signal(i, n);
  const kind = ['尖峰', '缺失', '突降'][(i + n) % 3];
  const value =
    kind === '缺失'
      ? null
      : +(expected * (kind === '突降' ? 0.74 : 1.3)).toFixed(3);
  const estimate = +((signal(i, n - 1) + signal(i, n + 1)) / 2).toFixed(3);
  return {
    point: catalog[i].point,
    sourceTime: stamp(n),
    value,
    final_value: confirmed ? estimate : value,
    anomaly_type: kind,
    is_change: confirmed,
  };
}
export const events = catalog
  .flatMap((_, i) =>
    Array.from({ length: i === 0 ? 10 : i % 3 === 0 ? 1 : 0 }, (_, k) =>
      sample(i, 1432 - ((i * 53 + k * 137) % 1420), (i + k) % 4 !== 0),
    ),
  )
  .sort((a, b) => b.sourceTime.localeCompare(a.sourceTime));
export const key = (r: Row) => r.point + '|' + r.sourceTime;
export const proposed = (r: Row) =>
  sample(
    indexOf(r.point),
    Number(r.sourceTime.slice(11, 13)) * 60 +
      Number(r.sourceTime.slice(14, 16)),
    true,
  ).final_value;
export async function query(
  path: string,
  params: Record<string, string>,
  signal: AbortSignal,
) {
  return (await http.get('/api/' + path, { params, signal })).data;
}
export const flag = (v: unknown) =>
  v === 1 || v === '1' || v === true || v === 'True';
export function normalize(r: Record<string, unknown>): Row {
  const number = (v: unknown) => (v == null || v === '' ? null : Number(v));
  const changed = flag(r.is_change ?? r.is_repaired);
  const value = number(r.value ?? r.point_value);
  return {
    point: String(r.point),
    sourceTime: String(r.sourceTime).replace('T', ' '),
    value,
    final_value: changed ? number(r.final_value ?? r.repaired_value) : value,
    anomaly_type: flag(r.is_anomaly) ? String(r.anomaly_type || '异常') : '',
    is_change: changed,
  };
}
export function benchmark(i: number) {
  const ns = Array.from({ length: 120 }, (_, k) => 10 + k * 11);
  return ['前值填充', '邻点插值', '五点均值'].map((name, j) => {
    let sum = 0,
      err = 0;
    for (const n of ns) {
      const actual = signal(i, n);
      const guess = [
        signal(i, n - 1),
        (signal(i, n - 1) + signal(i, n + 1)) / 2,
        [1, 2, 3, 4, 5].reduce((a, b) => a + signal(i, n - b), 0) / 5,
      ][j];
      sum += actual;
      err += Math.abs(actual - guess);
    }
    return {
      name,
      mae: (err / ns.length).toFixed(4),
      wmape: ((err / sum) * 100).toFixed(3) + '%',
      mode: j === 1 ? '离线 · 需后续读数' : '仅依赖历史',
    };
  });
}
