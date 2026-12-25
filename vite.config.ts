import { attach } from './service.mjs';
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
// 只在显式指定联调模式时代理四个查询接口。
export default defineConfig(({ mode }) => ({
  define:
    mode === 'pages'
      ? { 'import.meta.env.VITE_SOURCE': JSON.stringify('pages') }
      : {},
  plugins: [
    vue(),
    {
      name: 'demo-service',
      configurePreviewServer(server) {
        if (process.env.VITE_SOURCE !== 'api') attach(server);
      },
      configureServer(server) {
        if (process.env.VITE_SOURCE !== 'api') attach(server);
      },
    },
  ],
  base: './',
  // 提前发现异步页面的依赖，避免第一次登录时重新优化导致页面重载。
  optimizeDeps: { entries: ['index.html', 'src/*.vue'] },
  server: {
    host: '127.0.0.1',
    port: 5190,
    strictPort: true,
    proxy:
      process.env.VITE_SOURCE === 'api'
        ? {
            '^/api/(points|overview|series|records)(\\?|$)': {
              target: process.env.GAS_API || 'http://127.0.0.1:18080',
              configure(proxy) {
                proxy.on('proxyReq', (req, original) => {
                  if (original.method !== 'GET') req.destroy();
                });
              },
            },
          }
        : undefined,
  },
}));
