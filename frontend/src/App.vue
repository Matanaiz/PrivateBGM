<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { Bottom, ChatDotRound, Collection, DataAnalysis, House, Search, Top } from '@element-plus/icons-vue'

const navigation = [
  { to: '/', label: '主页', icon: House },
  { to: '/search', label: '搜索', icon: Search },
  { to: '/footprints', label: '我的足迹', icon: Collection },
  { to: '/stats', label: '统计', icon: DataAnalysis },
  { to: '/daimao', label: '呆猫', icon: ChatDotRound },
]

const showBackToTop = ref(false)
const showBackToBottom = ref(false)
let bodyResizeObserver

function updateScrollButtons() {
  const root = document.documentElement
  showBackToTop.value = window.scrollY > 360
  showBackToBottom.value = root.scrollHeight > window.innerHeight + 80
    && window.scrollY + window.innerHeight < root.scrollHeight - 80
}

function preferredScrollBehavior() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
}

function scrollToTop() {
  window.scrollTo({ top: 0, behavior: preferredScrollBehavior() })
}

function scrollToBottom() {
  window.scrollTo({ top: document.documentElement.scrollHeight, behavior: preferredScrollBehavior() })
}

onMounted(() => {
  updateScrollButtons()
  window.addEventListener('scroll', updateScrollButtons, { passive: true })
  window.addEventListener('resize', updateScrollButtons)
  bodyResizeObserver = new ResizeObserver(updateScrollButtons)
  bodyResizeObserver.observe(document.body)
})

onBeforeUnmount(() => {
  window.removeEventListener('scroll', updateScrollButtons)
  window.removeEventListener('resize', updateScrollButtons)
  bodyResizeObserver?.disconnect()
})
</script>

<template>
  <div class="app-shell">
    <header class="site-header">
      <div class="header-inner">
        <RouterLink to="/" class="brand" aria-label="PrivateBGM 首页">
          <img class="brand-mark" src="/media/app-icon.jpg" alt="" width="34" height="34" />
          <span class="brand-name">Private<span>BGM</span></span>
        </RouterLink>

        <nav class="main-nav" aria-label="主导航">
          <RouterLink
            v-for="item in navigation"
            :key="item.to"
            :to="item.to"
            class="nav-link"
            :class="{ 'is-active': item.to === '/' ? $route.path === '/' : $route.path.startsWith(item.to) }"
          >
            <el-icon :size="17"><component :is="item.icon" /></el-icon>
            <span>{{ item.label }}</span>
          </RouterLink>
        </nav>
      </div>
    </header>

    <main class="page-container">
      <RouterView v-slot="{ Component }">
        <Transition name="page-fade" mode="out-in">
          <component :is="Component" />
        </Transition>
      </RouterView>
    </main>

    <footer class="site-footer">
      <span>PrivateBGM</span>
      <span>番剧资料来源：番组计划</span>
    </footer>

    <div class="scroll-shortcuts">
      <Transition name="scroll-shortcut">
        <button
          v-if="showBackToTop"
          type="button"
          class="scroll-shortcut"
          aria-label="返回顶部"
          title="返回顶部"
          @click="scrollToTop"
        >
          <el-icon :size="21"><Top /></el-icon>
        </button>
      </Transition>
      <Transition name="scroll-shortcut">
        <button
          v-if="showBackToBottom"
          type="button"
          class="scroll-shortcut"
          aria-label="返回底部"
          title="返回底部"
          @click="scrollToBottom"
        >
          <el-icon :size="21"><Bottom /></el-icon>
        </button>
      </Transition>
    </div>
  </div>
</template>
