<script setup>
import { onMounted, ref } from 'vue'
import { discover, getGenres } from '../api/subjects'
import { displayName, scoreText } from '../utils/format'

const props = defineProps({ title: String, hint: String, daily: Boolean, categories: Boolean })
defineEmits(['open'])
const tags = ref([])
const selected = ref('')
const items = ref([])
const loading = ref(true)
const failed = ref(false)
let sequence = 0

async function load() {
  const current = ++sequence
  loading.value = true
  failed.value = false
  try {
    if (props.categories && !tags.value.length) {
      tags.value = await getGenres()
      selected.value = tags.value[0]
    }
    const rows = await discover({ tag: selected.value || undefined, daily: props.daily })
    if (current === sequence) items.value = Array.isArray(rows) ? rows : []
  } catch {
    if (current === sequence) failed.value = true
  } finally {
    if (current === sequence) loading.value = false
  }
}
onMounted(load)
function chooseTag(tag) {
  if (selected.value === tag) return
  selected.value = tag
  load()
}
</script>

<template>
  <section class="soft-card board" :class="{ wide: categories }" :aria-label="title" :aria-busy="loading">
    <header><h2>{{ title }}</h2><small>{{ hint }}</small></header>
    <div v-if="categories" class="tags">
      <button v-for="tag in tags" :key="tag" :aria-pressed="selected === tag" @click="chooseTag(tag)">{{ tag }}</button>
    </div>
    <el-skeleton v-if="loading" :rows="4" animated />
    <div v-else-if="failed || !items.length" class="notice">
      {{ failed ? '暂时无法连接 Bangumi' : '暂无可用数据' }}
      <button @click="load">重试</button>
    </div>
    <div v-else class="list">
      <button v-for="(item,i) in items" :key="item.bgmSubjectId" class="row" :title="displayName(item)" @click="$emit('open',item.bgmSubjectId)">
        <b v-if="!daily">{{ String(i+1).padStart(2,'0') }}</b>
        <img v-if="item.coverUrl" :src="item.coverUrl" loading="lazy" referrerpolicy="no-referrer" alt="" @error="$event.target.hidden=true">
        <span>{{ displayName(item) }}</span>
        <small v-if="item.ratingScore" :aria-label="'评分 ' + item.ratingScore">{{ scoreText(item.ratingScore) }}</small>
      </button>
    </div>
  </section>
</template>

<style scoped>
.board { padding:22px; min-width:0 }
header,.row,.tags { display:flex; align-items:center; gap:8px }
header { justify-content:space-between; margin-bottom:14px; flex-wrap:wrap }
h2 { font-size:18px }
small,.notice { font-size:12px; color:var(--muted) }
.notice { padding:32px 0; text-align:center }
button { font:inherit; cursor:pointer; border:0; background:none; color:var(--accent-deep); border-radius:9px }
.tags { flex-wrap:wrap; margin-bottom:10px; gap:4px }
.tags button,.notice button { padding:5px 9px; font-size:12px }
button:hover { background:var(--accent-soft) }
button[aria-pressed=true] { background:var(--accent-deep); color:white }
.list { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); column-gap:12px; max-height:270px; overflow-y:auto }
.row { text-align:left; padding:6px 4px; color:var(--ink); height:54px; font-size:13px; min-width:0 }
.row span { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; flex:1 }
.row b { font-size:12px; color:#829b92; font-variant-numeric:tabular-nums }
.row:nth-child(-n+3) b { color:#c67452 }
img { width:30px; height:42px; object-fit:cover; border-radius:5px; background:var(--accent-soft) }
@media(max-width:980px) and (min-width:761px), (max-width:520px) { .list { grid-template-columns:1fr } }
@media(min-width:761px) {
  .wide .list { grid-template-columns:repeat(2,minmax(0,1fr)); column-gap:32px }
  .wide .tags { display:grid; grid-template-columns:repeat(8, minmax(0, 1fr)); gap:8px; margin-bottom:16px }
  .wide .tags button { font-size:14px; padding:6px 2px }
}
</style>
