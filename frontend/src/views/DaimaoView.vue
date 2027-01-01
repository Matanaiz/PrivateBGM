<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'

const THINKING_DURATION_MS = 3000

const question = ref('')
const pendingQuestion = ref('')
const answer = ref('')
const quota = ref(0)
const stage = ref('editing')
const reducedMotion = ref(false)
const messages = ref([
  { id: 0, role: 'assistant', text: '老大，有什么事喵' },
])

let thinkingTimer
let messageId = 1
let motionQuery

const thinkingImage = computed(() => reducedMotion.value
  ? '/media/daimao-thinking-static.png'
  : '/media/daimao-thinking.gif')
const reactionImage = computed(() => reducedMotion.value
  ? '/media/daimao-reaction-static.png'
  : '/media/daimao-reaction.gif')
const catQuestion = computed(() => pendingQuestion.value.startsWith('你')
  ? `我${pendingQuestion.value.slice(1)}`
  : pendingQuestion.value)

function formatDuration(milliseconds) {
  return `${(milliseconds / 1000).toFixed(1)} 秒`
}

function requestQuota() {
  if (!question.value.trim() || stage.value !== 'editing') return
  pendingQuestion.value = question.value.trim()
  answer.value = ''
  stage.value = 'answering'
}

function submitAnswer() {
  if (!answer.value.trim() || stage.value !== 'answering') return
  quota.value = 1
  stage.value = 'ready'
  messages.value.push({
    id: messageId++,
    role: 'assistant',
    kind: 'reaction',
    text: '提问次数 +1。',
  })
}

function cancelAnswer() {
  if (stage.value !== 'answering') return
  pendingQuestion.value = ''
  answer.value = ''
  stage.value = 'editing'
}

function sendQuestion() {
  if (quota.value < 1 || stage.value !== 'ready') return
  const askedQuestion = pendingQuestion.value
  const finalAnswer = `${answer.value.trim()}喵`
  const duration = THINKING_DURATION_MS
  quota.value = 0
  stage.value = 'thinking'
  messages.value.push({ id: messageId++, role: 'user', text: askedQuestion })

  clearTimeout(thinkingTimer)
  thinkingTimer = setTimeout(() => {
    messages.value.push({
      id: messageId++,
      role: 'assistant',
      text: finalAnswer,
      duration,
    })
    question.value = ''
    pendingQuestion.value = ''
    answer.value = ''
    stage.value = 'editing'
  }, duration)
}

function updateMotionPreference() {
  reducedMotion.value = Boolean(motionQuery?.matches)
}

onMounted(() => {
  motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
  updateMotionPreference()
  motionQuery.addEventListener('change', updateMotionPreference)
})

onBeforeUnmount(() => {
  clearTimeout(thinkingTimer)
  motionQuery?.removeEventListener('change', updateMotionPreference)
})
</script>

<template>
  <div class="daimao-page">
    <div class="page-head">
      <div>
        <h1>呆猫</h1>
        <p class="page-description">呆猫不是什么都知道，呆猫只知道呆猫知道的</p>
      </div>
    </div>

    <section class="chat-shell soft-card" aria-label="与呆猫对话">
      <header class="cat-profile">
        <img :src="thinkingImage" alt="呆猫" width="48" height="48" />
        <div>
          <h2>呆猫</h2>
          <p><span class="status-dot" aria-hidden="true"></span>碳基ai</p>
        </div>
      </header>

      <div class="message-list" aria-live="polite">
        <div
          v-for="message in messages"
          :key="message.id"
          class="message-row"
          :class="message.role === 'user' ? 'is-user' : 'is-assistant'"
        >
          <img
            v-if="message.role === 'assistant'"
            class="message-avatar"
            :src="thinkingImage"
            alt=""
            width="34"
            height="34"
          />
          <div class="message-content">
            <div v-if="message.kind === 'reaction'" class="reaction-message">
              <img :src="reactionImage" alt="呆猫收到你的回答" width="150" height="150" />
              <span>{{ message.text }}</span>
            </div>
            <div v-else class="message-bubble">
              <p>{{ message.text }}</p>
            </div>
            <span v-if="message.duration" class="thinking-time">
              深度思考 {{ formatDuration(message.duration) }}
            </span>
          </div>
        </div>

        <div v-if="stage === 'thinking'" class="thinking-panel" role="status">
          <img :src="thinkingImage" alt="呆猫正在思考" width="180" height="180" />
          <div>
            <h3>深度思考中</h3>
          </div>
        </div>
      </div>

      <el-dialog
        :model-value="stage === 'answering'"
        width="min(520px, calc(100vw - 32px))"
        class="daimao-quiz-dialog"
        title="呆猫向你提问"
        align-center
        append-to-body
        @close="cancelAnswer"
      >
        <template #header>
          <div class="quiz-heading">
            <img :src="thinkingImage" alt="" width="38" height="38" />
            <div>
              <h3 id="cat-question-title">呆猫向你提问</h3>
              <p>回答后获得 1 次提问次数</p>
            </div>
          </div>
        </template>
        <section class="cat-question" aria-labelledby="cat-question-title">
          <blockquote>{{ catQuestion }}</blockquote>
          <label class="answer-label" for="daimao-answer">你的回答</label>
          <el-input
            id="daimao-answer"
            v-model="answer"
            type="textarea"
            :rows="4"
            maxlength="4000"
            show-word-limit
            resize="vertical"
            aria-label="回答呆猫的问题"
            placeholder="回答呆猫的问题吧"
          />
          <div class="quiz-actions">
            <el-button @click="cancelAnswer">稍后再答</el-button>
            <el-button type="primary" :disabled="!answer.trim()" @click="submitAnswer">回答并获得次数</el-button>
          </div>
        </section>
      </el-dialog>

      <section class="composer" aria-label="提问区">
        <div class="composer-label">
          <label for="daimao-question">你的问题</label>
          <span v-if="stage === 'ready'">问题已锁定，发送后可继续修改</span>
          <span v-else-if="stage === 'answering'">正在取得提问次数</span>
        </div>
        <el-input
          id="daimao-question"
          v-model="question"
          type="textarea"
          :rows="3"
          maxlength="1000"
          resize="none"
          aria-label="向呆猫提问"
          :disabled="stage !== 'editing'"
          placeholder="输入一个关于动画的问题"
          @keyup.ctrl.enter="requestQuota"
        />
        <div class="composer-actions">
          <span :class="{ 'quota-insufficient': quota < 1 }">{{ quota < 1 ? '提问次数不足，回答呆猫的问题来获取提问次数。' : '已获得次数，可以发送。' }}</span>
          <div>
            <el-button
              v-if="stage === 'editing'"
              :disabled="!question.trim()"
              aria-label="获取提问次数"
              @click="requestQuota"
            >获取提问次数</el-button>
            <el-button
              type="primary"
              :disabled="stage !== 'ready' || quota < 1"
              aria-label="发送问题"
              @click="sendQuestion"
            >发送问题</el-button>
          </div>
        </div>
      </section>
    </section>
  </div>
</template>

<style scoped>
.daimao-page { max-width: 920px; margin: 0 auto; }
.chat-shell { overflow: hidden; }
.cat-profile { display: flex; flex-shrink: 0; align-items: center; gap: 13px; padding: 18px 22px; border-bottom: 1px solid #e8ede9; background: #fbfcfa; }
.cat-profile > img { width: 48px; height: 48px; border-radius: 15px; object-fit: cover; background: #eef0f7; }
.cat-profile h2 { color: #3c4a46; font-size: 16px; font-weight: 600; }
.cat-profile p { display: flex; align-items: center; gap: 6px; margin-top: 4px; color: #7d8c86; font-size: 12px; }
.status-dot { width: 7px; height: 7px; border-radius: 50%; background: #74a88d; }
.message-list { padding: 26px 22px; }
.message-row { display: flex; align-items: flex-start; gap: 10px; margin-bottom: 20px; }
.message-row.is-user { justify-content: flex-end; }
.message-avatar { flex-shrink: 0; width: 34px; height: 34px; border-radius: 11px; object-fit: cover; background: #eef0f7; }
.message-content { min-width: 0; max-width: 78%; }
.message-bubble { padding: 12px 15px; border-radius: 5px 17px 17px 17px; color: #465750; background: #eef3f0; }
.message-bubble p { overflow-wrap: anywhere; font-size: 15px; line-height: 1.75; white-space: pre-wrap; }
.is-user .message-bubble { border-radius: 17px 5px 17px 17px; color: #f7fbfa; background: #527b71; }
.thinking-time { display: block; margin-top: 6px; color: #87958f; font-size: 11px; }
.reaction-message { display: flex; align-items: center; gap: 10px; color: #60736b; font-size: 13px; }
.reaction-message img { width: 110px; height: 110px; object-fit: contain; }
.thinking-panel { display: flex; align-items: center; justify-content: center; gap: 20px; padding: 12px; color: #52645c; text-align: left; }
.thinking-panel img { width: 150px; height: 150px; object-fit: contain; }
.thinking-panel h3 { font-size: 16px; font-weight: 600; }
:global(.daimao-quiz-dialog) { display: flex; flex-direction: column; max-height: calc(100dvh - 32px); }
:global(.daimao-quiz-dialog .el-dialog__body) { overflow-y: auto; }
.quiz-heading { display: flex; align-items: center; gap: 10px; }
.quiz-heading img { width: 38px; height: 38px; border-radius: 12px; object-fit: cover; }
.quiz-heading h3 { color: #40534b; font-size: 14px; }
.quiz-heading p { margin-top: 3px; color: #829089; font-size: 12px; }
.cat-question blockquote { margin: 16px 0; padding: 12px 14px; border-radius: 10px; color: #3f5149; background: #eaf0ec; font-size: 15px; line-height: 1.7; overflow-wrap: anywhere; white-space: pre-wrap; }
.answer-label { display: block; margin-bottom: 8px; color: #61736b; font-size: 13px; font-weight: 500; }
.quiz-actions { display: flex; align-items: center; justify-content: flex-end; gap: 16px; margin-top: 12px; }
.quiz-actions > span, .composer-actions > span { color: #829089; font-size: 12px; line-height: 1.6; }
.composer-actions > .quota-insufficient { color: #b65353; }
.composer { flex-shrink: 0; padding: 20px 22px 22px; border-top: 1px solid #e6ece8; background: #fbfcfb; }
.composer-label { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 9px; }
.composer-label label { color: #52645c; font-size: 13px; font-weight: 600; }
.composer-label span { color: #829089; font-size: 11px; }
.composer-actions { display: flex; align-items: center; justify-content: space-between; gap: 16px; margin-top: 13px; }
.composer-actions > div { display: flex; flex-shrink: 0; gap: 9px; }
.composer :deep(.el-textarea__inner), .cat-question :deep(.el-textarea__inner) { padding: 11px 13px; color: #40534b; background: #f7f9f7; box-shadow: 0 0 0 1px #e0e7e2 inset; line-height: 1.7; }
.composer :deep(.el-textarea__inner:focus), .cat-question :deep(.el-textarea__inner:focus) { box-shadow: 0 0 0 1px #719a91 inset; }
.composer :deep(.el-textarea__inner:disabled) { color: #65756e; background: #f1f4f2; }
@media (max-width: 680px) {
  .daimao-page .page-head { flex-direction: row; align-items: flex-end; }
  .daimao-page .page-head h1 { font-size: 28px; }
  .daimao-page .page-description { font-size: 13px; }
  .cat-profile { padding: 15px; }
  .message-list { padding: 20px 14px; }
  .message-content { max-width: 84%; }
  .composer { padding: 16px 14px; }
  .quiz-actions, .composer-actions { align-items: stretch; flex-direction: column; gap: 10px; }
  .composer-actions > div { display: grid; grid-template-columns: 1fr 1fr; }
  .composer-actions .el-button, .quiz-actions .el-button { width: 100%; min-height: 44px; margin: 0; }
  .quiz-actions .el-button { flex-shrink: 0; }
  .thinking-panel { gap: 8px; }
  .thinking-panel img { width: 120px; height: 120px; }
}
@media (max-width: 390px) {
  .daimao-page .page-head { align-items: flex-start; flex-direction: column; gap: 12px; }
  .composer-actions > div { grid-template-columns: 1fr; }
  .composer-label { align-items: flex-start; flex-direction: column; gap: 4px; }
}
</style>
