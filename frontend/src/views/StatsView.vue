<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { init, use, graphic } from 'echarts/core'
import { BarChart } from 'echarts/charts'
import { AriaComponent, DataZoomComponent, GridComponent, TooltipComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import { Collection, DataAnalysis } from '@element-plus/icons-vue'
import GenreStats from '../components/GenreStats.vue'
import { getAirDateStats } from '../api/stats'

use([BarChart, AriaComponent, DataZoomComponent, GridComponent, TooltipComponent, CanvasRenderer])
const echarts = { init, graphic }

const stats = ref(null)
const loading = ref(true)
const timeScale = ref('quarter')
const scaleName = computed(() => timeScale.value === 'year' ? '年份' : '季度')
const zoomEnabled = ref(false)
const chartElement = ref(null)
let chart
let poll
let disposed = false
const detail = ref(null)
function showList(title, rows) {
  detail.value = { title, rows }
}
function checkCache() {
  if (!stats.value?.pending || disposed) return
  poll = setTimeout(async () => {
    try {
      const data = await getAirDateStats()
      if (disposed) return
      stats.value = data
      checkCache()
    } catch { /* 保留上次统计 */ }
  }, 3000)
}

function quarterLabel(value) {
  const [year, quarter] = value.split('-Q')
  return `${year}年第${quarter}季度`
}

function chartItems() {
  const quarters = stats.value?.quarters || []
  if (timeScale.value === 'quarter') {
    return quarters.map((item) => ({ label: quarterLabel(item.quarter), count: item.count }))
  }
  // 年度图直接合并接口返回的季度数量，保证两种尺度使用同一份统计数据。
  const years = new Map()
  quarters.forEach((item) => {
    const year = item.quarter.split('-Q')[0]
    years.set(year, (years.get(year) || 0) + item.count)
  })
  return Array.from(years, ([year, count]) => ({ label: `${year}年`, count }))
}

async function loadStats() {
  loading.value = true
  try {
    stats.value = await getAirDateStats()
    checkCache()
    await nextTick()
    renderChart()
  } finally {
    loading.value = false
  }
}

function renderChart() {
  if (!chartElement.value || !stats.value) return
  chart?.dispose()
  chart = echarts.init(chartElement.value)
  const items = chartItems()
  chart.on('click', 'series.bar', ({ name }) => {
    const rows = (stats.value.entries || []).filter(({ quarter }) =>
      quarter && (timeScale.value === 'year' ? quarter.slice(0, 4) + '年' : quarterLabel(quarter)) === name)
    showList(name + ' · 番剧数量', rows)
  })
  const isYearly = timeScale.value === 'year'
  const visibleCount = window.innerWidth <= 680 ? (isYearly ? 8 : 10) : (isYearly ? 12 : 18)
  const zoomStart = items.length > visibleCount ? 100 - (visibleCount / items.length) * 100 : 0
  zoomEnabled.value = items.length > visibleCount
  chart.setOption({
    animationDuration: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 650,
    aria: { enabled: true, description: `全部足迹按番剧播出${scaleName.value}统计数量，可拖动图表或底部滑块查看其他${scaleName.value}` },
    grid: { top: 40, right: 24, bottom: 88, left: 48 },
    tooltip: {
      trigger: 'axis',
      backgroundColor: 'rgba(255,255,255,0.96)',
      borderColor: '#e1e8e3',
      textStyle: { color: '#45574f', fontSize: 12 },
      formatter: (params) => `${params[0].name}<br/>足迹 <strong>${params[0].value}</strong> 部`,
    },
    dataZoom: [
      {
        type: 'inside', xAxisIndex: 0, start: zoomStart, end: 100, filterMode: 'none',
        zoomOnMouseWheel: false, moveOnMouseMove: true, moveOnMouseWheel: true,
      },
      {
        type: 'slider', xAxisIndex: 0, show: zoomEnabled.value, start: zoomStart, end: 100,
        filterMode: 'none', height: 24, bottom: 10, realtime: true, showDetail: false, brushSelect: false,
        borderColor: '#e3eae5', fillerColor: 'rgba(133, 169, 158, 0.18)',
        handleStyle: { color: '#85a99e', borderColor: '#85a99e' },
        moveHandleStyle: { color: '#b6ccc2' },
        dataBackground: { lineStyle: { color: '#d6e2db' }, areaStyle: { color: '#eef3ef' } },
        selectedDataBackground: { lineStyle: { color: '#9dbbb0' }, areaStyle: { color: '#dfeae4' } },
      },
    ],
    xAxis: {
      type: 'category',
      data: items.map((item) => item.label),
      axisLine: { lineStyle: { color: '#dfe6e1' } },
      axisTick: { show: false },
      axisLabel: { color: '#87958e', fontSize: 11, margin: 16, interval: 0, rotate: items.length > 8 ? 35 : 0 },
    },
    yAxis: {
      type: 'value',
      minInterval: 1,
      splitLine: { lineStyle: { color: '#edf1ee', type: 'dashed' } },
      axisLabel: { color: '#9ca7a1' },
    },
    series: [{
      name: '番剧数量',
      type: 'bar',
      data: items.map((item) => item.count),
      barMaxWidth: 76,
      barWidth: '46%',
      itemStyle: {
        borderRadius: [10, 10, 3, 3],
        color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
          { offset: 0, color: '#85a99e' },
          { offset: 1, color: '#c2d5cc' },
        ]),
      },
      label: { show: true, position: 'top', color: '#617c72', fontWeight: 600 },
    }],
  })
}

function resizeChart() { chart?.resize() }
onMounted(() => {
  loadStats()
  window.addEventListener('resize', resizeChart)
})
onBeforeUnmount(() => {
  disposed = true
  clearTimeout(poll)
  window.removeEventListener('resize', resizeChart)
  chart?.dispose()
})
</script>

<template>
  <div>
    <div class="page-head">
      <div>
        <h1>番剧统计</h1>
        <p class="page-description">按番剧播出时间统计足迹数量。</p>
      </div>
    </div>

    <section class="annual-summary soft-card">
      <div class="annual-icon"><el-icon><Collection /></el-icon></div>
      <div>
        <span>足迹中一共</span>
        <p><strong>{{ stats?.total || 0 }}</strong><em>部番剧</em></p>
      </div>
      <div class="annual-note">
        <small>按番剧播出{{ scaleName }}汇总</small>
        <small v-if="stats?.unknownCount">另有 {{ stats.unknownCount }} 部播出日期未知</small>
      </div>
    </section>

    <section class="chart-card soft-card">
      <div class="chart-heading">
        <div class="chart-title">
          <h2>番剧数量</h2>
          <span class="chart-unit">单位：部 · 点击柱形查看番剧</span>
        </div>
        <el-radio-group v-model="timeScale" class="time-scale" aria-label="统计时间尺度" :disabled="loading" @change="renderChart">
          <el-radio-button value="year">按年</el-radio-button>
          <el-radio-button value="quarter">按季度</el-radio-button>
        </el-radio-group>
      </div>
      <div v-show="stats && stats.quarters.length" ref="chartElement" class="stats-chart"></div>
      <p v-if="zoomEnabled" class="zoom-hint">拖动图表或底部滑块，左右查看其他{{ scaleName }}</p>
      <div v-if="stats && !stats.quarters.length && !loading" class="stats-empty">暂无带播出日期的足迹</div>
      <div v-if="loading" class="chart-loading"><el-skeleton animated :rows="6" /></div>
    </section>

    <GenreStats v-if="stats" :entries="stats.entries || []" :genres="stats.genres || []" :pending="stats.pending" @show="showList" />
    <el-dialog v-if="detail" :model-value="true" :title="detail.title + '（' + detail.rows.length + ' 部）'"
      width="min(460px, 92vw)" append-to-body align-center @close="detail = null">
      <ul class="detail-list">
        <li v-for="entry in detail.rows" :key="entry.id">
          <img v-if="entry.cover" :src="entry.cover" alt="" referrerpolicy="no-referrer" loading="lazy">
          <strong>{{ entry.title }}</strong>
          <small>{{ entry.status === 'COLLECT' ? '看完' : '搁置' }}</small>
        </li>
      </ul>
    </el-dialog>
    <p class="stats-footnote"><el-icon><DataAnalysis /></el-icon>统计「看完」和「搁置」记录，按播出{{ scaleName }}归组，不统计评分、集数或观看时长。</p>
  </div>
</template>

<style scoped>
.detail-list { list-style:none; padding:0; max-height:55vh; overflow:auto; margin:0 }
.detail-list li { display:flex; gap:12px; align-items:center; padding:10px; border-top:1px solid var(--line) }
.detail-list strong { flex:1; overflow-wrap:anywhere }
.detail-list img { width:40px; height:56px; object-fit:cover; border-radius:6px }
.detail-list small { color:var(--accent-deep) }
.annual-summary { display: flex; align-items: center; gap: 20px; margin-bottom: 22px; padding: 26px 30px; background: linear-gradient(115deg, rgba(234, 242, 237, 0.95), rgba(255, 255, 255, 0.95)); }
.annual-icon { width: 58px; height: 58px; display: grid; place-items: center; flex-shrink: 0; border-radius: 18px; color: #fff; background: #7c9f93; font-size: 26px; box-shadow: 0 8px 18px rgba(82, 123, 113, 0.15); }
.annual-summary div > span { color: #809088; font-size: 13px; }
.annual-summary p { display: flex; align-items: baseline; gap: 10px; margin-top: 3px; }
.annual-summary strong { color: #3e5b50; font-size: 38px; font-weight: 600; }
.annual-summary em { color: #6f8279; font-size: 14px; font-style: normal; }
.annual-note { margin-left: auto; display: flex; flex-direction: column; align-items: flex-end; gap: 6px; }
.annual-note small { color: #a1aca6; font-size: 11px; }
.chart-card { padding: 26px 28px 20px; }
.chart-heading { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 14px; }
.chart-title { display: flex; align-items: baseline; flex-wrap: wrap; gap: 10px; }
.chart-heading h2 { color: #40524b; font-size: 20px; font-weight: 600; }
.chart-unit { color: #9ba6a0; font-size: 11px; }
.time-scale { flex-shrink: 0; }
.stats-chart { width: 100%; height: 420px; }
.zoom-hint { margin: -2px 4px 6px; color: #9ba6a0; font-size: 11px; text-align: right; }
.stats-empty { height: 320px; display: grid; place-items: center; color: #9ba6a0; font-size: 13px; }
.chart-loading { height: 390px; padding: 70px 30px; }
.stats-footnote { display: flex; align-items: center; justify-content: center; gap: 6px; margin-top: 18px; color: #9ca7a1; font-size: 11px; }
@media (max-width: 680px) {
  .annual-summary { gap: 14px; padding: 20px; }
  .annual-icon { width: 46px; height: 46px; border-radius: 15px; }
  .annual-note { display: flex; max-width: 104px; gap: 0; }
  .annual-note small:first-child { display: none; }
  .annual-note small { font-size: 10px; line-height: 1.5; }
  .annual-summary strong { font-size: 32px; }
  .chart-card { padding: 20px 10px 12px; }
  .chart-heading { padding: 0 10px; }
  .stats-chart { height: 320px; }
  .zoom-hint { margin: 2px 42px 6px 10px; text-align: left; line-height: 1.6; }
  .stats-footnote { align-items: flex-start; padding: 0 10px; text-align: center; line-height: 1.7; }
}
</style>
