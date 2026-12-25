import axios from 'axios';
import { createPinia, defineStore, storeToRefs } from 'pinia';
import { createRouter, createWebHashHistory } from 'vue-router';
export const pages = import.meta.env.VITE_SOURCE === 'pages';
const live = import.meta.env.VITE_SOURCE === 'api';
export const labels = { admin: '管理员', operator: '操作员', viewer: '查看员' };
export type User = {
  guest?: boolean;
  name: string;
  role: keyof typeof labels;
  permissions: string[];
};
export const pinia = createPinia();
const useSession = defineStore('session', {
  state: () => ({ account: undefined as User | undefined }),
});
export const { account } = storeToRefs(useSession(pinia));
export const can = (permission: string) =>
  account.value?.permissions.includes(permission) ?? false;
export const paths = [
  '/',
  '/points',
  '/series',
  '/alerts',
  '/repair',
  '/models',
  '/logs',
  '/monitor',
  '/volume',
  '/users',
];
export const allowed = (i: number) =>
  live
    ? i >= 0 && i < 5
    : can(
        ({ 4: 'repair', 6: 'audit', 9: 'manage' } as Record<number, string>)[
          i
        ] || 'read',
      );
export const router = createRouter({
  history: createWebHashHistory(),
  routes: paths.map((path) => ({ path, component: { render: () => null } })),
});
// 首次加载先恢复会话，避免刷新时丢失合法的深链接。
router.beforeEach(async (to) => {
  await ready;
  return (
    (paths.includes(to.path) && allowed(paths.indexOf(to.path))) ||
    to.path === '/' ||
    '/'
  );
});
export const http = axios.create({ timeout: 12000 });
http.interceptors.response.use(
  (r) => r,
  (e) => {
    if (e.response?.status === 401 && !live) account.value = undefined;
    return Promise.reject(
      Error(e.response?.data?.error || '请求失败，请检查连接'),
    );
  },
);
export async function control(path: string, data?: object) {
  if (pages) {
    if (!data && path === 'me')
      return {
        name: '访客',
        guest: true,
        role: 'viewer',
        permissions: ['read'],
      };
    if (!data && path === 'changes') return [];
    throw Error('在线演示仅支持浏览');
  }
  const url = '/control/' + path;
  return (data ? await http.post(url, data) : await http.get(url)).data;
}
export const ready = live
  ? Promise.resolve()
  : control('me')
      .then((u) => {
        account.value = u;
      })
      .catch(() => {});
