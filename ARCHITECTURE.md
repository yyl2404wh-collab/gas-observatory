# 气脉 · Architecture

```mermaid
flowchart TB
  A["Browser · Vue 3 + TypeScript"] --> B["Shell · Router + Pinia"]
  B --> C["Dashboard · Element Plus"]
  C --> D["ECharts · Canvas"]
  C --> E["100k samples · Float64Array"]
  E --> F["Worker · LTTB 1,200 points"] --> D
  E --> G["Virtual list · ≤14 rows"]
  C --> H["Axios + WebSocket"]
  subgraph Local["Local demo"]
    I["Vite middleware · service.mjs"] --> J["RBAC · SQLite + audit"]
    I --> K["120 sample buffer"]
  end
  subgraph Showcase["Public showcase · read only"]
    L["Caddy · HTTPS / WSS"] --> M["Node container · public.mjs"]
    M --> N["Guest + synthetic stream"]
  end
  H -->|local| I
  H -->|public| L
  H -.->|optional dev GET only| O["Test API · four routes"]
```

**边界**　三个入口独立使用。图表与明细在浏览器内生成，服务端保存本机操作记录，公网进程只读取构建资源并生成模拟压力数据。WebSocket 连接恢复时用最近 120 条快照替换客户端窗口，之后按序号去重。历史分析与实时告警使用独立数据，降采样不参与告警判定。

**Boundaries**　Choose one mode per deployment. The dashboard synthesizes its dataset in the browser. Only the local service persists actions. The public process serves built assets and synthetic readings. Reconnect replaces the window with up to 120 samples, then ignores duplicate sequence numbers. Alerts use original stream values, independently of chart sampling.
