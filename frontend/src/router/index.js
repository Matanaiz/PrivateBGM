import { createRouter, createWebHistory } from 'vue-router'

const HomeView = () => import('../views/HomeView.vue')
const SearchView = () => import('../views/SearchView.vue')
const FootprintsView = () => import('../views/FootprintsView.vue')
const StatsView = () => import('../views/StatsView.vue')
const DaimaoView = () => import('../views/DaimaoView.vue')

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'home', component: HomeView, meta: { title: '当季动画' } },
    { path: '/search', name: 'search', component: SearchView, meta: { title: '搜索番剧' } },
    { path: '/footprints', name: 'footprints', component: FootprintsView, meta: { title: '我的足迹' } },
    { path: '/stats', name: 'stats', component: StatsView, meta: { title: '年度统计' } },
    { path: '/daimao', name: 'daimao', component: DaimaoView, meta: { title: '呆猫' } },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
  scrollBehavior: () => ({ top: 0 }),
})

router.afterEach((to) => {
  document.title = `${to.meta.title || '番剧记录'} · PrivateBGM`
})

export default router
