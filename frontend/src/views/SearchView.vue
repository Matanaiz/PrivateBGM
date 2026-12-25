<script setup>
import { onBeforeUnmount, ref, watch } from 'vue'
import { Search } from '@element-plus/icons-vue'
import { searchSubjects } from '../api/subjects'
import SubjectCard from '../components/SubjectCard.vue'
import SubjectDialog from '../components/SubjectDialog.vue'
import { quarterNames } from '../utils/format'
import OfflineNotice from '../components/OfflineNotice.vue'
import FetchingAnimation from '../components/FetchingAnimation.vue'

const keyword = ref('')
const year = ref(null)
const quarter = ref(null)
const records = ref([])
const total = ref(0)
const page = ref(1)
const size = 18
const loading = ref(false)
const searched = ref(false)
const offline = ref(false)
const dialogOpen = ref(false)
const dialogId = ref(null)
const currentYear = new Date().getFullYear()
const years = Array.from({ length: 35 }, (_, index) => currentYear + 1 - index)
let timer
let requestSequence = 0

async function runSearch() {
  clearTimeout(timer)
  const value = keyword.value.trim()
  if (!value) {
    records.value = []
    total.value = 0
    searched.value = false
    offline.value = false
    return
  }
  const sequence = ++requestSequence
  loading.value = true
  searched.value = true
  offline.value = false
  try {
    const data = await searchSubjects({
      keyword: value,
      year: year.value || undefined,
      quarter: quarter.value || undefined,
      limit: size,
      offset: (page.value - 1) * size,
    })
    if (sequence !== requestSequence) return
    records.value = data.records
    total.value = data.total
    offline.value = data.offline
  } finally {
    if (sequence === requestSequence) loading.value = false
  }
}

function scheduleSearch() {
  page.value = 1
  clearTimeout(timer)
  timer = setTimeout(runSearch, 300)
}
watch(keyword, scheduleSearch)

function changeYear() {
  if (!year.value) quarter.value = null
  scheduleSearch()
}
function changeQuarter() {
  // Bangumi 的季度日期范围需要年份；未选年份时明确使用当前年份。
  if (quarter.value && !year.value) year.value = currentYear
  scheduleSearch()
}

function searchNow() {
  page.value = 1
  runSearch()
}
function openSubject(id) {
  dialogId.value = id
  dialogOpen.value = true
}
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div>
    <div class="page-head search-page-head">
      <div>
        <h1>搜索番剧</h1>
        <p class="page-description">支持中文名、日文名和英文名。</p>
      </div>
    </div>

    <section class="search-panel soft-card">
      <div class="search-box">
        <el-icon :size="21"><Search /></el-icon>
        <input v-model="keyword" type="search" maxlength="100" placeholder="番剧名称……" aria-label="搜索番剧名称" @keyup.enter="searchNow" />
        <el-button type="primary" :loading="loading" @click="searchNow">搜索</el-button>
      </div>
      <div class="filter-row">
        <span class="toolbar-label">放送时间</span>
        <el-select v-model="year" clearable placeholder="全部年份" class="filter-year" @change="changeYear">
          <el-option v-for="item in years" :key="item" :label="`${item} 年`" :value="item" />
        </el-select>
        <el-select v-model="quarter" clearable placeholder="全部季度" class="filter-quarter" @change="changeQuarter">
          <el-option v-for="item in 4" :key="item" :label="`${quarterNames[item]}季`" :value="item" />
        </el-select>
        <span class="filter-tip">不选时间则搜索全部年代</span>
      </div>
    </section>

    <section class="search-results">
      <OfflineNotice :offline="offline" />
      <FetchingAnimation v-if="loading" />

      <div v-else-if="!searched" class="empty-state search-welcome">
        <h3>输入番剧名称搜索</h3>
        <p>输入后自动搜索，可按年份和季度筛选。</p>
      </div>

      <template v-else-if="records.length">
        <div class="result-summary">找到 <strong>{{ total }}</strong> 条相关结果</div>
        <div class="subject-grid">
          <SubjectCard v-for="subject in records" :key="subject.bgmSubjectId" :subject="subject" @open="openSubject" />
        </div>
        <div v-if="total > size" class="pagination-row">
          <el-pagination v-model:current-page="page" background layout="prev, pager, next" :page-size="size" :total="total" @current-change="runSearch" />
        </div>
      </template>

      <div v-else class="empty-state soft-card">
        <div class="empty-icon"><el-icon><Search /></el-icon></div>
        <h3>没有找到匹配的作品</h3>
        <p>{{ offline ? '本地缓存与快照不是完整 Bangumi 数据库，请尝试已收录作品，或联网后搜索。' : '试试更短的关键词、其他译名，或取消时间筛选。' }}</p>
      </div>
    </section>

    <SubjectDialog v-model="dialogOpen" :bgm-id="dialogId" @changed="runSearch" />
  </div>
</template>

<style scoped>
.search-page-head { margin-bottom: 22px; }
.search-panel { padding: 18px 20px; }
.search-box { display: flex; align-items: center; gap: 13px; color: #88a198; }
.search-box input { min-width: 0; height: 46px; flex: 1; border: 0; outline: none; color: #3d5048; background: transparent; font-size: 16px; }
.search-box input::placeholder { color: #a4afa9; }
.search-box input::-webkit-search-cancel-button { cursor: pointer; }
.filter-row { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; margin-top: 14px; padding-top: 14px; border-top: 1px solid #edf0ed; }
.filter-year { width: 128px; }
.filter-quarter { width: 128px; }
.filter-tip { margin-left: auto; color: #a1aba6; font-size: 11px; }
.search-results { margin-top: 30px; }
.search-welcome { min-height: 370px; }
.result-summary { margin-bottom: 18px; color: #939e99; font-size: 12px; }
.result-summary strong { color: #64887e; }
@media (max-width: 680px) {
  .search-panel { padding: 13px; }
  .search-box { gap: 8px; }
  .search-box input { font-size: 14px; }
  .search-box .el-button { padding-right: 14px; padding-left: 14px; }
  .filter-tip { width: 100%; margin-left: 0; }
}
</style>
