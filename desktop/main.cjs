'use strict'

const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { app, BrowserWindow, Menu, shell } = require('electron')
const { ensureServices, stopServices } = require('./services.cjs')

const frontendPort = process.env.PRIVATEBGM_FRONTEND_PORT || '5173'
const backendPort = process.env.SERVER_PORT || '8081'
const frontendUrl = process.env.PRIVATEBGM_URL || `http://127.0.0.1:${frontendPort}`
const backendUrl = process.env.PRIVATEBGM_BACKEND_URL
  || `http://127.0.0.1:${backendPort}/api/footprints?page=1&size=1`
const manageServices = process.env.PRIVATEBGM_MANAGE_SERVICES !== '0'
let mainWindow = null
let starting = false
let quitting = false

function openExternal(url) {
  if (url.startsWith('https://') || url.startsWith('http://')) {
    void shell.openExternal(url)
  }
}

function showStatus({ loading = false, message = '' } = {}) {
  if (!mainWindow || mainWindow.isDestroyed()) return
  const pageUrl = pathToFileURL(path.join(__dirname, 'offline.html'))
  pageUrl.searchParams.set('target', frontendUrl)
  pageUrl.searchParams.set('loading', loading ? '1' : '0')
  if (message) pageUrl.searchParams.set('message', message)
  void mainWindow.loadURL(pageUrl.toString())
}

async function loadApplication() {
  if (starting || !mainWindow || mainWindow.isDestroyed()) return
  starting = true
  if (manageServices) showStatus({ loading: true })
  try {
    if (manageServices) await ensureServices({ frontendUrl, backendUrl })
    if (mainWindow && !mainWindow.isDestroyed()) await mainWindow.loadURL(frontendUrl)
  } catch (error) {
    if (mainWindow && !mainWindow.isDestroyed()) {
      showStatus({ message: error.message || '无法连接本地服务。' })
    }
  } finally {
    starting = false
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 360,
    minHeight: 600,
    show: false,
    title: 'PrivateBGM',
    backgroundColor: '#f6f4ef',
    autoHideMenuBar: true,
    icon: path.join(__dirname, 'build', 'icon.ico'),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      devTools: !app.isPackaged,
    },
  })

  mainWindow.once('ready-to-show', () => mainWindow.show())
  mainWindow.on('page-title-updated', (event) => event.preventDefault())
  mainWindow.on('closed', () => { mainWindow = null })
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    openExternal(url)
    return { action: 'deny' }
  })
  mainWindow.webContents.on('will-navigate', (event, url) => {
    const currentUrl = mainWindow.webContents.getURL()
    if (url === frontendUrl && currentUrl.startsWith('file://')) {
      event.preventDefault()
      void loadApplication()
      return
    }
    if (url === frontendUrl || url.startsWith(`${frontendUrl}/`) || url.startsWith('file://')) return
    try {
      if (new URL(url).origin === new URL(frontendUrl).origin) return
    } catch {
      event.preventDefault()
      return
    }
    event.preventDefault()
    openExternal(url)
  })

  void loadApplication()
}

const hasSingleInstanceLock = app.requestSingleInstanceLock()
if (!hasSingleInstanceLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.focus()
  })

  app.whenReady().then(() => {
    Menu.setApplicationMenu(null)
    createWindow()
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
  })

  app.on('will-quit', (event) => {
    if (quitting || !manageServices) return
    event.preventDefault()
    quitting = true
    void stopServices().finally(() => app.exit(0))
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })
}
