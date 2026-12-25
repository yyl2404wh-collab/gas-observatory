<script setup lang="ts">
import { ref } from 'vue';
import { ElSelect, ElOption, ElMessage, ElMessageBox } from 'element-plus';
import { account, labels, control, type User } from './access';
const users = ref<User[]>([]);
async function load() {
  users.value = await control('users');
}
load().catch((e) => ElMessage.error(e.message));
async function change(name: string, role: string) {
  try {
    await ElMessageBox.confirm('更改后该账号需重新登录。', '调整角色', {
      confirmButtonText: '确认调整',
    });
  } catch {
    return;
  }
  try {
    await control('role', { name, role });
    await load();
    ElMessage.success('角色已更新');
  } catch (e) {
    ElMessage.error((e as Error).message);
  }
}
</script>
<template>
  <article>
    <h2>账号与角色</h2>
    <p>查看员可查阅数据，操作员可修复、导出并查看日志，管理员还可分配角色。</p>
    <div class="line" v-for="u in users" :key="u.name">
      <strong>{{ u.name }}</strong><el-select
        style="width: 150px"
        :disabled="account?.name === u.name"
        :model-value="u.role"
        @change="change(u.name, $event)"
      >
        <el-option v-for="(v, k) in labels" :label="v" :value="k"
      /></el-select>
    </div>
  </article>
</template>
