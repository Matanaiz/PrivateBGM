<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Calendar, Delete, Picture } from '@element-plus/icons-vue'
import RatingInput from './RatingInput.vue'
import { useFootprintsStore } from '../stores/footprints'
import { displayName } from '../utils/format'

const props = defineProps({
  item: { type: Object, required: true },
})
const emit = defineEmits(['open'])
const store = useFootprintsStore()
const saving = ref(false)
const deleting = ref(false)
const imageError = ref(false)
const draft = reactive({ status: 'ON_HOLD', rating: null, fivePlus: false, comment: '' })
const isDirty = computed(() => draft.status !== props.item.status
  || draft.rating !== props.item.rating
  || Boolean(draft.fivePlus) !== Boolean(props.item.fivePlus)
  || draft.comment !== (props.item.comment || ''))

function syncDraft() {
  draft.status = props.item.status
  draft.rating = props.item.rating
  draft.fivePlus = props.item.fivePlus
  draft.comment = props.item.comment || ''
  imageError.value = false
}
watch(() => props.item, syncDraft, { immediate: true, deep: true })

async function save() {
  if (!isDirty.value || saving.value) return
  saving.value = true
  try {
    await store.update(props.item.id, {
      status: draft.status,
      rating: draft.rating,
      fivePlus: draft.fivePlus,
      comment: draft.comment || null,
    })
    ElMessage.success('足迹已保存')
  } finally {
    saving.value = false
  }
}

async function remove() {
  try {
    await ElMessageBox.confirm(`确定删除《${displayName(props.item.subject)}》的足迹吗？`, '删除足迹', {
      confirmButtonText: '删除',
      cancelButtonText: '保留',
      type: 'warning',
    })
  } catch {
    return
  }
  deleting.value = true
  try {
    await store.remove(props.item.id)
    ElMessage.success('足迹已删除')
  } finally {
    deleting.value = false
  }
}
</script>

<template>
  <article class="footprint-card soft-card" :class="{ 'is-five-plus': item.fivePlus }">
    <button type="button" class="footprint-cover" :aria-label="`查看 ${displayName(item.subject)} 详情`" @click="emit('open', item.subject.bgmSubjectId)">
      <div v-if="imageError || !item.subject.coverUrl" class="cover-empty"><el-icon :size="30"><Picture /></el-icon></div>
      <img v-else :src="item.subject.coverUrl" :alt="displayName(item.subject)" loading="lazy" referrerpolicy="no-referrer" @error="imageError = true" />
    </button>

    <div class="footprint-content">
      <div class="footprint-heading">
        <div>
          <button type="button" class="title-button" @click="emit('open', item.subject.bgmSubjectId)">{{ displayName(item.subject) }}</button>
          <p><el-icon><Calendar /></el-icon>{{ item.subject.airDate || '放送日期待定' }}</p>
        </div>
        <el-button class="delete-button" text circle :loading="deleting" aria-label="删除足迹" @click="remove">
          <el-icon><Delete /></el-icon>
        </el-button>
      </div>

      <div class="editor-row status-editor">
        <span class="editor-label">观看状态</span>
        <el-radio-group v-model="draft.status" size="small">
          <el-radio-button value="ON_HOLD">搁置</el-radio-button>
          <el-radio-button value="COLLECT">看完</el-radio-button>
        </el-radio-group>
      </div>

      <div class="editor-row">
        <span class="editor-label">我的评分</span>
        <RatingInput v-model:rating="draft.rating" v-model:five-plus="draft.fivePlus" />
      </div>

      <el-input
        v-model="draft.comment"
        type="textarea"
        :rows="2"
        maxlength="500"
        show-word-limit
        resize="none"
        placeholder="短评"
        class="comment-input"
      />

      <div class="card-actions">
        <span>添加于 {{ item.createdAt?.slice(0, 10) || '—' }}</span>
        <el-button type="primary" size="small" :loading="saving" :disabled="!isDirty" @click="save">保存修改</el-button>
      </div>
    </div>
  </article>
</template>

<style scoped>
.footprint-card { display: grid; grid-template-columns: 132px minmax(0, 1fr); gap: 20px; padding: 18px; transition: transform 0.28s cubic-bezier(0.2, 0.8, 0.2, 1), border-color 0.24s ease, box-shadow 0.28s ease; }
.footprint-card:hover { border-color: #cfdfd5; transform: translateY(-3px); box-shadow: 0 14px 34px rgba(57, 79, 68, 0.09); }
.footprint-card.is-five-plus { border-color: #e98591; box-shadow: 0 0 0 2px rgba(233, 133, 145, 0.2), 0 8px 26px rgba(222, 119, 133, 0.1); }
.footprint-card.is-five-plus:hover { border-color: #de7785; box-shadow: 0 0 0 2px rgba(233, 133, 145, 0.3), 0 14px 34px rgba(57, 79, 68, 0.09); }
.footprint-cover { position: relative; align-self: start; overflow: hidden; width: 100%; aspect-ratio: 3 / 4.15; padding: 0; border: 0; border-radius: 12px; outline: none; background: #e7ede9; cursor: pointer; }
.footprint-cover:focus-visible { outline: 3px solid rgba(113, 154, 145, 0.35); outline-offset: 3px; }
.footprint-cover img { width: 100%; height: 100%; object-fit: cover; transition: transform 0.4s cubic-bezier(0.2, 0.8, 0.2, 1); }
.footprint-card:hover .footprint-cover img, .footprint-cover:focus-visible img { transform: scale(1.045); }
.footprint-cover:active img { transform: scale(1.015); }
.cover-empty { height: 100%; display: grid; place-items: center; color: #8da49b; }
.footprint-content { min-width: 0; }
.footprint-heading { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; margin-bottom: 12px; }
.footprint-heading > div { flex: 1; min-width: 0; }
.title-button { display: block; width: 100%; max-width: 100%; padding: 0; overflow: hidden; border: 0; color: #3b4c46; background: none; cursor: pointer; font-size: 17px; font-weight: 600; text-align: left; text-overflow: ellipsis; white-space: nowrap; transition: color 0.22s ease; }
.title-button:hover { color: #628b81; }
.footprint-heading p { display: flex; align-items: center; gap: 4px; margin-top: 5px; color: #9aa49f; font-size: 11px; }
.delete-button { flex-shrink: 0; color: #a6afaa; }
.delete-button:hover { color: #d77b84; background: #fbeff0; }
.editor-row { display: flex; align-items: center; min-height: 34px; gap: 14px; margin-bottom: 7px; }
.editor-label { width: 56px; flex-shrink: 0; color: #8c9792; font-size: 12px; }
.comment-input { margin-top: 7px; }
.comment-input :deep(.el-textarea__inner) { padding: 9px 11px; color: #596861; background: #f8faf8; font-size: 12px; line-height: 1.7; box-shadow: 0 0 0 1px #e8ede9 inset; transition: background-color 0.2s ease, box-shadow 0.2s ease; }
.comment-input :deep(.el-textarea__inner:focus) { background: #fff; }
.comment-input :deep(.el-input__count) { background: transparent; }
.card-actions { display: flex; align-items: center; justify-content: space-between; margin-top: 10px; }
.card-actions > span { color: #a3aca7; font-size: 10px; }
@media (max-width: 520px) {
  .footprint-card { grid-template-columns: 92px minmax(0, 1fr); gap: 13px; padding: 13px; }
  .title-button { font-size: 14px; }
  .editor-row { align-items: flex-start; flex-direction: column; gap: 5px; margin-bottom: 10px; }
  .status-editor { align-items: flex-start; }
  .editor-label { width: auto; }
  .footprint-heading { margin-bottom: 8px; }
  .card-actions > span { display: none; }
  .card-actions { justify-content: flex-end; }
  .comment-input { margin-top: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .footprint-card, .footprint-cover img, .title-button, .comment-input :deep(.el-textarea__inner) { transition: none; }
  .footprint-card:hover, .footprint-card:hover .footprint-cover img, .footprint-cover:focus-visible img,
  .footprint-cover:active img { transform: none; }
}
</style>
