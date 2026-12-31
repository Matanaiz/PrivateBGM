<script setup>
import { computed, ref, watch } from 'vue'

const props = defineProps({ entries: Array, genres: Array, pending: Boolean })
defineEmits(['show'])
const scale = ref('quarter')
const period = ref('')
const keyOf = row => row.quarter?.slice(0, scale.value === 'year' ? 4 : 7)
const periods = computed(() => [...new Set(props.entries.map(keyOf).filter(Boolean))].sort().reverse())
watch(periods, values => {
  if (!values.includes(period.value)) period.value = values[0] || ''
}, { immediate: true })
function changeScale(next) {
  const year = period.value.slice(0,4)
  scale.value = next
  period.value = periods.value.find(x => x.startsWith(year)) || ''
}
function label(value) {
  const [year, q] = value.split('-Q')
  return year + '年' + (q ? '第' + q + '季度' : '')
}
const rows = computed(() => props.entries.filter(row => keyOf(row) === period.value))
const missing = computed(() => rows.value.filter(row => !row.genres).length)
const groups = computed(() => {
  const result = new Map(props.genres.map(name => [name, []]))
  for (const row of rows.value) {
    if (!row.genres) continue
    for (const name of row.genres) result.get(name)?.push(row)
  }
  return [...result].sort((a,b) => b[1].length - a[1].length)
})
const unmatched = computed(() => rows.value.filter(row => row.genres?.length === 0).length)
const classified = computed(() => rows.value.length - missing.value - unmatched.value)
const colors = ['#548779','#e1a17d','#8c99c2','#b29ac6','#99b778','#d58b96','#79b7bb','#d8ba69','#96a99f']
function color(i) { return colors[i] || 'hsl(' + (137*i % 360) + ' 38% 58%)' }
const ring = computed(() => {
  const total = groups.value.reduce((sum,[,items]) => sum + items.length, 0)
  if (!total) return 'var(--line)'
  let offset = 0
  const stops = groups.value.map(([,items],i) => {
    const start = offset
    offset += items.length / total * 100
    return color(i) + ' ' + start + '% ' + offset + '%'
  })
  return 'conic-gradient(' + stops.join(',') + ')'
})
</script>

<template>
  <section class="genres soft-card">
    <header>
      <h2>类型统计</h2>
      <select v-if="period" v-model="period" aria-label="选择类型统计时段">
        <option v-for="key in periods" :key="key" :value="key">{{ label(key) }}</option>
      </select>
      <el-button-group>
        <el-button v-for="key in ['year','quarter']" :key="key" :type="scale === key ? 'primary' : 'default'"
          :aria-pressed="scale === key" @click="changeScale(key)">{{ key === 'year' ? '按年' : '按季度' }}</el-button>
      </el-button-group>
    </header>
    <div v-if="period && groups.length" class="distribution">
      <div class="ring" :style="{ background:ring }">
        <span><strong>{{ classified }}</strong>部已分类</span>
      </div>
      <div class="legend">
        <button v-for="([name,items],i) in groups" :key="name" :disabled="!items.length" @click="$emit('show',label(period) + ' · ' + name, items)">
          <i :style="{background:color(i)}"></i>{{ name }}<b>{{ items.length }} 部</b>
        </button>
      </div>
    </div>
    <p v-else-if="!period" class="empty">暂无带播出日期的足迹</p>
    <p v-if="missing">{{ pending ? '正在补充题材标签' : '标签暂不可用，联网后可重新进入统计页补充' }}，还有 {{ missing }} 部未分类。</p>
    <p v-if="unmatched">{{ unmatched }} 部暂无匹配的核心类型，未计入圆环。</p>
    <p v-if="period">每部番剧最多保留 3 个核心类型，标记人数须达到该番最高有效标签的 20%。点击类型查看番剧。</p>
  </section>
</template>

<style scoped>
.genres { padding:26px 28px; margin-top:22px }
header,.distribution,button { display:flex; align-items:center }
header { gap:12px; flex-wrap:wrap }
h2 { font-size:20px; font-weight:600; margin-right:auto }
select { font:inherit; font-size:14px; color:var(--ink); border:1px solid var(--line); border-radius:10px; padding:6px; background:white }
.distribution { justify-content:space-evenly; gap:32px; margin:30px auto; max-width:940px }
.ring,.ring span { display:grid; place-content:center; border-radius:50%; text-align:center }
.ring { width:200px; height:200px; flex:none }
.ring span { background:white; width:148px; height:148px; color:var(--muted); font-size:13px }
strong { font-size:32px; color:var(--ink) }
.legend { display:grid; grid-template-columns:repeat(auto-fit,minmax(145px,1fr)); gap:6px 12px; flex:1; max-width:610px; max-height:290px; overflow:auto }
.legend button { gap:9px; font-size:14px; padding:10px; color:var(--ink); cursor:pointer; border-radius:10px; border:none; background:#f6f8f5 }
.legend button:disabled { opacity:.5; cursor:default }
.legend button:not(:disabled):hover { background:var(--accent-soft) }
i { width:10px; height:10px; border-radius:50% }
b { margin-left:auto; font-size:12px; color:var(--accent-deep) }
p { font-size:12px; color:var(--muted); text-align:center; line-height:1.8 }
.empty { margin:40px 0 }
@media(max-width:680px) {
  .genres { padding:20px 14px }
  h2,.legend { width:100% }
  .distribution { flex-direction:column }
  .legend { grid-template-columns:repeat(2,minmax(0,1fr)) }
  .legend button { padding:8px; gap:4px; font-size:13px }
}
</style>
