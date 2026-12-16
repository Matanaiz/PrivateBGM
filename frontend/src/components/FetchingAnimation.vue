<script setup>
import SimulatedProgress from './SimulatedProgress.vue'

defineProps({
  label: { type: String, default: '正在获取番剧信息' },
  compact: { type: Boolean, default: false },
})
</script>

<template>
  <div class="fetching" :class="{ 'is-compact': compact }" role="status" aria-live="polite">
    <picture class="loading-visual" aria-hidden="true">
      <source media="(prefers-reduced-motion: reduce)" srcset="/media/loading-static.png" />
      <img src="/media/loading.gif" alt="" width="150" height="150" />
    </picture>
    <p>{{ label }}<span class="ellipsis" aria-hidden="true"><i>.</i><i>.</i><i>.</i></span></p>
    <SimulatedProgress />
  </div>
</template>

<style scoped>
.fetching { min-height: 330px; display: grid; place-content: center; justify-items: center; gap: 12px; color: #8a9d95; }
.fetching.is-compact { min-height: 360px; }
.loading-visual, .loading-visual img { display: block; width: 150px; height: 150px; }
.loading-visual img { object-fit: contain; }
.fetching p { margin: 0; font-size: 13px; letter-spacing: 0.04em; }
.ellipsis i { display: inline-block; font-style: normal; animation: dot-pulse 1.2s ease-in-out infinite; }
.ellipsis i:nth-child(2) { animation-delay: 0.16s; }
.ellipsis i:nth-child(3) { animation-delay: 0.32s; }
@keyframes dot-pulse { 0%, 70%, 100% { opacity: 0.3; } 35% { opacity: 1; } }
@media (prefers-reduced-motion: reduce) {
  .ellipsis i { animation: none; }
}
</style>
