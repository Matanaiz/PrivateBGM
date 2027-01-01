import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { expect, test } from '@playwright/test'

const subject = {
  bgmSubjectId: 1001,
  name: 'Test Anime',
  nameCn: '测试动画',
  coverUrl: '',
  airDate: '2026-10-01',
  epsCount: 0,
  ratingScore: 8.8,
  footprintId: null,
  status: null,
}

const genres = ['恋爱','校园','战斗','奇幻','治愈','科幻','冒险','悬疑','日常','搞笑','热血','推理','音乐','运动','机战','异世界']

function response(data) {
  return { code: 0, message: 'success', data }
}

async function mockApi(page, { offline = false, withFootprint = false, unrated = false, longTitle = false } = {}) {
  let footprint = withFootprint ? {
    id: 7,
    subject: longTitle ? { ...subject, nameCn: '被放逐的作弊赋予魔术师享受随心所欲的第二人生。' } : subject,
    status: 'COLLECT',
    rating: unrated ? null : 8.5,
    fivePlus: false,
    comment: '测试短评',
    ratedAt: unrated ? null : '2026-11-30T20:00:00',
    isPublic: true,
    startedAt: '2026-11-30',
    finishedAt: '2026-11-30',
    createdAt: '2026-11-30T20:00:00',
    updatedAt: '2026-11-30T20:00:00',
  } : null
  await page.route('http://127.0.0.1:5173/api/**', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const path = url.pathname
    const method = request.method()
    let data = null

    if (path === '/api/subjects/genres') {
      data = genres
    } else if (path === '/api/subjects/season') {
      data = { year: 2026, quarter: 4, offline, records: [{ ...subject, status: footprint?.status || null, footprintId: footprint?.id || null }] }
    } else if (path === '/api/subjects/search') {
      data = { records: [subject], total: 1, page: 1, size: 18, offline }
    } else if (path === '/api/subjects/1001') {
      data = { ...subject, summary: '一段用于验证详情弹窗的温柔故事。', offline, footprintId: footprint?.id || null, status: footprint?.status || null }
    } else if (path === '/api/footprints/overview') {
      data = { total: footprint ? 1 : 0, collect: footprint?.status === 'COLLECT' ? 1 : 0, onHold: footprint?.status === 'ON_HOLD' ? 1 : 0 }
    } else if (path === '/api/footprints' && method === 'GET') {
      const keyword = (url.searchParams.get('keyword') || '').toLowerCase()
      const matches = Boolean(footprint
        && (!keyword || [footprint.subject.name, footprint.subject.nameCn].some((name) => name.toLowerCase().includes(keyword)))
        && (!url.searchParams.get('status') || footprint.status === url.searchParams.get('status'))
        && (!url.searchParams.has('rating') || footprint.rating === Number(url.searchParams.get('rating')))
        && (url.searchParams.get('fivePlus') !== 'true' || footprint.fivePlus)
        && (url.searchParams.get('unrated') !== 'true' || footprint.rating === null))
      data = { records: matches ? [footprint] : [], total: matches ? 1 : 0, page: 1, size: 12 }
    } else if (path === '/api/footprints' && method === 'POST') {
      const payload = request.postDataJSON()
      footprint = {
        id: 7,
        subject,
        status: payload.status,
        rating: payload.rating,
        fivePlus: payload.fivePlus,
        comment: payload.comment,
        ratedAt: null,
        isPublic: true,
        startedAt: '2026-11-30',
        finishedAt: payload.status === 'COLLECT' ? '2026-11-30' : null,
        createdAt: '2026-11-30T20:00:00',
        updatedAt: '2026-11-30T20:00:00',
      }
      data = footprint
    } else if (path === '/api/footprints/7' && method === 'PUT') {
      footprint = { ...footprint, ...request.postDataJSON(), updatedAt: '2026-11-30T20:01:00' }
      data = footprint
    } else if (path === '/api/stats/summary') {
      const quarters = Array.from({ length: 60 }, (_, index) => ({
        quarter: `${2012 + Math.floor(index / 4)}-Q${(index % 4) + 1}`,
        count: (index % 3) + 1,
      }))
      const knownTotal = quarters.reduce((total, item) => total + item.count, 0)
      data = { total: knownTotal + 2, quarters, unknownCount: 2 }
    }
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(response(data)) })
  })
}

test('访客可以浏览、搜索、加入和编辑足迹并查看图表', async ({ page }) => {
  const runtimeErrors = []
  page.on('pageerror', (error) => {
    runtimeErrors.push(error.message)
    console.error('PAGE RUNTIME ERROR:', error.message)
  })
  page.on('console', (message) => {
    if (message.type() === 'error') console.error('BROWSER CONSOLE:', message.text())
  })
  page.on('requestfailed', (request) => console.error('REQUEST FAILED:', request.url(), request.failure()?.errorText))
  await mockApi(page)
  await page.goto('/')

  const now = new Date()
  const expectedSeason = `${now.getFullYear()} 年 · ${'春夏秋冬'[Math.floor(now.getMonth() / 3)]}季新番`
  await expect(page.getByRole('heading', { name: expectedSeason })).toBeVisible()
  await expect(page.getByText('测试动画', { exact: true })).toBeVisible()
  await page.screenshot({ path: 'test-results/home-desktop.png', fullPage: true })

  await page.getByRole('button', { name: '查看 测试动画 详情' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText('一段用于验证详情弹窗的温柔故事。')).toBeVisible()
  await expect(dialog.getByText('章节列表')).toHaveCount(0)
  await dialog.locator('.el-radio-button').filter({ hasText: '看完' }).click()
  await expect(dialog.getByRole('radio', { name: '看完', exact: true })).toBeChecked()
  await dialog.locator('.el-rate__item').nth(4).hover({ position: { x: 20, y: 10 } })
  await dialog.locator('.el-rate__item').nth(4).click({ position: { x: 20, y: 10 } })
  await expect(dialog.locator('.rating-number')).toHaveText('5 星')
  await dialog.getByRole('button', { name: '5+', exact: true }).click()
  await expect(dialog.getByRole('button', { name: '5+', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await dialog.getByPlaceholder('短评（可选）').fill('添加前短评')
  await page.screenshot({ path: 'test-results/search-add-editor.png', fullPage: true })
  const createRequest = page.waitForRequest((request) => new URL(request.url()).pathname === '/api/footprints' && request.method() === 'POST')
  await dialog.getByRole('button', { name: '保存到足迹' }).click()
  expect((await createRequest).postDataJSON()).toMatchObject({
    status: 'COLLECT', rating: 10, fivePlus: true, comment: '添加前短评',
  })
  await expect(dialog.getByText('已在足迹中 · 看完')).toBeVisible()
  await page.keyboard.press('Escape')

  await page.getByRole('link', { name: '搜索', exact: true }).click()
  await page.getByRole('searchbox', { name: '搜索番剧名称' }).fill('测试')
  await expect(page.getByText('找到 1 条相关结果')).toBeVisible()
  await expect(page.getByText('测试动画', { exact: true })).toBeVisible()

  await page.getByRole('link', { name: '我的足迹', exact: true }).click()
  await expect(page.getByText('全部足迹')).toBeVisible()
  await expect(page.getByText('测试动画', { exact: true })).toBeVisible()
  await expect(page.getByText('观看进度')).toHaveCount(0)
  const fivePlusCard = page.locator('.footprint-card.is-five-plus')
  await expect(fivePlusCard).toHaveCount(1)
  await expect(fivePlusCard).toHaveCSS('border-top-color', 'rgb(233, 133, 145)')
  await expect(fivePlusCard.getByText('特别推荐')).toHaveCount(0)
  await expect(fivePlusCard.locator('.five-plus-seal')).toHaveCount(0)
  await page.screenshot({ path: 'test-results/footprint-five-plus.png', fullPage: true })
  const saveButton = page.getByRole('button', { name: '保存修改' })
  await expect(saveButton).toBeDisabled()
  await page.getByPlaceholder('短评').fill('浏览器测试短评')
  await expect(saveButton).toBeEnabled()
  await saveButton.click()
  await expect(page.getByText('足迹已保存')).toBeVisible()
  await expect(saveButton).toBeDisabled()

  await page.getByRole('link', { name: '统计', exact: true }).click()
  await expect(page.getByText('番剧数量')).toBeVisible()
  await expect(page.locator('canvas')).toBeVisible()
  await page.screenshot({ path: 'test-results/stats-desktop.png', fullPage: true })
  expect(runtimeErrors).toEqual([])
})

test('未评分足迹初始禁用保存修改，编辑后才启用', async ({ page }) => {
  await mockApi(page, { withFootprint: true, unrated: true })
  await page.goto('/footprints')
  await expect(page.locator('.rating-number')).toHaveText('未评分')
  const saveButton = page.getByRole('button', { name: '保存修改' })
  await expect(saveButton).toBeDisabled()
  await page.getByPlaceholder('短评').fill('修改未评分足迹')
  await expect(saveButton).toBeEnabled()
})

test('长标题不会挤压或错位删除按钮', async ({ page }) => {
  await mockApi(page, { withFootprint: true, longTitle: true })
  await page.goto('/footprints')
  const card = page.locator('.footprint-card')
  await expect(card).toBeVisible()

  async function expectDeleteAligned() {
    const cardBox = await card.boundingBox()
    const titleBox = await card.locator('.title-button').boundingBox()
    const deleteBox = await card.getByRole('button', { name: '删除足迹' }).boundingBox()
    expect(deleteBox.x + deleteBox.width).toBeLessThanOrEqual(cardBox.x + cardBox.width - 8)
    expect(deleteBox.x).toBeGreaterThan(titleBox.x)
    expect(Math.abs(deleteBox.y - titleBox.y)).toBeLessThanOrEqual(4)
    expect(await card.locator('.footprint-heading').evaluate(
      (element) => element.scrollWidth <= element.clientWidth + 1,
    )).toBe(true)
  }

  await expectDeleteAligned()
  await page.screenshot({
    path: 'test-results/footprint-long-title-delete.png',
    fullPage: true,
  })

  await page.setViewportSize({ width: 375, height: 812 })
  await expectDeleteAligned()
  await page.screenshot({
    path: 'test-results/footprint-long-title-delete-mobile.png',
    fullPage: true,
  })
})

test('足迹可按名称搜索并叠加状态筛选', async ({ page }) => {
  await mockApi(page, { withFootprint: true })
  await page.goto('/footprints')
  const search = page.getByPlaceholder('搜索足迹中的番剧')
  await expect(search).toBeVisible()
  await expect(page.getByText('测试动画', { exact: true })).toBeVisible()

  const noMatchRequest = page.waitForRequest((request) => {
    const url = new URL(request.url())
    return url.pathname === '/api/footprints' && url.searchParams.get('keyword') === '不存在'
  })
  await search.fill('不存在')
  await noMatchRequest
  await expect(page.getByRole('heading', { name: '没有符合条件的足迹' })).toBeVisible()

  const matchRequest = page.waitForRequest((request) => {
    const url = new URL(request.url())
    return url.pathname === '/api/footprints' && url.searchParams.get('keyword') === '测试'
  })
  await search.fill('测试')
  await matchRequest
  await expect(page.getByText('测试动画', { exact: true })).toBeVisible()
  await page.screenshot({ path: 'test-results/footprints-search.png', fullPage: true })

  const combinedRequest = page.waitForRequest((request) => {
    const url = new URL(request.url())
    return url.pathname === '/api/footprints' && url.searchParams.get('keyword') === '测试'
      && url.searchParams.get('status') === 'ON_HOLD'
  })
  await page.getByRole('tab', { name: '搁置', exact: true }).click()
  await combinedRequest
  await expect(page.getByRole('heading', { name: '没有符合条件的足迹' })).toBeVisible()
})

test('足迹概览卡可切换全部、看完和搁置列表', async ({ page }) => {
  await mockApi(page, { withFootprint: true })
  await page.goto('/footprints')
  await expect(page.getByText('测试动画', { exact: true })).toBeVisible()

  const holdRequest = page.waitForRequest((request) => {
    const url = new URL(request.url())
    return url.pathname === '/api/footprints' && url.searchParams.get('status') === 'ON_HOLD'
  })
  await page.getByRole('button', { name: '查看暂时搁置的足迹' }).click()
  await holdRequest
  await expect(page.getByRole('tab', { name: '搁置', exact: true })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByRole('button', { name: '查看暂时搁置的足迹' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('heading', { name: '没有符合条件的足迹' })).toBeVisible()

  const collectRequest = page.waitForRequest((request) => {
    const url = new URL(request.url())
    return url.pathname === '/api/footprints' && url.searchParams.get('status') === 'COLLECT'
  })
  await page.getByRole('button', { name: '查看已经看完的足迹' }).click()
  await collectRequest
  await expect(page.getByText('测试动画', { exact: true })).toBeVisible()

  const allRequest = page.waitForRequest((request) => {
    const url = new URL(request.url())
    return url.pathname === '/api/footprints' && !url.searchParams.has('status')
  })
  await page.getByRole('button', { name: '查看全部足迹' }).click()
  await allRequest
  await expect(page.getByRole('tab', { name: '全部', exact: true })).toHaveAttribute('aria-selected', 'true')
  await page.screenshot({ path: 'test-results/footprints-overview-interactive.png', fullPage: true })
})

test('离线季度、搜索和详情都明确提示本地资料', async ({ page }) => {
  await mockApi(page, { offline: true })
  await page.goto('/')
  await expect(page.getByText('离线数据：来自本地缓存／快照，资料可能不是最新。')).toBeVisible()

  await page.getByRole('link', { name: '搜索', exact: true }).click()
  await page.getByRole('searchbox', { name: '搜索番剧名称' }).fill('测试')
  await expect(page.getByText('找到 1 条相关结果')).toBeVisible()
  await expect(page.getByText('离线数据：来自本地缓存／快照，资料可能不是最新。')).toBeVisible()

  await page.getByRole('button', { name: '查看 测试动画 详情' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText('离线数据：来自本地缓存／快照，资料可能不是最新。')).toBeVisible()
  await expect(dialog.getByText('数据来源：本地缓存／快照（原始资料来自番组计划）')).toBeVisible()
  await dialog.getByRole('button', { name: '保存到足迹' }).click()
  await expect(dialog.getByText('已在足迹中 · 搁置')).toBeVisible()
})

test('足迹默认按播出时间排序，并支持评分筛选、卡片动效和手机布局', async ({ page }) => {
  await mockApi(page, { withFootprint: true })
  const defaultSortRequest = page.waitForRequest((request) => {
    const url = new URL(request.url())
    return url.pathname === '/api/footprints' && url.searchParams.get('sort') === 'AIR_DATE' && url.searchParams.get('order') === 'desc'
  })
  await page.goto('/footprints')
  await defaultSortRequest
  await expect(page.getByText('测试动画', { exact: true })).toBeVisible()
  await expect(page.locator('.sort-select')).toContainText('按播出时间')
  await page.locator('.sort-select').click()
  await expect(page.getByRole('option', { name: '按完成时间', exact: true })).toHaveCount(0)
  await page.keyboard.press('Escape')

  const card = page.locator('.footprint-card')
  await expect(card.locator('.finished-date')).toHaveCount(0)
  await card.hover()
  await expect(card).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, -3)')

  async function selectRating(label) {
    await page.locator('.rating-filter').click()
    await page.getByRole('option', { name: label, exact: true }).click()
  }

  await expect(page.locator('.rating-number')).toHaveText('3.5 星')
  await selectRating('3.5')
  await expect(page.getByText('测试动画', { exact: true })).toBeVisible()
  await selectRating('5')
  await expect(page.getByRole('heading', { name: '没有符合条件的足迹' })).toBeVisible()
  await expect(page.getByText('测试动画', { exact: true })).toHaveCount(0)
  await selectRating('全部')
  await expect(page.getByText('测试动画', { exact: true })).toBeVisible()
  await expect(page.locator('.el-select-dropdown:visible')).toHaveCount(0)
  await expect(page.locator('.rating-filter')).toContainText('全部')
  await page.locator('.rating-filter').click()
  await expect(page.getByRole('option', { name: '5+', exact: true })).toBeVisible()
  await expect(page.getByRole('option', { name: '未评分', exact: true })).toHaveCount(0)
  await page.keyboard.press('Escape')

  const ratingAscRequest = page.waitForRequest((request) => {
    const url = new URL(request.url())
    return url.pathname === '/api/footprints' && url.searchParams.get('sort') === 'RATING' && url.searchParams.get('order') === 'asc'
  })
  await page.locator('.sort-select').click()
  await page.getByRole('option', { name: '评分升序', exact: true }).click()
  await ratingAscRequest

  const createdAtRequest = page.waitForRequest((request) => {
    const url = new URL(request.url())
    return url.pathname === '/api/footprints' && url.searchParams.get('sort') === 'CREATED_AT' && url.searchParams.get('order') === 'desc'
  })
  await page.locator('.sort-select').click()
  await page.getByRole('option', { name: '按添加时间', exact: true }).click()
  await createdAtRequest
  await expect(page.locator('.el-select-dropdown:visible')).toHaveCount(0)
  await page.screenshot({ path: 'test-results/footprints-desktop.png', fullPage: true })

  await page.setViewportSize({ width: 375, height: 812 })
  const dimensions = await page.evaluate(() => ({ width: document.documentElement.scrollWidth, viewport: window.innerWidth }))
  expect(dimensions.width).toBeLessThanOrEqual(dimensions.viewport + 1)
  await page.screenshot({ path: 'test-results/footprints-mobile.png', fullPage: true })
})

test('手机首屏无横向溢出且主要导航可用', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await mockApi(page)
  await page.goto('/')
  await expect(page.getByText('测试动画', { exact: true })).toBeVisible()
  const dimensions = await page.evaluate(() => ({ width: document.documentElement.scrollWidth, viewport: window.innerWidth }))
  expect(dimensions.width).toBeLessThanOrEqual(dimensions.viewport + 1)
  await page.screenshot({ path: 'test-results/home-mobile.png', fullPage: true })
  await page.getByRole('link', { name: '统计', exact: true }).click()
  await expect(page.locator('canvas')).toBeVisible()
})

test('长页面可通过悬浮按钮返回顶部或底部', async ({ page }) => {
  await mockApi(page)
  await page.goto('/')
  await expect(page.getByText('测试动画', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: '返回顶部', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: '返回底部', exact: true })).toHaveCount(0)

  await page.evaluate(() => {
    document.querySelector('.page-container').style.minHeight = '1800px'
  })
  const backToTop = page.getByRole('button', { name: '返回顶部', exact: true })
  const backToBottom = page.getByRole('button', { name: '返回底部', exact: true })
  await expect(backToBottom).toBeVisible()
  await page.screenshot({ path: 'test-results/back-to-bottom.png' })
  await backToBottom.click()
  await expect.poll(() => page.evaluate(() => window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2)).toBe(true)
  await expect(backToTop).toBeVisible()
  await expect(backToBottom).toHaveCount(0)
  await page.screenshot({ path: 'test-results/back-to-top.png' })

  await backToTop.click()
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0)
  await expect(backToTop).toHaveCount(0)
  await expect(backToBottom).toBeVisible()
})

test('搜索和条目详情显示获取信息动画', async ({ page }) => {
  await mockApi(page)
  let releaseSearch
  const searchGate = new Promise((resolve) => { releaseSearch = resolve })
  await page.route('http://127.0.0.1:5173/api/subjects/search**', async (route) => {
    await searchGate
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(response({ records: [subject], total: 1, page: 1, size: 18, offline: false })),
    })
  })
  await page.goto('/search')
  await page.getByRole('searchbox', { name: '搜索番剧名称' }).fill('测试')
  await expect(page.getByRole('status').filter({ hasText: '正在获取番剧信息' })).toBeVisible()
  const loadingImage = page.locator('.fetching .loading-visual img')
  await expect(loadingImage).toBeVisible()
  await expect.poll(() => loadingImage.evaluate((image) => image.currentSrc.endsWith('/media/loading.gif'))).toBe(true)
  const searchProgress = page.getByRole('progressbar', { name: '加载进度' })
  await expect(searchProgress).toBeVisible()
  await expect(searchProgress).toHaveAttribute('aria-valuemax', '100')
  const initialProgress = Number(await searchProgress.getAttribute('aria-valuenow'))
  await expect.poll(async () => Number(await searchProgress.getAttribute('aria-valuenow'))).toBeGreaterThan(initialProgress)
  expect(Number(await searchProgress.getAttribute('aria-valuenow'))).toBeLessThanOrEqual(99)
  await page.screenshot({ path: 'test-results/loading-gif.png', fullPage: true })
  releaseSearch()
  await expect(page.getByText('找到 1 条相关结果')).toBeVisible()
  await expect(searchProgress).toHaveCount(0)

  await page.route('http://127.0.0.1:5173/api/subjects/1001', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 600))
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(response({ ...subject, summary: '简介', offline: false })),
    })
  })
  await page.getByRole('button', { name: '查看 测试动画 详情' }).click()
  await expect(page.getByRole('status').filter({ hasText: '正在获取条目信息' })).toBeVisible()
  await expect(page.getByRole('dialog').getByText('简介')).toBeVisible()
})

test('头像图标生效且减少动态效果时使用静态加载帧', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await mockApi(page)
  await page.route('http://127.0.0.1:5173/api/subjects/search**', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 600))
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(response({ records: [subject], total: 1, page: 1, size: 18, offline: false })),
    })
  })
  await page.goto('/search')
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute('href', '/favicon.png')
  await expect(page.locator('.brand-mark')).toHaveAttribute('src', '/media/app-icon.jpg')
  await expect.poll(() => page.locator('.brand-mark').evaluate((image) => image.naturalWidth)).toBe(1080)
  await page.getByRole('searchbox', { name: '搜索番剧名称' }).fill('测试')
  const loadingImage = page.locator('.fetching .loading-visual img')
  await expect(loadingImage).toBeVisible()
  await expect(loadingImage).toHaveJSProperty('currentSrc', 'http://127.0.0.1:5173/media/loading-static.png')
})

test('主页保存到足迹后保留当前列表，不重新请求季度', async ({ page }) => {
  let seasonRequests = 0
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/api/subjects/season') seasonRequests += 1
  })
  await mockApi(page)
  await page.goto('/')
  await expect(page.getByText('测试动画', { exact: true })).toBeVisible()
  expect(seasonRequests).toBe(1)

  await page.getByRole('button', { name: '查看 测试动画 详情' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: '保存到足迹' }).click()
  await expect(dialog.getByText('已在足迹中 · 搁置')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()

  expect(seasonRequests).toBe(1)
  await expect(page.getByText('测试动画', { exact: true })).toBeVisible()
  await expect(page.locator('.fetching')).toHaveCount(0)
  await page.screenshot({ path: 'test-results/home-save-no-reload.png', fullPage: true })
})

test('主页默认按收藏人数排序并可切换 Bangumi 评分降序', async ({ page }) => {
  const seasonSorts = []
  page.on('request', (request) => {
    const url = new URL(request.url())
    if (url.pathname === '/api/subjects/season') seasonSorts.push(url.searchParams.get('sort'))
  })
  await mockApi(page)
  await page.goto('/')
  await expect(page.getByText('测试动画', { exact: true })).toBeVisible()
  await expect(page.locator('.home-sort-select')).toContainText('按热度（收藏人数）')
  expect(seasonSorts).toEqual(['heat'])

  const scoreRequest = page.waitForRequest((request) => {
    const url = new URL(request.url())
    return url.pathname === '/api/subjects/season' && url.searchParams.get('sort') === 'score'
  })
  await page.locator('.home-sort-select').click()
  await page.getByRole('option', { name: 'Bangumi 评分从高到低', exact: true }).click()
  await scoreRequest
  await expect(page.locator('.home-sort-select')).toContainText('Bangumi 评分从高到低')
  await expect(page.getByText('测试动画', { exact: true })).toBeVisible()
  expect(seasonSorts).toEqual(['heat', 'score'])
  await page.screenshot({ path: 'test-results/home-sort-score.png', fullPage: true })
})

test('首页和搜索季度可用且仅显示季节名称', async ({ page }) => {
  await mockApi(page)
  await page.goto('/')
  await expect(page.getByText('测试动画', { exact: true })).toBeVisible()
  const refreshRequest = page.waitForRequest((request) => new URL(request.url()).pathname === '/api/subjects/season')
  await page.getByRole('button', { name: '刷新当前季度', exact: true }).click()
  await refreshRequest
  await expect(page.getByText('测试动画', { exact: true })).toBeVisible()
  await page.locator('.quarter-select').click()
  await expect(page.getByRole('option')).toHaveText(['春季', '夏季', '秋季', '冬季'])
  await expect(page.getByRole('option', { name: /Q[1-4]/ })).toHaveCount(0)
  await page.keyboard.press('Escape')

  await page.getByRole('link', { name: '搜索', exact: true }).click()
  await expect(page.locator('.filter-quarter')).not.toHaveClass(/is-disabled/)
  await page.getByRole('searchbox', { name: '搜索番剧名称' }).fill('测试')
  await expect(page.getByText('找到 1 条相关结果')).toBeVisible()
  const quarterRequest = page.waitForRequest((request) => {
    const url = new URL(request.url())
    return url.pathname === '/api/subjects/search' && url.searchParams.get('quarter') === '1'
      && url.searchParams.get('year') === String(new Date().getFullYear())
  })
  await page.locator('.filter-quarter').click()
  await page.getByRole('option', { name: '春季', exact: true }).click()
  await quarterRequest
  await expect(page.locator('.filter-year')).toContainText(`${new Date().getFullYear()} 年`)
  await page.screenshot({ path: 'test-results/search-quarter-with-default-year.png', fullPage: true })

  await page.locator('.filter-quarter').click()
  await expect(page.getByRole('option')).toHaveText(['春季', '夏季', '秋季', '冬季'])
  await expect(page.getByRole('option', { name: /Q[1-4]/ })).toHaveCount(0)
})

test('播出季度统计包含全部足迹并支持滑块和手机布局', async ({ page }) => {
  await mockApi(page)
  await page.goto('/stats')
  await expect(page.getByRole('heading', { name: '番剧数量' })).toBeVisible()
  await expect(page.getByText('足迹中一共', { exact: true })).toBeVisible()
  await expect(page.locator('.annual-summary strong')).toHaveText('122')
  await expect(page.getByText('另有 2 部播出日期未知')).toBeVisible()
  await expect(page.getByText('统计「看完」和「搁置」记录，按播出季度归组，不统计评分、集数或观看时长。')).toBeVisible()
  await expect(page.getByText('拖动图表或底部滑块，左右查看其他季度')).toBeVisible()
  const canvas = page.locator('.stats-chart canvas')
  await expect(canvas).toBeVisible()
  await page.waitForTimeout(800)

  const beforeDrag = await canvas.screenshot()
  const bounds = await canvas.boundingBox()
  expect(bounds).not.toBeNull()
  const sliderY = bounds.y + bounds.height - 22
  await page.mouse.move(bounds.x + bounds.width * 0.85, sliderY)
  await page.mouse.down()
  await page.mouse.move(bounds.x + bounds.width * 0.55, sliderY, { steps: 16 })
  await page.mouse.up()
  await page.waitForTimeout(500)
  const afterDrag = await canvas.screenshot()
  expect(beforeDrag.equals(afterDrag)).toBe(false)
  await page.screenshot({ path: 'test-results/stats-air-quarters.png', fullPage: true })

  await page.locator('.time-scale .el-radio-button').filter({ hasText: '按年' }).click()
  await expect(page.getByRole('heading', { name: '番剧数量' })).toBeVisible()
  await expect(page.getByRole('radio', { name: '按年', exact: true })).toBeChecked()
  await expect(page.locator('.annual-summary strong')).toHaveText('122')
  await expect(page.getByText('统计「看完」和「搁置」记录，按播出年份归组，不统计评分、集数或观看时长。')).toBeVisible()
  await expect(page.getByText('拖动图表或底部滑块，左右查看其他年份')).toBeVisible()
  await page.waitForTimeout(800)
  const yearlyChart = await canvas.screenshot()
  expect(afterDrag.equals(yearlyChart)).toBe(false)
  await page.screenshot({ path: 'test-results/stats-air-years.png', fullPage: true })

  await page.locator('.time-scale .el-radio-button').filter({ hasText: '按季度' }).click()
  await expect(page.getByRole('heading', { name: '番剧数量' })).toBeVisible()
  await page.setViewportSize({ width: 375, height: 812 })
  await page.reload()
  await expect(page.locator('.stats-chart canvas')).toBeVisible()
  await page.waitForTimeout(800)
  const dimensions = await page.evaluate(() => ({ width: document.documentElement.scrollWidth, viewport: window.innerWidth }))
  expect(dimensions.width).toBeLessThanOrEqual(dimensions.viewport + 1)
  await page.screenshot({ path: 'test-results/stats-air-quarters-mobile.png', fullPage: true })
})

test('主页可在最近年份列表下面输入更早年份', async ({ page }) => {
  const currentYear = new Date().getFullYear()
  await mockApi(page)
  await page.goto('/')
  await page.locator('.year-select').click()
  await expect(page.getByRole('option')).toHaveText([
    ...Array.from({ length: 8 }, (_, index) => `${currentYear - index} 年`),
    '输入年份…',
  ])
  await page.getByRole('option', { name: '输入年份…', exact: true }).click()
  const prompt = page.locator('.el-message-box')
  await expect(prompt).toBeVisible()
  await prompt.locator('input').fill('2018')
  const customYearRequest = page.waitForRequest((request) => {
    const url = new URL(request.url())
    return url.pathname === '/api/subjects/season' && url.searchParams.get('year') === '2018'
  })
  await prompt.getByRole('button', { name: '查询', exact: true }).click()
  await customYearRequest
  await expect(prompt).toBeHidden()
  const customYearSeason = `2018 年 · ${'春夏秋冬'[Math.floor(new Date().getMonth() / 3)]}季新番`
  await expect(page.getByRole('heading', { name: customYearSeason })).toBeVisible()
  await expect(page.locator('.year-select')).toContainText('2018 年')
  await page.screenshot({ path: 'test-results/home-custom-year.png', fullPage: true })

  await page.locator('.year-select').click()
  await expect(page.getByRole('option', { name: '2018 年', exact: true })).toBeVisible()
  await page.getByRole('option', { name: '输入年份…', exact: true }).click()
  await prompt.locator('input').fill('18')
  await prompt.getByRole('button', { name: '查询', exact: true }).click()
  await expect(prompt.getByText('请输入四位年份')).toBeVisible()
  await prompt.getByRole('button', { name: '取消', exact: true }).click()
  await expect(page.locator('.year-select')).toContainText('2018 年')
})

test('快速切换年份时旧请求不会覆盖新结果', async ({ page }) => {
  const currentYear = new Date().getFullYear()
  const targetYear = currentYear - 1
  let releaseInitial
  const initialGate = new Promise((resolve) => { releaseInitial = resolve })
  await mockApi(page)
  await page.route('http://127.0.0.1:5173/api/subjects/season**', async (route) => {
    const selectedYear = Number(new URL(route.request().url()).searchParams.get('year'))
    if (selectedYear === currentYear) await initialGate
    await route.fulfill({
      json: response({
        year: selectedYear,
        quarter: 1,
        offline: false,
        records: [{ ...subject, bgmSubjectId: selectedYear, nameCn: `${selectedYear} 测试动画` }],
      }),
    })
  })
  const initialRequest = page.waitForRequest((request) => {
    const url = new URL(request.url())
    return url.pathname === '/api/subjects/season' && url.searchParams.get('year') === String(currentYear)
  })
  await page.goto('/')
  await initialRequest
  await page.locator('.year-select').click()
  await page.getByRole('option', { name: `${targetYear} 年`, exact: true }).click()
  await expect(page.getByText(`${targetYear} 测试动画`, { exact: true })).toBeVisible()

  const initialResponse = page.waitForResponse((response) => {
    const url = new URL(response.url())
    return url.pathname === '/api/subjects/season' && url.searchParams.get('year') === String(currentYear)
  })
  releaseInitial()
  await (await initialResponse).finished()
  await expect(page.getByText(`${currentYear} 测试动画`, { exact: true })).toHaveCount(0)
  await expect(page.getByText(`${targetYear} 测试动画`, { exact: true })).toBeVisible()
})

test('呆猫要求先取得额度，固定深度思考三秒并返回自己的答案', async ({ page }) => {
  const runtimeErrors = []
  const missingAssets = []
  page.on('pageerror', (error) => runtimeErrors.push(error.message))
  page.on('response', (response) => {
    if (response.status() === 404) missingAssets.push(response.url())
  })
  await page.clock.install({ time: new Date('2026-12-25T08:00:00+08:00') })
  await page.goto('/daimao')
  await page.clock.pauseAt(new Date('2026-12-25T08:01:00+08:00'))

  const questionInput = page.getByRole('textbox', { name: '向呆猫提问' })
  const quotaButton = page.getByRole('button', { name: '获取提问次数' })
  const sendButton = page.getByRole('button', { name: '发送问题' })
  await expect(page.getByRole('heading', { name: '呆猫', level: 1 })).toBeVisible()
  const chatShell = page.locator('.chat-shell')
  await expect(page.locator('.quota-badge')).toHaveCount(0)
  const initialShellHeight = (await chatShell.boundingBox()).height
  const quotaWarning = page.locator('.quota-insufficient')
  await expect(page.getByText('呆猫不是什么都知道，呆猫只知道呆猫知道的', { exact: true })).toBeVisible()
  await expect(page.getByText('老大，有什么事喵', { exact: true })).toBeVisible()
  await expect(quotaWarning).toHaveText('提问次数不足，回答呆猫的问题来获取提问次数。')
  await expect(quotaWarning).toHaveCSS('color', 'rgb(182, 83, 83)')
  await expect(page.locator('.cat-profile > img')).toHaveAttribute('src', '/media/daimao-thinking.gif')
  await expect(page.getByText('碳基ai', { exact: true })).toBeVisible()
  await expect(quotaButton).toBeDisabled()
  await expect(sendButton).toBeDisabled()

  const question = '你最被《芙莉莲》的哪段感情打动？'
  const answer = '与辛美尔跨越时间的感情。'
  await questionInput.fill(question)
  await expect(quotaButton).toBeEnabled()
  await quotaButton.click()
  const quizDialog = page.getByRole('dialog', { name: '呆猫向你提问', exact: true })
  await expect(quizDialog).toBeVisible()
  await expect(quizDialog.getByRole('heading', { name: '呆猫向你提问', level: 3 })).toBeVisible()
  await expect(quizDialog.locator('.cat-question blockquote')).toHaveText('我最被《芙莉莲》的哪段感情打动？')
  expect((await chatShell.boundingBox()).height).toBe(initialShellHeight)
  await expect(questionInput).toHaveValue(question)
  await page.screenshot({ path: 'test-results/daimao-question.png', fullPage: true })
  await expect(questionInput).toBeDisabled()
  const answerInput = quizDialog.getByRole('textbox', { name: '回答呆猫的问题' })
  await expect(answerInput).toHaveAttribute('placeholder', '回答呆猫的问题吧')
  const answerButton = quizDialog.getByRole('button', { name: '回答并获得次数' })
  await expect(answerButton).toBeDisabled()
  await answerInput.fill(answer)
  await page.clock.runFor(2300)
  await answerButton.click()
  await page.clock.runFor(300)

  await expect(quizDialog).toBeHidden()
  await expect(quotaWarning).toHaveCount(0)
  await expect(page.getByText('已获得次数，可以发送。', { exact: true })).toBeVisible()
  await expect(page.locator('.reaction-message img')).toHaveAttribute('src', '/media/daimao-reaction.gif')
  await expect(questionInput).toBeDisabled()
  await expect(sendButton).toBeEnabled()
  await page.screenshot({ path: 'test-results/daimao-quota.png', fullPage: true })

  await sendButton.click()
  await expect(page.locator('.message-row.is-user .message-bubble p')).toHaveText(question)
  await expect(page.locator('.thinking-panel img')).toHaveAttribute('src', '/media/daimao-thinking.gif')
  await expect(page.getByRole('heading', { name: '深度思考中', level: 3 })).toBeVisible()
  await expect(page.getByText(/本次思考时间/)).toHaveCount(0)
  await expect(quotaWarning).toBeVisible()
  await page.screenshot({ path: 'test-results/daimao-thinking.png', fullPage: true })
  const answerBubble = page.locator('.message-list .message-bubble p').getByText(`${answer}喵`, { exact: true })
  await page.clock.runFor(2999)
  await expect(page.locator('.thinking-panel')).toBeVisible()
  await expect(answerBubble).toHaveCount(0)
  await page.clock.runFor(1)

  await expect(answerBubble).toBeVisible()
  await expect(page.getByText('深度思考 3.0 秒')).toBeVisible()
  await expect(page.locator('.thinking-panel')).toHaveCount(0)
  await expect(questionInput).toBeEnabled()
  await expect(questionInput).toHaveValue('')
  expect((await chatShell.boundingBox()).height).toBeGreaterThan(initialShellHeight)
  expect(runtimeErrors).toEqual([])
  expect(missingAssets).toEqual([])

  await page.setViewportSize({ width: 375, height: 812 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true)
  await page.screenshot({ path: 'test-results/daimao-mobile.png', fullPage: true })

  const mobileShellHeight = (await chatShell.boundingBox()).height
  await questionInput.fill(`你${'动画'.repeat(300)}？`)
  await quotaButton.click()
  await page.clock.runFor(300)
  await expect(answerInput).toBeVisible()
  await expect(quizDialog.locator('.el-dialog')).toBeInViewport()
  expect((await chatShell.boundingBox()).height).toBeLessThanOrEqual(mobileShellHeight)
  await expect(page.locator('.chat-scroll')).toHaveCount(0)
  await expect(page.locator('.message-list')).toHaveCSS('overflow-y', 'visible')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true)
  await page.screenshot({ path: 'test-results/daimao-question-mobile.png', animations: 'disabled' })
  await answerInput.scrollIntoViewIfNeeded()
  await answerInput.fill('手机回答。')
  await expect(answerButton).toBeEnabled()
  await page.screenshot({ path: 'test-results/daimao-question-mobile-answer.png', animations: 'disabled' })
  await page.keyboard.press('Escape')
  await page.clock.runFor(300)
  await expect(quizDialog).toBeHidden()
  await expect(questionInput).toBeEnabled()
  await expect(quotaButton).toBeEnabled()
})

test('呆猫在减少动态效果时使用呆猫静态首帧', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/daimao')
  await page.getByRole('textbox', { name: '向呆猫提问' }).fill('呆猫今天上班吗？')
  await page.getByRole('button', { name: '获取提问次数' }).click()
  await page.getByRole('textbox', { name: '回答呆猫的问题' }).fill('上班。')
  await page.getByRole('button', { name: '回答并获得次数' }).click()
  await expect(page.locator('.cat-profile > img')).toHaveAttribute('src', '/media/daimao-thinking-static.png')
  await expect(page.locator('.reaction-message img')).toHaveAttribute('src', '/media/daimao-reaction-static.png')
  await page.getByRole('button', { name: '发送问题' }).click()
  await expect(page.locator('.thinking-panel img')).toHaveAttribute('src', '/media/daimao-thinking-static.png')
})

test('桌面启动页使用模拟进度条并最终停在 99%', async ({ page }) => {
  const startupUrl = `${pathToFileURL(path.resolve(process.cwd(), '../desktop/offline.html')).href}?loading=1`
  await page.clock.install()
  await page.goto(startupUrl)
  const progress = page.getByRole('progressbar', { name: '启动进度' })
  await expect(progress).toBeVisible()
  await expect(page.locator('#message')).toBeHidden()
  await expect(page.getByText('首次启动需要一些时间。')).toHaveCount(0)
  await page.clock.runFor(60000)
  await expect(progress).toHaveAttribute('aria-valuenow', '99')
  await expect(page.locator('#progress-number')).toHaveText('99%')
  await page.clock.runFor(150)
  await expect.poll(() => page.locator('#progress-fill').evaluate((fill) => (
    fill.getBoundingClientRect().width / fill.parentElement.getBoundingClientRect().width
  ))).toBeGreaterThan(0.98)
  await page.screenshot({ path: 'test-results/startup-loading.png', fullPage: true, animations: 'disabled' })
})

test('搜索发现、分类和本地历史', async ({ page }) => {
  await mockApi(page)
  await page.route('**/subjects/discover*', route => {
    const params = new URL(route.request().url()).searchParams
    const name = params.get('daily') === 'true' ? '今天' : params.get('tag') || '热门'
    const rows = Array.from({length:10}, (_,i) => ({...subject, bgmSubjectId:1001+i, nameCn:name+i}))
    return route.fulfill({json:response(rows)})
  })
  await page.goto('/search')
  const input = page.getByRole('searchbox')
  await expect(input).toHaveAttribute('placeholder', '输入番剧名称后自动搜索，可按年份和季度筛选。')
  await expect(page.getByRole('region',{name:'热门搜索 TOP 10'}).locator('.row')).toHaveCount(10)
  await expect(page.getByText('今天0')).toBeVisible()
  await expect(page.getByText('搜索历史')).toHaveCount(0)
  const boards = page.locator('.discovery > section')
  await expect(boards).toHaveCount(3)
  const [hot, daily, category] = await boards.evaluateAll(nodes => nodes.map(n => n.getBoundingClientRect().toJSON()))
  expect(hot.y).toBe(daily.y)
  expect(category.y).toBeGreaterThan(hot.y)
  expect(category.x).toBe(hot.x)
  expect(category.right).toBeCloseTo(daily.right, 0)
  await expect(page.locator('.tags button')).toHaveText(genres)
  await page.getByRole('button',{name:'战斗',exact:true}).click()
  await expect(page.getByText('战斗0')).toBeVisible()
  await input.fill('测试')
  await expect(page.locator('.subject-card')).toBeVisible()
  await page.reload()
  await input.click()
  await page.locator('.suggestions').getByText('测试').click()
  await expect(page.locator('.subject-card')).toBeVisible()
  await input.clear()
  await expect(page.locator('.discovery')).toBeVisible()
  await input.click()
  await page.locator('.suggestions').getByText('清空记录').click()
  await expect(page.locator('.suggestions')).toContainText('暂无搜索记录')
})

test('柱形弹窗保持地址，类型支持季度和年份', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/stats/summary', route => route.fulfill({json:response({
    genres, total:2, unknownCount:0, quarters:[{quarter:'2024-Q1',count:1},{quarter:'2024-Q3',count:1}],
    entries:[
      {id:1,title:'春季作品',quarter:'2024-Q1',genres:['冒险','校园'],status:'ON_HOLD'},
      {id:2,title:'秋季作品',quarter:'2024-Q3',genres:['冒险'],status:'COLLECT'},
    ],
  })}))
  await page.goto('/stats')
  const original = page.url()
  const canvas = page.locator('.stats-chart canvas')
  await expect(canvas).toBeVisible()
  const bounds = await canvas.boundingBox()
  const clickBar = fraction => canvas.click({position:{x:48+(bounds.width-72)*fraction,y:180}})
  const dialog = page.getByRole('dialog')
  await clickBar(0.25)
  await expect(dialog).toContainText('春季作品')
  await expect(dialog).not.toContainText('秋季作品')
  await expect(page).toHaveURL(original)
  await page.keyboard.press('Escape')
  await page.locator('.time-scale').getByText('按年').click()
  await clickBar(0.5)
  await expect(dialog.locator('li')).toHaveCount(2)
  await expect(page).toHaveURL(original)
  await page.keyboard.press('Escape')
  await expect(page.locator('.legend button')).toHaveCount(16)
  await expect(page.locator('.legend button:enabled')).toHaveCount(1)
  await expect(page.locator('.legend')).toContainText('冒险1 部')
  await page.locator('.genres select').selectOption('2024-Q1')
  await expect(page.locator('.legend')).toContainText('校园')
  await page.locator('.genres').getByText('按年').click()
  await expect(page.locator('.legend')).toContainText('冒险2 部')
  await page.locator('.legend').getByText('冒险').click()
  await expect(dialog.locator('li')).toHaveCount(2)
  await expect(page).toHaveURL(original)
})
