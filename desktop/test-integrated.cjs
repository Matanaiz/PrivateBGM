'use strict'

const path = require('node:path')
const { _electron: electron, expect } = require('@playwright/test')
const { isUrlReady } = require('./services.cjs')

const frontendUrl = 'http://127.0.0.1:5273'
const backendApi = 'http://127.0.0.1:8181/api/footprints?page=1&size=1'

async function waitUntilStopped(url) {
  await expect.poll(() => isUrlReady(url), { timeout: 15000 }).toBe(false)
}

async function run() {
  if (await isUrlReady(frontendUrl) || await isUrlReady(backendApi)) {
    throw new Error('测试端口 5273 或 8181 已被占用，为避免影响其他服务，测试已取消。')
  }

  const executablePath = process.env.PRIVATEBGM_EXE
    ? path.resolve(process.env.PRIVATEBGM_EXE)
    : undefined
  const portableOnly = Boolean(executablePath && process.env.PRIVATEBGM_PORTABLE === '1')
  const launchEnvironment = {
    ...process.env,
    ...(portableOnly ? {} : { PRIVATEBGM_PROJECT_ROOT: path.resolve(__dirname, '..') }),
    PRIVATEBGM_URL: frontendUrl,
    PRIVATEBGM_BACKEND_URL: backendApi,
    PRIVATEBGM_MANAGE_SERVICES: '1',
    SERVER_PORT: '8181',
  }
  delete launchEnvironment.ELECTRON_RUN_AS_NODE
  if (portableOnly) delete launchEnvironment.PRIVATEBGM_PROJECT_ROOT
  const electronApp = await electron.launch({
    executablePath,
    args: executablePath ? [] : ['.'],
    cwd: executablePath ? path.dirname(executablePath) : __dirname,
    env: launchEnvironment,
    timeout: 120000,
  })

  let started = false
  try {
    const window = await electronApp.firstWindow()
    started = true
    const startupImage = window.locator('#spinner img')
    await expect(startupImage).toBeVisible({ timeout: 10000 })
    await expect.poll(() => startupImage.evaluate((image) => image.currentSrc.endsWith('loading.gif'))).toBe(true)
    const startupProgress = window.getByRole('progressbar', { name: '启动进度' })
    await expect(startupProgress).toBeVisible()
    await expect(window.getByText('首次启动需要一些时间。')).toHaveCount(0)
    await expect(window.locator('#message')).toBeHidden()
    const initialProgress = Number(await startupProgress.getAttribute('aria-valuenow'))
    await expect.poll(async () => Number(await startupProgress.getAttribute('aria-valuenow'))).toBeGreaterThan(initialProgress)
    expect(Number(await startupProgress.getAttribute('aria-valuenow'))).toBeLessThanOrEqual(99)
    await window.screenshot({ path: path.join(__dirname, 'test-results', 'integrated-loading.png') })
    await expect(window).toHaveURL(/127\.0\.0\.1:5273/, { timeout: 120000 })
    await expect(window).toHaveTitle(/PrivateBGM$/)
    await window.getByRole('link', { name: '我的足迹', exact: true }).click()
    await expect(window.getByText('全部足迹')).toBeVisible({ timeout: 15000 })

    const response = await fetch('http://127.0.0.1:5273/api/footprints?page=1&size=1')
    expect(response.status).toBe(200)
    const payload = await response.json()
    expect(payload.code).toBe(0)
    expect(Number.isInteger(payload.data.total)).toBe(true)
    console.log(JSON.stringify({
      ok: true,
      packaged: Boolean(executablePath),
      portableOnly,
      frontendUrl,
      backendApi,
      existingFootprints: payload.data.total,
    }, null, 2))
  } catch (error) {
    const window = await electronApp.firstWindow().catch(() => null)
    if (window) {
      const body = await window.locator('body').innerText().catch(() => '')
      if (body.trim()) console.error(`WINDOW_STATUS:\n${body}`)
      await window.screenshot({ path: path.join(__dirname, 'test-results', 'integrated-failure.png') }).catch(() => {})
    }
    throw error
  } finally {
    if (started) await electronApp.close()
    else await electronApp.close().catch(() => {})
  }

  await waitUntilStopped(frontendUrl)
  await waitUntilStopped(backendApi)
  console.log('OWNED_SERVICES_STOPPED')
}

run().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
