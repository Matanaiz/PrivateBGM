<script setup>
import { computed } from 'vue'
import { ratingToStars, starText } from '../utils/format'

const props = defineProps({
  rating: { type: Number, default: null },
  fivePlus: { type: Boolean, default: false },
  disabled: { type: Boolean, default: false },
})
const emit = defineEmits(['update:rating', 'update:fivePlus'])

const colors = computed(() => props.fivePlus
  ? ['#e98591', '#e98591', '#e98591']
  : ['#edb766', '#edb766', '#edb766'])

function updateRating(value) {
  // ElRate 初始化时会额外发出 update:modelValue=0，只响应 change，避免未评分被改成 0 星。
  const rating = Number(value) + 5
  emit('update:rating', rating)
  if (rating !== 10) emit('update:fivePlus', false)
}

function clearRating() {
  emit('update:rating', null)
  emit('update:fivePlus', false)
}
</script>

<template>
  <div class="rating-input" :class="{ 'is-five-plus': fivePlus }">
    <el-rate
      :model-value="ratingToStars(rating)"
      :max="5"
      allow-half
      clearable
      :disabled="disabled"
      :colors="colors"
      void-color="#dfe5e1"
      aria-label="我的评分，零星到五星，支持半星"
      @change="updateRating"
    />
    <span class="rating-number">{{ starText(rating) }}</span>
    <button
      type="button"
      class="five-plus-button"
      :class="{ 'is-active': fivePlus }"
      :disabled="disabled || rating !== 10"
      :title="rating === 10 ? '5+ 高分标记' : '五星评分后可开启 5+'"
      :aria-pressed="fivePlus"
      @click="emit('update:fivePlus', !fivePlus)"
    >5+</button>
    <button v-if="rating !== null" type="button" class="clear-rating" :disabled="disabled" @click="clearRating">清空</button>
  </div>
</template>

<style scoped>
.rating-input { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; }
.rating-input :deep(.el-rate) { height: 24px; }
.rating-input :deep(.el-rate__icon) { font-size: 21px; margin-right: 3px; }
.rating-number { min-width: 42px; color: #929c97; font-size: 12px; }
.is-five-plus .rating-number { color: #d8707d; font-weight: 600; }
.five-plus-button {
  padding: 2px 8px;
  border: 1px solid #e2e7e3;
  border-radius: 7px;
  color: #a0aaa5;
  background: #fff;
  cursor: pointer;
  font-size: 11px;
  font-weight: 700;
  transition: all 0.2s ease;
}
.five-plus-button:not(:disabled):hover { border-color: #e9a4ad; color: #dc7c88; }
.five-plus-button.is-active { border-color: #eda4ad; color: #fff; background: #e98591; box-shadow: 0 3px 8px rgba(233, 133, 145, 0.2); }
.five-plus-button:disabled { cursor: not-allowed; opacity: 0.45; }
.clear-rating { padding: 2px 0; border: 0; color: #9ba7a1; background: transparent; cursor: pointer; font-size: 11px; }
.clear-rating:hover { color: #607f74; }
.clear-rating:disabled { cursor: not-allowed; opacity: 0.45; }
</style>
