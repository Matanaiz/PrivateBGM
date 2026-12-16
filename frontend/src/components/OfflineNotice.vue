<template>
  <div v-if="offline" class="offline-notice" role="status">
    <el-icon><InfoFilled /></el-icon>
    <span>离线数据：来自本地缓存／快照，资料可能不是最新。</span>
  </div>
</template>

<script setup>
import { InfoFilled } from '@element-plus/icons-vue'

defineProps({
  offline: { type: Boolean, default: false },
})
</script>

<style scoped>
.offline-notice {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 14px 0 18px;
  padding: 11px 14px;
  border: 1px solid #e5e3d6;
  border-radius: 12px;
  color: #827c67;
  background: #f8f6ed;
  font-size: 12px;
  line-height: 1.6;
}
.offline-notice .el-icon { flex-shrink: 0; color: #aaa17e; }
</style>
