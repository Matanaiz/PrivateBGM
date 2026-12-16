'use strict'

const fs = require('node:fs')
const http = require('node:http')
const path = require('node:path')
const { spawn } = require('node:child_process')

const ownedProcesses = []

function isProjectRoot(directory) {
  return fs.existsSync(path.join(directory, 'frontend', 'package.json'))
    && fs.existsSync(path.join(directory, 'backend', 'mvnw.cmd'))
    && fs.existsSync(path.join(directory, '启动后端.ps1'))
}

function bundledProjectRoot() {
  try {
    const configPath = path.join(__dirname, 'build', 'project-root.json')
    return JSON.parse(fs.readFileSync(configPath, 'utf8')).projectRoot
  } catch {
    return null
  }
}

function findProjectRoot() {
  const portableDirectory = process.env.PORTABLE_EXECUTABLE_DIR
    || (process.env.PORTABLE_EXECUTABLE_FILE ? path.dirname(process.env.PORTABLE_EXECUTABLE_FILE) : null)
  const starts = [
    process.env.PRIVATEBGM_PROJECT_ROOT,
    portableDirectory,
    bundledProjectRoot(),
    process.cwd(),
    path.dirname(process.execPath),
    __dirname,
  ].filter(Boolean)

  for (const start of starts) {
    let current = path.resolve(start)
    for (let depth = 0; depth < 7; depth += 1) {
      if (isProjectRoot(current)) return current
      const parent = path.dirname(current)
      if (parent === current) break
      current = parent
    }
  }
  throw new Error('未找到 PrivateBGM 项目目录。请将 exe 保留在 desktop\\dist 中，或设置 PRIVATEBGM_PROJECT_ROOT。')
}

function isUrlReady(url, timeout = 1500) {
  return new Promise((resolve) => {
    const request = http.get(url, { timeout }, (response) => {
      response.resume()
      resolve(response.statusCode >= 200 && response.statusCode < 500)
    })
    request.on('timeout', () => {
      request.destroy()
      resolve(false)
    })
    request.on('error', () => resolve(false))
  })
}

function recentOutput(output) {
  return output.join('').slice(-3000).trim()
}

function waitForUrl(url, timeoutMs, child, output) {
  const deadline = Date.now() + timeoutMs
  return new Promise((resolve, reject) => {
    const check = async () => {
      if (child.launchError) {
        reject(new Error(`本地服务无法启动：${child.launchError.message}`))
        return
      }
      if (child.exitCode !== null) {
        reject(new Error(`本地服务提前退出（代码 ${child.exitCode}）。${recentOutput(output)}`))
        return
      }
      if (await isUrlReady(url)) {
        resolve()
        return
      }
      if (Date.now() >= deadline) {
        reject(new Error(`等待本地服务超时：${url}。${recentOutput(output)}`))
        return
      }
      setTimeout(check, 600)
    }
    void check()
  })
}

function trackProcess(child, name) {
  ownedProcesses.push({ child, name })
  return child
}

function startBackend(projectRoot, backendUrl) {
  const systemRoot = process.env.SystemRoot || 'C:\\Windows'
  const powershell = path.join(systemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
  const script = path.join(projectRoot, '启动后端.ps1')
  const output = []
  const backendPort = new URL(backendUrl).port || '8081'
  const child = trackProcess(spawn(powershell, [
    '-NoLogo', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script,
  ], {
    cwd: projectRoot,
    windowsHide: true,
    env: { ...process.env, SERVER_PORT: backendPort },
    stdio: ['ignore', 'pipe', 'pipe'],
  }), 'backend')
  child.stdout.on('data', (chunk) => output.push(chunk.toString()))
  child.stderr.on('data', (chunk) => output.push(chunk.toString()))
  child.on('error', (error) => { child.launchError = error })
  return waitForUrl(backendUrl, 90000, child, output)
}

function startFrontend(projectRoot, frontendUrl, backendUrl) {
  const systemRoot = process.env.SystemRoot || 'C:\\Windows'
  const commandInterpreter = process.env.ComSpec || path.join(systemRoot, 'System32', 'cmd.exe')
  const frontend = new URL(frontendUrl)
  const port = frontend.port || '5173'
  const command = `npm.cmd run dev -- --host 127.0.0.1 --port ${port} --strictPort --bypass-lock`
  const output = []
  const child = trackProcess(spawn(commandInterpreter, ['/d', '/s', '/c', command], {
    cwd: path.join(projectRoot, 'frontend'),
    windowsHide: true,
    env: { ...process.env, VITE_API_TARGET: new URL(backendUrl).origin },
    stdio: ['ignore', 'pipe', 'pipe'],
  }), 'frontend')
  child.stdout.on('data', (chunk) => output.push(chunk.toString()))
  child.stderr.on('data', (chunk) => output.push(chunk.toString()))
  child.on('error', (error) => { child.launchError = error })
  return waitForUrl(frontendUrl, 60000, child, output)
}

function terminateOwnedProcess(entry) {
  return new Promise((resolve) => {
    const { child } = entry
    if (child.exitCode !== null || !child.pid) {
      resolve()
      return
    }
    if (process.platform !== 'win32') {
      child.kill('SIGTERM')
      resolve()
      return
    }
    const systemRoot = process.env.SystemRoot || 'C:\\Windows'
    const taskkill = path.join(systemRoot, 'System32', 'taskkill.exe')
    const killer = spawn(taskkill, ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true })
    killer.once('error', () => resolve())
    killer.once('exit', () => resolve())
  })
}

async function stopServices() {
  const processes = ownedProcesses.splice(0).reverse()
  await Promise.all(processes.map(terminateOwnedProcess))
}

async function ensureServices({ frontendUrl, backendUrl }) {
  const projectRoot = findProjectRoot()
  const [frontendReady, backendReady] = await Promise.all([
    isUrlReady(frontendUrl),
    isUrlReady(backendUrl),
  ])
  const tasks = []
  if (!backendReady) tasks.push(startBackend(projectRoot, backendUrl))
  if (!frontendReady) tasks.push(startFrontend(projectRoot, frontendUrl, backendUrl))
  try {
    await Promise.all(tasks)
  } catch (error) {
    await stopServices()
    throw error
  }
  return {
    projectRoot,
    started: [!backendReady ? 'backend' : null, !frontendReady ? 'frontend' : null].filter(Boolean),
  }
}

module.exports = { ensureServices, findProjectRoot, isUrlReady, stopServices }
