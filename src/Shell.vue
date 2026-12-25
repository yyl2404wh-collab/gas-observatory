<script setup lang="ts">
import { ref, defineAsyncComponent, onUnmounted } from 'vue';
import { account, control, router, ready } from './access';
const live = import.meta.env.VITE_SOURCE === 'api';
const App = defineAsyncComponent(() => import('./App.vue'));
const name = ref('admin'),
  password = ref(''),
  error = ref(''),
  busy = ref(!live);
async function signIn() {
  busy.value = true;
  try {
    account.value = await control('login', {
      name: name.value,
      password: password.value,
    });
    password.value = '';
    error.value = '';
    await router.replace('/');
  } catch (e) {
    error.value = (e as Error).message;
  } finally {
    busy.value = false;
  }
}
ready.finally(() => (busy.value = false));
const timer = setInterval(() => {
  if (account.value)
    control('me')
      .then((u) => {
        if (account.value && account.value.name !== u.name) location.reload();
      })
      .catch(() => {});
}, 15000);
onUnmounted(() => clearInterval(timer));
</script>
<template>
  <App v-if="live || account" :key="account?.name" />
  <div class="signin" v-else>
    <form @submit.prevent="signIn">
      <h1>气脉 · 数据治理</h1>
      <p>本机演示环境</p>
      <input
        aria-label="账号"
        v-model="name"
        autocomplete="username"
        placeholder="账号"
      />
      <input
        aria-label="密码"
        type="password"
        v-model="password"
        autocomplete="current-password"
        placeholder="请输入密码"
      />
      <button type="submit" :disabled="busy">
        {{ busy ? '正在连接…' : '登录' }}
      </button>
      <span role="alert">{{ error }}</span>
      <small
        >首次运行请在用户主目录的 .gas-observatory 文件夹中查看
        accounts.txt</small
      >
    </form>
  </div>
</template>
<style scoped>
.signin {
  display: grid;
  place-items: center;
  min-height: 100vh;
  background: linear-gradient(135deg, #112640, #106c70);
}
form {
  background: white;
  display: grid;
  gap: 18px;
  width: min(90vw, 390px);
  padding: 38px;
  border-radius: 18px;
}
small,
p {
  color: #617086;
  margin: 0;
  line-height: 1.6;
}
span {
  color: #ba4521;
}
input,
button {
  width: 100%;
  padding: 12px;
  border: 1px solid #cedce6;
  border-radius: 7px;
  font: inherit;
}
button {
  color: white;
  background: #087c79;
}
button:disabled {
  opacity: 0.6;
}
</style>
