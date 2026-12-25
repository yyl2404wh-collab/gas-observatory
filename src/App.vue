<script setup lang="ts">
import { computed, ref, watch, onUnmounted } from 'vue';
import {
  DataAnalysis,
  Location,
  Warning,
  Setting,
  TrendCharts,
  Operation,
  Refresh,
  Download,
  Search,
  Menu,
  Checked,
} from '@element-plus/icons-vue';
import {
  ElLoading,
  ElAlert,
  ElButton,
  ElDrawer,
  ElEmpty,
  ElIcon,
  ElInput,
  ElOption,
  ElPagination,
  ElRadioButton,
  ElRadioGroup,
  ElSelect,
  ElTable,
  ElTableColumn,
  ElTag,
  ElMessage,
  ElMessageBox,
} from 'element-plus';
import {
  account,
  can,
  allowed,
  control,
  labels,
  router,
  paths,
} from './access';
const vLoading = ElLoading.directive;
import 'element-plus/es/components/base/style/css';
import 'element-plus/es/components/alert/style/css';
import 'element-plus/es/components/button/style/css';
import 'element-plus/es/components/drawer/style/css';
import 'element-plus/es/components/empty/style/css';
import 'element-plus/es/components/icon/style/css';
import 'element-plus/es/components/input/style/css';
import 'element-plus/es/components/option/style/css';
import 'element-plus/es/components/pagination/style/css';
import 'element-plus/es/components/radio-button/style/css';
import 'element-plus/es/components/radio-group/style/css';
import 'element-plus/es/components/select/style/css';
import 'element-plus/es/components/table/style/css';
import 'element-plus/es/components/table-column/style/css';
import 'element-plus/es/components/tag/style/css';
import 'element-plus/es/components/loading/style/css';
import 'element-plus/es/components/message/style/css';
import 'element-plus/es/components/message-box/style/css';
import { defineAsyncComponent } from 'vue';
const Stream = defineAsyncComponent(() => import('./Stream.vue'));
const Users = defineAsyncComponent(() => import('./Users.vue'));
const Plot = defineAsyncComponent(() => import('./Plot.vue'));
import {
  catalog,
  events,
  signal,
  stamp,
  key,
  proposed,
  indexOf,
  normalize,
  query,
  live,
  benchmark,
  type Row,
  type Point,
} from './data';
const tabs = [
  '监控总览',
  '监测点位',
  '时序分析',
  '异常记录',
  '修复工作台',
  '模型评估',
  '操作日志',
  '实时监控',
  '大规模分析',
  '权限管理',
];
const icons = [
  DataAnalysis,
  Location,
  TrendCharts,
  Warning,
  Checked,
  Operation,
  Setting,
  TrendCharts,
  DataAnalysis,
  Setting,
];
const tab = ref(0),
  mobile = ref(false),
  reader = computed(() => !can('repair'));
const audit = ref<
  { actor: string; at: string; action: string; ids: string[] }[]
>([]);
const confirmed = ref(new Set<string>());
async function sync() {
  confirmed.value = new Set<string>(await control('changes'));
  if (can('audit') && tab.value === 6) audit.value = await control('logs');
}
async function logout() {
  await control('logout', {});
  account.value = undefined;
  await router.replace('/');
}
const points = ref<Point[]>(live ? [] : catalog),
  id = ref(live ? '' : catalog[0].point),
  period = ref('1d');
const point = computed(() => points.value.find((x) => x.point === id.value));
const search = ref(''),
  page = ref(1),
  status = ref('全部'),
  filter = ref(''),
  selected = ref<Row[]>([]),
  detail = ref<Row>();
const all = computed(() =>
  events.map((r) =>
    confirmed.value.has(key(r))
      ? { ...r, is_change: true, final_value: proposed(r) }
      : r,
  ),
);
const remote = ref<Row[]>([]),
  serverList = ref<Row[]>([]),
  total = ref(0),
  busy = ref(false),
  error = ref(''),
  truncated = ref(false);
const series = computed(() => {
  if (live) return remote.value;
  const i = indexOf(id.value),
    map = new Map(
      all.value
        .filter((r) => r.point === id.value)
        .map((r) => [r.sourceTime, r]),
    );
  const length = period.value === '1d' ? 1440 : period.value === '1h' ? 60 : 30;
  return Array.from({ length }, (_, k) => {
    const n = 1440 - length + k,
      time = stamp(n),
      val = signal(i, n);
    return (
      map.get(time) ?? {
        point: id.value,
        value: val,
        final_value: val,
        sourceTime: time,
        is_change: false,
        anomaly_type: '',
      }
    );
  });
});
const summary = ref({ points: 0, amount: 0, bad: 0, changed: 0, date: '' });
const stats = computed(() =>
  live
    ? summary.value
    : {
        points: catalog.length,
        amount: catalog.length * 1440,
        bad: all.value.length,
        changed: all.value.filter((r) => r.is_change).length,
        date: '2026-11-01',
      },
);
// 接口统计的是所有变更，不能把它直接视为已修复异常数。
const denominator = computed(() =>
  live ? stats.value.amount : stats.value.bad,
);
const cards = computed(
  () =>
    [
      ['监测点位', stats.value.points, Location],
      ['采集记录', stats.value.amount, TrendCharts],
      ['异常记录', stats.value.bad, Warning],
      ['已变更记录', stats.value.changed, Checked],
    ] as const,
);
const pageSize = 10;
const catalogRows = computed(() =>
  points.value.filter((p) =>
    (p.description + p.point)
      .toLowerCase()
      .includes(search.value.trim().toLowerCase()),
  ),
);
const filtered = computed(() =>
  all.value.filter(
    (r) =>
      (!filter.value || r.point === filter.value) &&
      (status.value === '全部' || (status.value === '已变更') === r.is_change),
  ),
);
const rows = computed(() =>
  live
    ? serverList.value
    : tab.value === 0
      ? all.value.slice(0, 5)
      : filtered.value.slice(
          (page.value - 1) * pageSize,
          page.value * pageSize,
        ),
);
function go(i: number) {
  if (!allowed(i)) return;
  if (router.currentRoute.value.path !== paths[i]) router.push(paths[i]);
  mobile.value = false;
  tab.value = i;
  page.value = 1;
  selected.value = [];
  filter.value = '';
  search.value = '';
  status.value = i === 4 && !live ? '待确认' : '全部';
}
function inspect(p: string) {
  id.value = p;
  go(2);
  period.value = '1d';
  detail.value = undefined;
}
let controller: AbortController | undefined;
async function refresh() {
  if (!live) {
    try {
      await sync();
    } catch {
      ElMessage.error('同步失败，请重试');
    }
    return;
  }
  controller?.abort();
  const request = new AbortController();
  controller = request;
  busy.value = true;
  error.value = '';
  const get = (path: string, params: Record<string, string> = {}) =>
    query(path, params, request.signal);
  try {
    if (!points.value.length || tab.value === 0) {
      const [list, o] = await Promise.all([get('points'), get('overview')]);
      if (request.signal.aborted) return;
      if (!Array.isArray(list) || !o.results) throw Error('接口格式错误');
      points.value = list;
      if (!list.some((p) => p.point === id.value))
        id.value = list[0]?.point || '';
      summary.value = {
        points: Number(o.source.point_count),
        amount: Number(o.source.total),
        bad: Number(o.results.anomalies),
        changed: Number(o.results.changed),
        date: o.period.date,
      };
    }
    if (!id.value) remote.value = [];
    if ([0, 2].includes(tab.value) && id.value) {
      const result = await get('series', {
        point: id.value,
        window: period.value,
        limit: '10000',
      });
      if (request.signal.aborted) return;
      remote.value = result.rows.map(normalize);
      truncated.value = result.truncated;
    }
    if ([0, 3, 4].includes(tab.value)) {
      const result = await get('records', {
        kind: 'results',
        point: filter.value,
        status: tab.value === 4 ? 'changed' : 'anomaly',
        page: String(page.value),
        size: tab.value === 0 ? '5' : '10',
      });
      if (request.signal.aborted) return;
      serverList.value = result.rows.map(normalize);
      total.value = result.total;
    }
  } catch {
    if (!request.signal.aborted)
      error.value = '读取失败，请检查可视化服务与接口配置。';
  } finally {
    if (!request.signal.aborted) busy.value = false;
  }
}
watch(
  () => router.currentRoute.value.path,
  (path) => {
    const i = paths.indexOf(path);
    if (tab.value !== i) go(i);
  },
  { immediate: true },
);
watch([filter, status, search], () => (page.value = 1));
watch(
  [id, period, tab, page, filter],
  () => {
    selected.value = [];
    if (live || tab.value <= 6) refresh();
  },
  { immediate: true },
);
onUnmounted(() => controller?.abort());
async function accept(list: Row[]) {
  if (live || reader.value || !list.length) return;
  try {
    await ElMessageBox.confirm(
      '将按相邻两分钟的读数均值修复 ' +
        list.length +
        ' 条演示异常。操作记录将保存到独立演示数据库。',
      '确认批量修复',
      { confirmButtonText: '确认执行', cancelButtonText: '取消' },
    );
  } catch {
    return;
  }
  if (reader.value) return;
  try {
    const count = await control('repair', { ids: list.map(key) });
    await sync();
    detail.value = undefined;
    selected.value = [];
    page.value = 1;
    ElMessage.success('已完成 ' + count + ' 条修复');
  } catch {
    ElMessage.error('无法保存，请检查服务连接和账号权限');
  }
}
async function download() {
  try {
    if (!live) await control('export', {});
    const { Workbook } = await import('exceljs');
    const book = new Workbook(),
      sheet = book.addWorksheet('点位目录');
    sheet.addRow(['点位编号', '名称', '单位']);
    catalogRows.value.forEach((p) =>
      sheet.addRow([p.point, p.description, p.unit]),
    );
    sheet.columns.forEach((c) => (c.width = 30));
    const url = URL.createObjectURL(new Blob([await book.xlsx.writeBuffer()]));
    const a = document.createElement('a');
    a.href = url;
    a.download = '点位目录.xlsx';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  } catch {
    ElMessage.error('导出失败，请重试');
  }
}
</script>
<template>
  <aside :class="{ open: mobile }">
    <div class="brand">
      <el-icon><TrendCharts /></el-icon>气脉 <small>GAS PULSE</small>
    </div>
    <label>数据治理</label>
    <button
      v-for="(name, i) in tabs"
      v-show="allowed(i)"
      :class="{ active: tab === i }"
      @click="go(i)"
    >
      <el-icon><component :is="icons[i]" /></el-icon
      >{{ live && i === 4 ? '变更记录' : name }}
    </button>
    <footer>
      <i /> {{ live ? '接口模式 · 只读' : '模拟环境 · 独立服务' }}
    </footer>
  </aside>
  <div class="mask" v-if="mobile" @click="mobile = false"></div>
  <main>
    <header>
      <button class="menu" @click="mobile = true" aria-label="菜单">
        <el-icon><Menu /></el-icon></button
      ><strong>工业时序数据治理平台</strong>
      <div class="space" />
      <el-tag type="info">{{ live ? '只读接口' : '模拟数据' }}</el-tag><template
        v-if="account"
        >{{ account.name }} · {{ labels[account.role]
        }}<el-button v-if="!account.guest" @click="logout"
          >退出</el-button
        ></template
      >
    </header>
    <section v-loading="busy">
      <div class="bar">
        <div>
          <h1>{{ live && tab === 4 ? '变更记录' : tabs[tab] }}</h1>
          <span v-if="tab < 6" class="note"
            >{{ stats.date }} ·
            {{
              live
                ? '按处理日统计，趋势与明细按源时间展示'
                : '模拟采集日 · 每分钟一次'
            }}</span
          >
        </div>
        <el-button v-if="tab < 7" :icon="Refresh" @click="refresh"
          >刷新</el-button
        >
      </div>
      <el-alert v-if="error" type="error" :closable="false" :title="error" />
      <template v-else
        ><Stream
          v-if="tab === 7 || tab === 8"
          :key="tab"
          :large="tab === 8"
        /><Users v-if="tab === 9" />
        <div v-if="tab === 0" class="cards">
          <article v-for="([label, n, icon], i) in cards">
            <el-icon :class="'t' + i"><component :is="icon" /></el-icon>
            <div>
              <span>{{ label }}</span><b>{{ n.toLocaleString() }}</b>
            </div>
          </article>
        </div>
        <div v-if="[0, 2, 5].includes(tab)" :class="{ grid: tab === 0 }">
          <article>
            <div class="bar">
              <h2>{{ tab === 5 ? '修复策略对比' : '采集与治理趋势' }}</h2>
              <el-select
                filterable
                v-model="id"
                placeholder="选择点位"
                style="width: 265px"
                ><el-option
                  v-for="p in points"
                  :key="p.point"
                  :label="p.point + ' ' + p.description"
                  :value="p.point"
              /></el-select>
            </div>
            <template v-if="tab !== 5">
              <el-radio-group size="small" v-model="period"
                ><el-radio-button value="30m">30 分钟</el-radio-button
                ><el-radio-button value="1h">1 小时</el-radio-button
                ><el-radio-button value="1d"
                  >24 小时</el-radio-button
                ></el-radio-group
              >
              <Plot
                v-if="series.length"
                :rows="series"
                :unit="point?.unit"
                @select="detail = $event"
              /><el-empty v-else description="暂无时序数据" />
              <span class="note"
                >{{ truncated ? '仅显示最新 ' : '' }}{{ series.length }} 条 ·
                {{ series[0]?.sourceTime }} — {{ series.at(-1)?.sourceTime }} ·
                拖动缩放，点击橙点或紫色三角查看详情</span
              >
            </template>
            <template v-else
              ><p>
                模拟序列抽取 120
                个单点缺失样本，比较估算值与原信号的误差。数值越低越好。
              </p>
              <el-table :data="benchmark(indexOf(id))"
                ><el-table-column prop="name" label="策略" /><el-table-column
                  prop="mae"
                  label="MAE" /><el-table-column
                  prop="wmape"
                  label="WMAPE" /><el-table-column
                  prop="mode"
                  label="数据要求"
                  min-width="170" /></el-table
            ></template>
          </article>
          <article v-if="tab === 0">
            <h2>治理结果</h2>
            <div class="ring">
              <Plot
                :parts="[
                  stats.changed,
                  Math.max(0, denominator - stats.changed),
                ]"
              />
              <div>
                <b>{{
                  denominator
                    ? ((stats.changed * 100) / denominator).toFixed(1) + '%'
                    : '—'
                }}</b>{{ live ? '采集记录变更率' : '异常变更率' }}
              </div>
            </div>
            <div class="line">
              <i />已变更<strong>{{ stats.changed }}</strong>
            </div>
            <div class="line">
              <i style="background: #ffad54" />未变更<strong>{{
                Math.max(0, denominator - stats.changed)
              }}</strong>
            </div>
          </article>
        </div>
        <article v-if="tab === 1">
          <div class="bar">
            <el-input
              v-model="search"
              clearable
              placeholder="搜索编号或点位名称"
              :prefix-icon="Search"
              style="width: 275px"
            /><el-button
              v-if="live || can('export')"
              :icon="Download"
              @click="download"
              >导出筛选结果</el-button
            >
          </div>
          <el-table
            :data="catalogRows.slice((page - 1) * pageSize, page * pageSize)"
            empty-text="未找到匹配点位"
            ><el-table-column
              prop="point"
              label="编号"
              min-width="140"
            /><el-table-column
              prop="description"
              label="点位名称"
              min-width="190"
            /><el-table-column prop="unit" label="单位" /><el-table-column
              label="操作"
              width="110"
              ><template #default="{ row }"
                ><el-button link type="primary" @click="inspect(row.point)"
                  >查看趋势</el-button
                ></template
              ></el-table-column
            ></el-table
          >
          <el-pagination
            v-model:current-page="page"
            :total="catalogRows.length"
            :pager-count="5"
            layout="total,prev,pager,next"
          />
        </article>
        <article v-if="[0, 3, 4].includes(tab)">
          <div class="bar" v-if="tab === 0">
            <h2>最新异常</h2>
            <el-button link type="primary" @click="go(3)">查看全部</el-button>
          </div>
          <div v-else class="bar">
            <el-select
              clearable
              filterable
              placeholder="全部点位"
              v-model="filter"
              style="width: 200px"
              ><el-option
                v-for="p in points"
                :key="p.point"
                :label="p.point"
                :value="p.point"
            /></el-select>
            <el-radio-group v-if="!live" v-model="status"
              ><el-radio-button
                v-for="v in ['全部', '待确认', '已变更']"
                :value="v"
                >{{ v }}</el-radio-button
              ></el-radio-group
            >
            <el-button
              v-if="tab === 4 && !live"
              type="primary"
              :disabled="reader || !selected.length"
              @click="accept(selected)"
              >批量修复 ({{ selected.length }})</el-button
            >
          </div>
          <el-table
            :data="rows"
            empty-text="暂无记录"
            @selection-change="selected = $event"
          >
            <el-table-column
              type="selection"
              v-if="tab === 4 && !live && !reader"
              :selectable="(r: Row) => !r.is_change"
            />
            <el-table-column
              prop="sourceTime"
              label="采集时间"
              min-width="165"
            /><el-table-column prop="point" label="点位编号" min-width="120" />
            <el-table-column label="类型" min-width="95"
              ><template #default="{ row }"
                ><el-tag type="warning">{{
                  row.anomaly_type || '变更'
                }}</el-tag></template
              ></el-table-column
            >
            <el-table-column label="原始值" min-width="95"
              ><template #default="{ row }">{{
                row.value ?? '缺失'
              }}</template></el-table-column
            >
            <el-table-column label="治理后" min-width="95"
              ><template #default="{ row }">{{
                row.final_value ?? '—'
              }}</template></el-table-column
            >
            <el-table-column label="状态" min-width="100"
              ><template #default="{ row }"
                ><span :class="row.is_change ? 'ok' : 'warn'">{{
                  row.is_change ? '已变更' : live ? '未变更' : '待确认'
                }}</span></template
              ></el-table-column
            >
            <el-table-column label="操作" fixed="right" width="80"
              ><template #default="{ row }"
                ><el-button link type="primary" @click="detail = row as Row"
                  >详情</el-button
                ></template
              ></el-table-column
            >
          </el-table>
          <el-pagination
            v-if="tab"
            v-model:current-page="page"
            :pager-count="5"
            :total="live ? total : filtered.length"
            layout="total,prev,pager,next"
          />
        </article>
        <article v-if="tab === 6">
          <el-empty v-if="!audit.length" description="暂无操作记录" />
          <div class="log" v-for="l in audit">
            <strong
              >{{ l.actor }} · {{ new Date(l.at).toLocaleString() }} ·
              {{ l.action }} · {{ l.ids.length }} 条</strong
            >
            <p>{{ l.ids.join('，') }}</p>
          </div>
        </article>
      </template>
    </section>
  </main>
  <el-drawer
    :model-value="!!detail"
    title="异常详情"
    size="min(420px,95vw)"
    @close="detail = undefined"
    ><template v-if="detail"
      ><h2>{{ detail.point }}</h2>
      <p>{{ detail.sourceTime }} · {{ detail.anomaly_type }}</p>
      <p>采集值　{{ detail.value ?? '缺失' }}</p>
      <p>治理后　{{ detail.final_value ?? '—' }}</p>
      <p v-if="!live && !detail.is_change">
        邻点插值建议　{{ proposed(detail) }}
      </p>
      <el-button @click="inspect(detail.point)">查看趋势</el-button>
      <el-button
        type="primary"
        v-if="!live && !reader && !detail.is_change"
        @click="accept([detail])"
        >确认修复</el-button
      ></template
    ></el-drawer
  >
</template>
