<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'

const progress = ref(0)
const displayProgress = computed(() => Math.floor(progress.value))
let startedAt = 0
let timer

function updateProgress() {
  const elapsed = performance.now() - startedAt
  // 只模拟时间进度；实际加载结束前始终停在 99%。
  progress.value = Math.min(99, 100 * (1 - Math.exp(-elapsed / 3500)))
}

onMounted(() => {
  startedAt = performance.now()
  updateProgress()
  timer = window.setInterval(updateProgress, 100)
})
onBeforeUnmount(() => window.clearInterval(timer))
</script>

<template>
  <div
    class="simulated-progress"
    role="progressbar"
    aria-label="加载进度"
    aria-valuemin="0"
    aria-valuemax="100"
    :aria-valuenow="displayProgress"
  >
    <div class="progress-track" aria-hidden="true">
      <div class="progress-fill" :style="{ width: `${progress}%` }"></div>
    </div>
    <span class="progress-number">{{ displayProgress }}%</span>
  </div>
</template>

<style scoped>
.simulated-progress { display: flex; align-items: center; gap: 12px; width: min(280px, 70vw); }
.progress-track { height: 7px; flex: 1; overflow: hidden; border-radius: 999px; background: #e9efeb; }
.progress-fill { height: 100%; border-radius: inherit; background: linear-gradient(90deg, #a9c3b8, #6f9b8d); transition: width 100ms linear; }
.progress-number { min-width: 34px; color: #789187; font-size: 11px; font-variant-numeric: tabular-nums; text-align: right; }
@media (prefers-reduced-motion: reduce) {
  .progress-fill { transition: none; }
}
</style>
