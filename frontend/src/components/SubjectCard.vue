<script setup>
import { ref, watch } from 'vue'
import { Picture, StarFilled } from '@element-plus/icons-vue'
import { displayDate, displayName, scoreText, statusMeta } from '../utils/format'

const props = defineProps({
  subject: { type: Object, required: true },
})
const emit = defineEmits(['open'])
const imageError = ref(false)
watch(() => props.subject.bgmSubjectId, () => { imageError.value = false })
</script>

<template>
  <article
    class="subject-card"
    role="button"
    tabindex="0"
    :aria-label="`查看 ${displayName(subject)} 详情`"
    @click="emit('open', subject.bgmSubjectId)"
    @keydown.enter="emit('open', subject.bgmSubjectId)"
    @keydown.space.prevent="emit('open', subject.bgmSubjectId)"
  >
    <div class="cover-wrap">
      <div v-if="imageError || !subject.coverUrl" class="cover-placeholder">
        <el-icon :size="30"><Picture /></el-icon>
        <span>PrivateBGM</span>
      </div>
      <img
        v-else
        :src="subject.coverUrl"
        :alt="displayName(subject)"
        class="cover-image"
        loading="lazy"
        referrerpolicy="no-referrer"
        @error="imageError = true"
      />
      <span v-if="subject.status" class="status-corner" :class="`is-${subject.status.toLowerCase()}`">
        {{ statusMeta[subject.status]?.label }}
      </span>
      <span class="score-pill" :class="{ 'is-empty': scoreText(subject.ratingScore) === '暂无评分' }">
        <el-icon v-if="scoreText(subject.ratingScore) !== '暂无评分'"><StarFilled /></el-icon>
        {{ scoreText(subject.ratingScore) }}
      </span>
    </div>
    <div class="subject-info">
      <h3 :title="displayName(subject)">{{ displayName(subject) }}</h3>
      <p>{{ displayDate(subject.airDate) }}</p>
    </div>
  </article>
</template>

<style scoped>
.subject-card {
  min-width: 0;
  cursor: pointer;
  outline: none;
  -webkit-tap-highlight-color: transparent;
}
.cover-wrap {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  aspect-ratio: 3 / 4.15;
  border: 1px solid rgba(218, 226, 220, 0.8);
  border-radius: 15px;
  background: #e8eeea;
  box-shadow: 0 5px 16px rgba(54, 74, 64, 0.07);
  transition: transform 0.28s cubic-bezier(0.2, 0.8, 0.2, 1), box-shadow 0.28s ease, border-color 0.28s ease;
}
.cover-wrap::after {
  position: absolute;
  inset: 0;
  background: linear-gradient(145deg, rgba(255, 255, 255, 0.13), transparent 48%, rgba(42, 62, 53, 0.08));
  content: '';
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.28s ease;
}
.subject-card:hover .cover-wrap,
.subject-card:focus-visible .cover-wrap {
  border-color: rgba(164, 188, 177, 0.9);
  transform: translateY(-6px);
  box-shadow: 0 16px 30px rgba(54, 74, 64, 0.15);
}
.subject-card:hover .cover-wrap::after,
.subject-card:focus-visible .cover-wrap::after { opacity: 1; }
.subject-card:active .cover-wrap { transform: translateY(-2px) scale(0.985); transition-duration: 0.1s; }
.subject-card:focus-visible .cover-wrap { outline: 3px solid rgba(113, 154, 145, 0.35); outline-offset: 3px; }
.cover-image {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 0.45s cubic-bezier(0.2, 0.8, 0.2, 1);
}
.subject-card:hover .cover-image,
.subject-card:focus-visible .cover-image { transform: scale(1.05); }
.cover-placeholder {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  color: #8da49c;
  background: linear-gradient(145deg, #edf2ee, #dfe9e3);
}
.cover-placeholder span { font-size: 11px; letter-spacing: 0.08em; }
.status-corner {
  position: absolute;
  z-index: 1;
  top: 9px;
  left: 9px;
  padding: 4px 8px;
  border-radius: 7px;
  color: #fff;
  font-size: 11px;
  font-weight: 600;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.12);
  backdrop-filter: blur(8px);
}
.status-corner.is-collect { background: rgba(82, 123, 113, 0.92); }
.status-corner.is-on_hold { background: rgba(130, 133, 126, 0.9); }
.score-pill {
  position: absolute;
  z-index: 1;
  right: 8px;
  bottom: 8px;
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 4px 7px;
  border-radius: 8px;
  color: #ffe2a4;
  background: rgba(39, 50, 45, 0.72);
  backdrop-filter: blur(8px);
  font-size: 11px;
  font-weight: 600;
  transition: transform 0.25s ease, background-color 0.25s ease;
}
.subject-card:hover .score-pill { transform: translateY(-2px); background: rgba(39, 50, 45, 0.86); }
.score-pill.is-empty { color: #e0e5e2; font-weight: 400; }
.subject-info { padding: 11px 3px 0; }
.subject-info h3 {
  overflow: hidden;
  color: #3b4c47;
  font-size: 14px;
  font-weight: 600;
  line-height: 1.5;
  text-overflow: ellipsis;
  white-space: nowrap;
  transition: color 0.22s ease;
}
.subject-card:hover .subject-info h3 { color: #628b81; }
.subject-info p { margin-top: 4px; color: #98a19e; font-size: 11px; }
@media (max-width: 680px) {
  .cover-wrap { border-radius: 12px; }
  .subject-info h3 { font-size: 12px; }
  .subject-info p { font-size: 10px; }
  .status-corner { top: 6px; left: 6px; padding: 3px 6px; font-size: 10px; }
  .score-pill { right: 5px; bottom: 5px; padding: 3px 5px; font-size: 10px; }
}
@media (prefers-reduced-motion: reduce) {
  .cover-wrap, .cover-wrap::after, .cover-image, .score-pill, .subject-info h3 { transition: none; }
  .subject-card:hover .cover-wrap, .subject-card:focus-visible .cover-wrap, .subject-card:active .cover-wrap,
  .subject-card:hover .cover-image, .subject-card:focus-visible .cover-image, .subject-card:hover .score-pill { transform: none; }
}
</style>
