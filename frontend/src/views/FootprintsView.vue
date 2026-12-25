<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { ArrowDown, Collection, Finished, Mug, Search } from '@element-plus/icons-vue'
import FootprintCard from '../components/FootprintCard.vue'
import SubjectDialog from '../components/SubjectDialog.vue'
import { useFootprintsStore } from '../stores/footprints'
import { ratingToStars } from '../utils/format'

const store = useFootprintsStore()
const dialogOpen = ref(false)
const dialogId = ref(null)
const selectedSort = ref(`${store.sort}_${store.order.toUpperCase()}`)
let searchTimer
const ratingOptions = [
  { label: '全部', value: 'ALL' },
  { label: '5+', value: 'FIVE_PLUS' },
  ...Array.from({ length: 11 }, (_, index) => {
    const rating = 10 - index * 0.5
    return { label: String(ratingToStars(rating)), value: String(rating) }
  }),
]
const sortOptions = [
  { label: '按播出时间', value: 'AIR_DATE_DESC', sort: 'AIR_DATE', order: 'desc' },
  { label: '按添加时间', value: 'CREATED_AT_DESC', sort: 'CREATED_AT', order: 'desc' },
  { label: '按评分时间', value: 'RATED_AT_DESC', sort: 'RATED_AT', order: 'desc' },
  { label: '评分升序', value: 'RATING_ASC', sort: 'RATING', order: 'asc' },
  { label: '评分降序', value: 'RATING_DESC', sort: 'RATING', order: 'desc' },
]

function changeFilter() {
  store.page = 1
  store.fetchList()
}
function selectStatus(status) {
  store.status = status
  changeFilter()
}
function changeKeyword() {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(changeFilter, 300)
}
function changeSort(value) {
  const option = sortOptions.find((item) => item.value === value)
  store.sort = option.sort
  store.order = option.order
  changeFilter()
}
function openSubject(id) {
  dialogId.value = id
  dialogOpen.value = true
}
onMounted(() => store.refresh())
onBeforeUnmount(() => clearTimeout(searchTimer))
</script>

<template>
  <div>
    <div class="page-head">
      <div>
        <h1>我的足迹</h1>
        <p class="page-description">修改后点击保存。</p>
      </div>
      <RouterLink to="/search" class="add-link">+ 添加新足迹</RouterLink>
    </div>

    <section class="overview-grid" aria-label="按状态查看足迹">
      <button
        type="button"
        class="overview-card soft-card"
        :class="{ 'is-active': store.status === '' }"
        aria-label="查看全部足迹"
        :aria-pressed="store.status === ''"
        @click="selectStatus('')"
      >
        <span class="overview-icon is-total"><el-icon><Collection /></el-icon></span>
        <span class="overview-text"><strong>{{ store.overview.total }}</strong><span>全部足迹</span></span>
      </button>
      <button
        type="button"
        class="overview-card soft-card"
        :class="{ 'is-active': store.status === 'COLLECT' }"
        aria-label="查看已经看完的足迹"
        :aria-pressed="store.status === 'COLLECT'"
        @click="selectStatus('COLLECT')"
      >
        <span class="overview-icon is-collect"><el-icon><Finished /></el-icon></span>
        <span class="overview-text"><strong>{{ store.overview.collect }}</strong><span>已经看完</span></span>
      </button>
      <button
        type="button"
        class="overview-card soft-card"
        :class="{ 'is-active': store.status === 'ON_HOLD' }"
        aria-label="查看暂时搁置的足迹"
        :aria-pressed="store.status === 'ON_HOLD'"
        @click="selectStatus('ON_HOLD')"
      >
        <span class="overview-icon is-hold"><el-icon><Mug /></el-icon></span>
        <span class="overview-text"><strong>{{ store.overview.onHold }}</strong><span>暂时搁置</span></span>
      </button>
    </section>

    <section class="footprint-list-section">
      <div class="list-toolbar">
        <el-tabs v-model="store.status" @tab-change="changeFilter">
          <el-tab-pane label="全部" name="" />
          <el-tab-pane label="看完" name="COLLECT" />
          <el-tab-pane label="搁置" name="ON_HOLD" />
        </el-tabs>
        <div class="sort-controls">
          <el-input
            v-model="store.keyword"
            class="footprint-search"
            clearable
            placeholder="搜索足迹中的番剧"
            aria-label="搜索我的足迹"
            :prefix-icon="Search"
            @input="changeKeyword"
          />
          <el-select v-model="store.ratingFilter" class="rating-filter" aria-label="按评分筛选" @change="changeFilter">
            <el-option v-for="option in ratingOptions" :key="option.value" :label="option.label" :value="option.value" />
          </el-select>
          <el-select v-model="selectedSort" class="sort-select" aria-label="足迹排序方式" @change="changeSort">
            <el-option v-for="option in sortOptions" :key="option.value" :label="option.label" :value="option.value" />
          </el-select>
        </div>
      </div>

      <div v-if="store.loading" class="footprint-grid">
        <div v-for="item in 4" :key="item" class="footprint-skeleton soft-card"><el-skeleton animated :rows="5" /></div>
      </div>

      <template v-else-if="store.items.length">
        <div class="footprint-grid">
          <FootprintCard v-for="item in store.items" :key="item.id" :item="item" @open="openSubject" />
        </div>
        <div v-if="store.total > store.size" class="pagination-row">
          <el-pagination v-model:current-page="store.page" background layout="prev, pager, next, total" :page-size="store.size" :total="store.total" @current-change="store.fetchList" />
        </div>
      </template>

      <div v-else class="empty-state soft-card">
        <div class="empty-icon"><el-icon><ArrowDown /></el-icon></div>
        <h3>{{ store.keyword || store.status || (store.ratingFilter && store.ratingFilter !== 'ALL') ? '没有符合条件的足迹' : '暂无足迹' }}</h3>
        <p>{{ store.keyword || store.status || (store.ratingFilter && store.ratingFilter !== 'ALL') ? '切换或清除筛选条件。' : '去搜索页添加番剧。' }}</p>
        <RouterLink to="/search" class="empty-action">去搜索番剧</RouterLink>
      </div>
    </section>

    <SubjectDialog v-model="dialogOpen" :bgm-id="dialogId" @changed="store.refresh" />
  </div>
</template>

<style scoped>
.add-link { flex-shrink: 0; padding: 10px 16px; border: 1px solid #d7e3dc; border-radius: 11px; color: #61877c; background: rgba(255, 255, 255, 0.65); font-size: 13px; }
.add-link:hover { background: #eaf1ed; }
.overview-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 18px; margin-bottom: 30px; }
.overview-card { position: relative; display: flex; align-items: center; gap: 15px; width: 100%; padding: 20px 22px; cursor: pointer; font: inherit; text-align: left; transition: transform 180ms ease, border-color 180ms ease, box-shadow 180ms ease; }
.overview-card:hover { transform: translateY(-2px); border-color: #bfd2ca; box-shadow: 0 8px 22px rgba(66, 94, 83, 0.08); }
.overview-card:focus-visible { outline: 3px solid rgba(113, 154, 145, 0.28); outline-offset: 3px; }
.overview-card.is-active { border-color: #9ebdb2; box-shadow: inset 0 0 0 1px rgba(113, 154, 145, 0.12); }
.overview-icon { width: 44px; height: 44px; display: grid; place-items: center; flex-shrink: 0; border-radius: 14px; font-size: 20px; }
.overview-icon.is-total { color: #718e84; background: #e6eeea; }
.overview-icon.is-collect { color: #b38c64; background: #f4ece2; }
.overview-icon.is-hold { color: #8d8b9d; background: #efedf2; }
.overview-text { display: flex; flex-direction: column; }
.overview-card strong { color: #3c5149; font-size: 27px; font-weight: 600; line-height: 1.1; }
.overview-text > span { margin-top: 5px; color: #8e9a94; font-size: 12px; }
.list-toolbar { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 20px; margin-bottom: 20px; border-bottom: 1px solid #e3e9e5; }
.list-toolbar :deep(.el-tabs__header) { margin: 0; }
.list-toolbar :deep(.el-tabs__nav-wrap::after) { display: none; }
.list-toolbar :deep(.el-tabs__item) { height: 46px; padding: 0 20px; color: #8c9792; font-size: 13px; }
.sort-controls { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; padding-bottom: 7px; }
.footprint-search { width: 190px; }
.rating-filter { width: 124px; flex-shrink: 0; }
.sort-select { width: 138px; }
.footprint-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 18px; }
.footprint-skeleton { min-height: 280px; padding: 30px; }
.empty-action { margin-top: 18px; padding: 9px 16px; border-radius: 10px; color: #fff; background: #527b71; font-size: 12px; }
@media (max-width: 1000px) { .footprint-grid { grid-template-columns: 1fr; } }
@media (max-width: 680px) {
  .overview-grid { gap: 9px; }
  .overview-card { align-items: flex-start; flex-direction: column; gap: 10px; padding: 14px; }
  .overview-icon { width: 34px; height: 34px; border-radius: 11px; font-size: 16px; }
  .overview-card strong { font-size: 23px; }
  .list-toolbar { align-items: stretch; flex-direction: column; gap: 12px; padding-bottom: 12px; }
  .sort-controls { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); padding: 0; }
  .footprint-search { grid-column: 1 / -1; width: 100%; }
  .rating-filter, .sort-select { width: 100%; min-width: 0; }
  .list-toolbar :deep(.el-tabs__item) { padding: 0 17px; }
}
@media (prefers-reduced-motion: reduce) {
  .overview-card { transition: none; }
  .overview-card:hover { transform: none; }
}
</style>
