# GitHub 发布与只读部署 / Release and deployment

## GitHub Pages

Run npm run pages to build the static visitor demo. Publish only dist on gh-pages. 此模式不连接后端，模拟曲线在浏览器内生成。下方 Docker 方案使用默认构建，切换模式后先执行 npm run build。

## 发布前 / Before publishing

1. 仅发布本独立目录。确认 git status --short -uall、git remote -v 和 git branch --show-current。核对 GitHub 目标仓库所有者、可见性和分支。不要上传工厂数据、截图原件、凭据或环境文件。
2. Use a clean checkout with Node 24 and Chrome. Run the commands below. Only synthetic data belongs in this repository. The CI workflow checks changes but never publishes them.
3. 建议仓库名 gas-observatory。提交前核对暂存文件，推送后检查 Actions 和 README 中的相对链接。可把 demo.mp4 附到 Release。实际域名通过验收后再填写仓库 Website。

## 本机复现 / Local verification

```sh
npm ci
npm run check
docker compose up --build -d --wait
npm run smoke
```

Use the default demo build without VITE_SOURCE or GAS_API. Docker copies the prebuilt dist directory and node_modules/ws. Build them before building the image. The read-only service listens on [loopback](http://127.0.0.1:5188). Stop this project with `docker compose down`. If Docker Desktop uses an unavailable custom builder, use the local Linux builder from the repository root:

```sh
docker build --builder desktop-linux -t gas-pulse-showcase-demo .
docker compose up -d --no-build --wait
```

## 独立域名 / Dedicated hostname

在有 Node 24、Docker Compose 和宿主机 Caddy 的 Linux 服务器上准备独立域名和 DNS。以下仅为示例，请替换域名。先在本地或 CI 完成测试。确保 Caddy 可以绑定 80 和 443。如已有反代，合并单个站点配置，保留其他站点。

```sh
export DEMO_HOST=demo.example.org
export PUBLIC_ORIGIN=https://$DEMO_HOST
npm ci
npm run build
docker compose up --build -d --wait
caddy validate --config ./Caddyfile
caddy run --config ./Caddyfile
```

For a managed Caddy service, pass DEMO_HOST to its environment. Match PUBLIC_ORIGIN exactly to the browser origin, including https and no trailing slash. Keep 5188 on loopback. Only expose the HTTPS proxy and its HTTP redirect. Do not expose Vite or the local account service. A static host alone cannot run the WebSocket endpoint.

上线验收时检查 /health 返回 {"ok":true}、首页免登录、实时监控建立 WSS、10 万点采样成功、POST /control/repair 返回 405。若失败，恢复上一个已验证版本的镜像和配置。服务只保留内存中的模拟窗口，重启后重新采样。最多 100 条同时连接是保护上限，未作为并发能力承诺。不要用于真实工业控制。
