# Gas Pulse · Industrial time-series dashboard

[Live demo](https://yyl2404wh-collab.github.io/gas-observatory/) · Read-only GitHub Pages build with browser-generated telemetry. Use Docker for WebSocket streaming or local login for RBAC.

[中文](README.md) · [60-second walkthrough](demo.mp4) · [Architecture](ARCHITECTURE.md) · [Deployment](DEPLOY.md)

Explore pressure anomalies across 765 synthetic monitoring points, inspect a trend, confirm an interpolation and review the audit trail. The local edition demonstrates three roles. The public showcase runs an independent read-only server with no account database. All data is simulated.

![Overview](overview.jpg)

## Try it locally

Use Node 24, npm and Chrome. Run these commands in the project directory.

```sh
npm ci
npm run dev
```

Open [the local dashboard](http://127.0.0.1:5190). On first startup, the service generates credentials in `~/.gas-observatory/accounts.txt`. Keep this file private. The viewer can browse, the operator can also export, repair and review logs, and the admin can additionally assign roles. A role change revokes existing sessions. The SQLite database lives beside the credentials.

- Search for GM-0001 under 监测点位 and choose 查看趋势 to compare time windows.
- Open 修复工作台 as an operator. Confirm a repair and check 操作日志. The example uses both neighboring minutes, so it requires a future sample.
- Open 实时监控 for one reading per second, pause and resume. The server sends up to 120 readings on reconnect. Backoff ranges from 0.5 to 8 seconds.
- Open 大规模分析 to compare full rendering with Worker sampling. The virtual list mounts at most 14 rows. LTTB can miss peaks. Alerts operate on the original stream.

![Large dataset](volume.jpg)

## Performance

| Measurement | Baseline | Optimized |
|---|---:|---:|
| Login JS + CSS, gzip | 423,536 B | 71,989 B |
| Median login FCP | 280 ms | 108 ms |
| Chart update P95 | 91.3 ms | 45.1 ms |

The Vue 3 shell uses a native login form, Pinia and Vue Router. Element Plus components and styles load on demand. ECharts, role management and Excel export are separate asynchronous imports. [Before](startup-before.json) and [after](startup-after.json) measurements use local Vite preview on Windows and headless Chrome 151, one warm-up and seven fresh contexts. File sizes sum gzip-compressed JS and CSS requests. Login FCP excludes the authenticated dashboard and the guest showcase.

The separate [chart benchmark](benchmark.json) compares 100,000 synthetic points with 1,200 Worker-selected points over 20 warm runs each. It includes preparation and two animation frame callbacks after the chart update. Results are machine-dependent.

## Engineering

- `npm run check` checks formatting, TypeScript, the build and Playwright flows. Port 5194 must be available.
- `npm run startup` and `npm run benchmark` refresh measurements on ports 5196 and 5195. Tests use temporary accounts.
- `npm run record` regenerates the captioned walkthrough and overview image on port 5197. Install a Chinese font, system FFmpeg and the Playwright binary via `node node_modules/playwright-core/cli.js install ffmpeg`.
- For optional development integration set VITE_SOURCE=api and GAS_API to an authorized test endpoint. The development proxy only supports GET requests to /api/overview, /api/points, /api/series and /api/records. This mode disables the demo account service.
- For a visitor preview follow the [Docker guide](DEPLOY.md). GitHub Actions checks the build and container, with no automatic publication.
