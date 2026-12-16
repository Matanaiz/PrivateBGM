<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { Calendar, DataLine, Link, Picture } from '@element-plus/icons-vue'
import { getSubject } from '../api/subjects'
import { useFootprintsStore } from '../stores/footprints'
import { displayDate, displayName, scoreText, statusMeta } from '../utils/format'
import OfflineNotice from './OfflineNotice.vue'
import FetchingAnimation from './FetchingAnimation.vue'
import RatingInput from './RatingInput.vue'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  bgmId: { type: Number, default: null },
})
const emit = defineEmits(['update:modelValue', 'changed'])
const footprints = useFootprintsStore()
const detail = ref(null)
const loading = ref(false)
const saving = ref(false)
const imageError = ref(false)
const expandedSummary = ref(false)
const draft = reactive({ status: 'ON_HOLD', rating: null, fivePlus: false, comment: '' })
let requestSequence = 0

const longSummary = computed(() => (detail.value?.summary || '').length > 220)

watch(() => [props.modelValue, props.bgmId], async ([open, id]) => {
  if (!open || !id) return
  const sequence = ++requestSequence
  loading.value = true
  detail.value = null
  imageError.value = false
  expandedSummary.value = false
  Object.assign(draft, { status: 'ON_HOLD', rating: null, fivePlus: false, comment: '' })
  try {
    const result = await getSubject(id)
    if (sequence !== requestSequence) return
    detail.value = result
  } finally {
    if (sequence === requestSequence) loading.value = false
  }
})

async function addToFootprints() {
  if (!detail.value || saving.value) return
  saving.value = true
  try {
    const result = await footprints.add({
      bgmSubjectId: detail.value.bgmSubjectId,
      status: draft.status,
      rating: draft.rating,
      fivePlus: draft.fivePlus,
      comment: draft.comment.trim() || null,
    })
    detail.value = { ...detail.value, footprintId: result.id, status: result.status }
    ElMessage.success('足迹已保存')
    emit('changed', result)
  } catch (error) {
    if (error.status === 409 && error.data) {
      detail.value = { ...detail.value, footprintId: error.data.id, status: error.data.status }
      emit('changed', error.data)
    }
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <el-dialog
    :model-value="modelValue"
    width="780px"
    destroy-on-close
    :show-close="true"
    class="subject-dialog"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <template #header>
      <span class="dialog-kicker">条目详情</span>
    </template>

    <FetchingAnimation v-if="loading" label="正在获取条目信息" compact />

    <div v-else-if="detail" class="detail-layout">
      <div class="detail-aside">
        <div class="detail-cover">
          <div v-if="imageError || !detail.coverUrl" class="detail-placeholder">
            <el-icon :size="38"><Picture /></el-icon>
          </div>
          <img v-else :src="detail.coverUrl" :alt="displayName(detail)" referrerpolicy="no-referrer" @error="imageError = true" />
        </div>
        <div class="detail-score"><span>Bangumi 评分</span><strong>{{ scoreText(detail.ratingScore) }}</strong></div>
      </div>

      <div class="detail-main">
        <h2>{{ displayName(detail) }}</h2>
        <p v-if="detail.nameCn && detail.name" class="original-name">{{ detail.name }}</p>
        <div class="meta-row">
          <span><el-icon><Calendar /></el-icon>{{ displayDate(detail.airDate) }}</span>
          <span><el-icon><DataLine /></el-icon>动画</span>
        </div>

        <div class="summary-block">
          <p class="summary-text" :class="{ 'is-collapsed': longSummary && !expandedSummary }">
            {{ detail.summary || '这部作品暂时没有简介。' }}
          </p>
          <button v-if="longSummary" type="button" class="text-button" @click="expandedSummary = !expandedSummary">
            {{ expandedSummary ? '收起简介' : '展开完整简介' }}
          </button>
        </div>

        <div class="join-panel">
          <template v-if="!detail.footprintId">
            <div class="join-title">加入足迹</div>
            <div class="join-field">
              <span class="join-label">观看状态</span>
              <el-radio-group v-model="draft.status" size="small">
                <el-radio-button value="ON_HOLD">搁置</el-radio-button>
                <el-radio-button value="COLLECT">看完</el-radio-button>
              </el-radio-group>
            </div>
            <div class="join-field">
              <span class="join-label">我的评分</span>
              <RatingInput v-model:rating="draft.rating" v-model:five-plus="draft.fivePlus" />
            </div>
            <el-input
              v-model="draft.comment"
              type="textarea"
              :rows="2"
              maxlength="500"
              show-word-limit
              resize="none"
              placeholder="短评（可选）"
              class="join-comment"
            />
            <div class="join-actions">
              <el-button type="primary" :loading="saving" @click="addToFootprints">保存到足迹</el-button>
            </div>
          </template>
          <div v-else class="already-added">
            <span class="added-dot"></span>
            已在足迹中 · {{ statusMeta[detail.status]?.label || '已记录' }}
            <RouterLink to="/footprints" @click="emit('update:modelValue', false)">前往编辑</RouterLink>
          </div>
        </div>
      </div>
    </div>

    <OfflineNotice v-if="!loading && detail" :offline="detail.offline" />
    <div v-if="!loading && detail" class="source-note">
      <el-icon><Link /></el-icon>
      <span v-if="detail.offline">数据来源：本地缓存／快照（原始资料来自<a :href="`https://bgm.tv/subject/${detail.bgmSubjectId}`" target="_blank" rel="noreferrer">番组计划</a>）</span>
      <span v-else>数据来源：<a :href="`https://bgm.tv/subject/${detail.bgmSubjectId}`" target="_blank" rel="noreferrer">番组计划</a></span>
    </div>
  </el-dialog>
</template>

<style scoped>
.dialog-kicker { color: #88a299; font-size: 10px; font-weight: 700; letter-spacing: 0.18em; }
.detail-layout { display: grid; grid-template-columns: 190px minmax(0, 1fr); gap: 26px; }
.detail-cover { overflow: hidden; aspect-ratio: 3 / 4.15; border-radius: 14px; background: #e6ede8; box-shadow: 0 8px 24px rgba(50, 70, 60, 0.1); }
.detail-cover img { width: 100%; height: 100%; object-fit: cover; }
.detail-placeholder { height: 100%; display: grid; place-items: center; color: #90a59c; }
.detail-score { display: flex; align-items: center; justify-content: space-between; margin-top: 12px; color: #929d98; font-size: 12px; }
.detail-score strong { color: #c28c47; font-size: 16px; }
.detail-main h2 { color: #33463f; font-size: 24px; font-weight: 600; line-height: 1.4; }
.original-name { margin-top: 4px; color: #9aa39f; font-size: 12px; }
.meta-row { display: flex; flex-wrap: wrap; gap: 14px; margin-top: 14px; color: #85918c; font-size: 12px; }
.meta-row span { display: inline-flex; align-items: center; gap: 5px; }
.summary-block { margin-top: 18px; }
.summary-text { color: #68756f; font-size: 13px; line-height: 1.85; white-space: pre-line; }
.summary-text.is-collapsed { display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 4; }
.text-button { margin-top: 6px; padding: 0; border: 0; color: #719a91; background: transparent; cursor: pointer; font-size: 12px; }
.text-button:hover { color: #456f64; text-decoration: underline; }
.join-panel { margin-top: 20px; padding: 14px 16px; border-radius: 13px; background: #f0f4f1; }
.join-title { margin-bottom: 11px; color: #67776f; font-size: 12px; font-weight: 500; }
.join-field { display: flex; align-items: center; gap: 12px; margin-bottom: 10px; }
.join-label { width: 56px; flex-shrink: 0; color: #8c9792; font-size: 12px; }
.join-comment :deep(.el-textarea__inner) { padding: 9px 11px; color: #596861; background: #fff; font-size: 12px; line-height: 1.7; box-shadow: 0 0 0 1px #e1e8e3 inset; }
.join-comment :deep(.el-input__count) { background: transparent; }
.join-actions { display: flex; align-items: center; justify-content: flex-end; gap: 12px; margin-top: 10px; }
.already-added { display: flex; align-items: center; gap: 7px; color: #678177; font-size: 13px; }
.already-added a { margin-left: auto; color: #527b71; font-size: 12px; }
.added-dot { width: 7px; height: 7px; border-radius: 50%; background: #719a91; }
.source-note { display: flex; align-items: center; justify-content: flex-end; gap: 4px; margin-top: 18px; color: #a0aaa5; font-size: 11px; }
.source-note a { color: #819c91; }
@media (max-width: 680px) {
  .detail-layout { grid-template-columns: 104px minmax(0, 1fr); gap: 16px; }
  .detail-main h2 { font-size: 19px; }
  .detail-score { align-items: flex-start; flex-direction: column; gap: 2px; }
  .meta-row { gap: 8px; }
  .summary-block { grid-column: 1 / -1; }
  .summary-text { font-size: 12px; }
  .join-panel { padding: 12px; }
  .join-field { align-items: flex-start; flex-direction: column; gap: 7px; }
  .join-label { width: auto; }
  .join-actions { align-items: stretch; flex-direction: column; }
  .join-actions :deep(.el-button) { width: 100%; }
}
</style>
