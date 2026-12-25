'use strict'

const path = require('node:path')
const { _electron: electron, expect } = require('@playwright/test')
const { ensureServices, stopServices } = require('./services.cjs')

async function run() {
  const executablePath = process.env.PRIVATEBGM_EXE
    ? path.resolve(process.env.PRIVATEBGM_EXE)
    : undefined
  await ensureServices({
    frontendUrl: 'http://127.0.0.1:5173',
    backendUrl: 'http://127.0.0.1:8081/api/footprints?page=1&size=1',
  })
  const launchEnvironment = {
    ...process.env,
    PRIVATEBGM_URL: 'http://127.0.0.1:5173',
    PRIVATEBGM_MANAGE_SERVICES: '0',
  }
  delete launchEnvironment.ELECTRON_RUN_AS_NODE
  const electronApp = await electron.launch({
    executablePath,
    args: executablePath ? [] : ['.'],
    cwd: __dirname,
    env: launchEnvironment,
    timeout: 30000,
  }).catch(async (error) => {
    await stopServices()
    throw error
  })

  try {
    const window = await electronApp.firstWindow()
    await window.route('http://127.0.0.1:5173/api/**', async (route) => {
      const pathname = new URL(route.request().url()).pathname
      const data = pathname === '/api/subjects/season'
        ? {
            year: 2026,
            quarter: 4,
            offline: false,
            records: [{
              bgmSubjectId: 1001,
              name: 'Desktop Test',
              nameCn: '桌面窗口测试',
              coverUrl: '',
              airDate: '2026-10-01',
              ratingScore: 8.8,
              footprintId: null,
              status: null,
            }],
          }
        : { total: 0, collect: 0, onHold: 0 }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ code: 0, message: 'success', data }),
      })
    })
    await window.reload()
    await expect(window.getByText('桌面窗口测试', { exact: true })).toBeVisible()
    await expect(window).toHaveTitle(/PrivateBGM$/)
    await window.locator('.quarter-select').click()
    await expect(window.getByRole('option')).toHaveText(['春季', '夏季', '秋季', '冬季'])
    await window.keyboard.press('Escape')

    const windowState = await electronApp.evaluate(({ BrowserWindow }) => {
      const current = BrowserWindow.getAllWindows()[0]
      return {
        title: current.getTitle(),
        visible: current.isVisible(),
        minimizable: current.isMinimizable(),
        maximizable: current.isMaximizable(),
        nodeIntegration: current.webContents.getLastWebPreferences().nodeIntegration,
      }
    })
    expect(windowState).toEqual({
      title: 'PrivateBGM',
      visible: true,
      minimizable: true,
      maximizable: true,
      nodeIntegration: false,
    })
    const exposedNode = await window.evaluate(() => ({
      require: typeof window.require,
      process: typeof window.process,
    }))
    expect(exposedNode).toEqual({ require: 'undefined', process: 'undefined' })

    const screenshot = path.join(__dirname, 'test-results', executablePath ? 'packaged-window.png' : 'development-window.png')
    await window.screenshot({ path: screenshot, fullPage: true })
    console.log(JSON.stringify({ ok: true, packaged: Boolean(executablePath), windowState, screenshot }, null, 2))
  } finally {
    await electronApp.close()
    await stopServices()
  }
}

run().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
