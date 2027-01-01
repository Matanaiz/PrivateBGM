<script setup>
import { computed, onMounted, ref } from 'vue'
import { ArrowDown, Refresh } from '@element-plus/icons-vue'
import { ElMessageBox } from 'element-plus'
import { getSeason } from '../api/subjects'
import SubjectCard from '../components/SubjectCard.vue'
import SubjectDialog from '../components/SubjectDialog.vue'
import { currentQuarter, quarterNames } from '../utils/format'
import OfflineNotice from '../components/OfflineNotice.vue'
import FetchingAnimation from '../components/FetchingAnimation.vue'

const currentYear = new Date().getFullYear()
const recentYears = Array.from({ length: 8 }, (_, index) => currentYear - index)
const year = ref(currentYear)
const customYear = ref(null)
const quarter = ref(currentQuarter())
const sort = ref('heat')
const records = ref([])
const loading = ref(true)
const failed = ref(false)
const offline = ref(false)
const showAll = ref(false)
const dialogOpen = ref(false)
const dialogId = ref(null)
let previousYear = currentYear
let loadSequence = 0
const visibleRecords = computed(() => showAll.value ? records.value : records.value.slice(0, 24))

async function loadSeason() {
  const sequence = ++loadSequence
  loading.value = true
  failed.value = false
  offline.value = false
  showAll.value = false
  try {
    const data = await getSeason({ year: year.value, quarter: quarter.value, sort: sort.value })
    if (sequence !== loadSequence) return
    records.value = data.records
    offline.value = data.offline
  } catch {
    if (sequence !== loadSequence) return
    failed.value = true
    records.value = []
  } finally {
    if (sequence === loadSequence) loading.value = false
  }
}

async function selectYear(value) {
  if (value !== 'custom') {
    previousYear = Number(value)
    await loadSeason()
    return
  }

  year.value = previousYear
  try {
    const { value: input } = await ElMessageBox.prompt('输入要查询的四位年份。', '输入年份', {
      confirmButtonText: '查询',
      cancelButtonText: '取消',
      inputValue: String(previousYear),
      inputValidator: (value) => {
        const text = String(value).trim()
        if (!/^\d{4}$/.test(text)) return '请输入四位年份'
        const selected = Number(text)
        if (selected < 1900 || selected > currentYear + 1) return `请输入 1900—${currentYear + 1} 年`
        return true
      },
    })
    const selected = Number(String(input).trim())
    customYear.value = recentYears.includes(selected) ? null : selected
    year.value = selected
    previousYear = selected
    await loadSeason()
  } catch {
    // 取消输入时保留原来的年份和季度结果。
  }
}

function openSubject(id) {
  dialogId.value = id
  dialogOpen.value = true
}
onMounted(loadSeason)
</script>

<template>
  <div>
    <section class="season-section">
      <div class="page-head">
        <div>
          <h1>{{ year }} 年 · {{ quarterNames[quarter] }}季新番</h1>
          <p class="page-description">{{ offline ? '仅展示本地缓存和快照中符合本季的作品。' : '当季动画已合并去重，可按收藏人数或评分排序。' }}</p>
        </div>
        <div class="toolbar season-toolbar">
          <el-select v-model="year" class="year-select" aria-label="选择年份" @change="selectYear">
            <el-option v-for="item in recentYears" :key="item" :label="`${item} 年`" :value="item" />
            <el-option v-if="customYear !== null" :key="customYear" :label="`${customYear} 年`" :value="customYear" />
            <el-option label="输入年份…" value="custom" />
          </el-select>
          <el-select v-model="quarter" class="quarter-select" aria-label="选择季度" @change="loadSeason">
            <el-option v-for="item in 4" :key="item" :label="`${quarterNames[item]}季`" :value="item" />
          </el-select>
          <el-select v-model="sort" class="home-sort-select" aria-label="主页排序方式" @change="loadSeason">
            <el-option label="按热度（收藏人数）" value="heat" />
            <el-option label="Bangumi 评分从高到低" value="score" />
          </el-select>
          <el-button :icon="Refresh" :loading="loading" aria-label="刷新当前季度" @click="loadSeason">刷新</el-button>
        </div>
      </div>

      <OfflineNotice :offline="offline" />

      <FetchingAnimation v-if="loading" label="正在获取季度动画" />

      <div v-else-if="failed" class="empty-state soft-card">
        <div class="empty-icon"><el-icon><Refresh /></el-icon></div>
        <h3>暂时没能拿到新番列表</h3>
        <p>请检查后端服务和网络连接，稍后再试。</p>
        <el-button type="primary" plain @click="loadSeason">重新加载</el-button>
      </div>

      <template v-else-if="records.length">
        <div class="subject-grid">
          <SubjectCard v-for="subject in visibleRecords" :key="subject.bgmSubjectId" :subject="subject" @open="openSubject" />
        </div>
        <div v-if="records.length > 24" class="more-row">
          <el-button text @click="showAll = !showAll">
            {{ showAll ? '收起列表' : `查看本季全部 ${records.length} 部作品` }}
            <el-icon :class="{ 'is-rotated': showAll }"><ArrowDown /></el-icon>
          </el-button>
        </div>
      </template>

      <div v-else class="empty-state soft-card">
        <h3>{{ offline ? '本地资料中没有本季作品' : '这个季度暂时没有数据' }}</h3>
        <p>{{ offline ? '快照只收录少量作品，可切换到已有资料的年份和季度，或联网后刷新。' : '可以切换其他年份或季度看看。' }}</p>
      </div>
    </section>

    <SubjectDialog v-model="dialogOpen" :bgm-id="dialogId" />
  </div>
</template>

<style scoped>
.more-row { display: flex; justify-content: center; margin-top: 30px; }
.more-row .is-rotated { transform: rotate(180deg); }
.empty-state .el-button { margin-top: 20px; }
@media (max-width: 680px) {
  .season-toolbar { width: 100%; flex-wrap: wrap; }
  .year-select, .quarter-select { flex: 1 1 110px; min-width: 0; }
  .home-sort-select { flex: 1 1 190px; min-width: 0; }
}
</style>
