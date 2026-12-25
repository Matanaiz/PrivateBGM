'use strict'

const fs = require('node:fs')
const http = require('node:http')
const path = require('node:path')
const { spawn } = require('node:child_process')

const ownedProcesses = []

function isProjectRoot(directory) {
  return fs.existsSync(path.join(directory, 'frontend', 'package.json'))
    && fs.existsSync(path.join(directory, 'backend', 'mvnw.cmd'))
}

function localConfigPath(projectRoot) {
  return process.env.PRIVATEBGM_CONFIG
    ? path.resolve(process.env.PRIVATEBGM_CONFIG)
    : path.join(projectRoot, 'privatebgm.local.json')
}

function loadLocalConfig(projectRoot) {
  const configPath = localConfigPath(projectRoot)
  if (!fs.existsSync(configPath)) return null
  try {
    return JSON.parse(fs.readFileSync(configPath, 'utf8'))
  } catch (error) {
    throw new Error(`本地启动配置无法读取：${configPath}。${error.message}`)
  }
}

function prependPath(baseEnvironment, directories) {
  const oldPath = baseEnvironment.PATH || baseEnvironment.Path || ''
  const value = [...directories.filter(Boolean), oldPath].filter(Boolean).join(';')
  return { ...baseEnvironment, PATH: value, Path: value }
}

function validateConnection(config) {
  const mysql = config?.mysql
  if (!mysql || !/^[A-Za-z0-9.-]+$/.test(mysql.host || '')) {
    throw new Error('本地配置中的 MySQL 地址无效，请重新运行初始化向导。')
  }
  const port = Number(mysql.port)
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('本地配置中的 MySQL 端口无效，请重新运行初始化向导。')
  }
  if (typeof mysql.username !== 'string' || typeof mysql.password !== 'string') {
    throw new Error('本地配置缺少 MySQL 账号或密码，请重新运行初始化向导。')
  }
  return { ...mysql, port }
}

function createBackendEnvironment(projectRoot, backendUrl, config = loadLocalConfig(projectRoot), baseEnvironment = process.env) {
  if (!config) return null
  const mysql = validateConnection(config)
  let env = prependPath(baseEnvironment, [config.javaHome ? path.join(config.javaHome, 'bin') : null])
  env = {
    ...env,
    JAVA_HOME: config.javaHome || baseEnvironment.JAVA_HOME || '',
    DB_URL: `jdbc:mysql://${mysql.host}:${mysql.port}/privatebgm?useUnicode=true&characterEncoding=utf8&serverTimezone=Asia/Shanghai&allowPublicKeyRetrieval=true&useSSL=false`,
    DB_USERNAME: mysql.username,
    DB_PASSWORD: mysql.password,
    OWNER_USERNAME: config.ownerUsername || 'owner',
    OWNER_PASSWORD: config.ownerPassword || '',
    APP_AUTH_ENABLED: 'false',
    BANGUMI_MODE: config.bangumiMode || 'AUTO',
    SERVER_PORT: new URL(backendUrl).port || '8081',
  }
  if (config.proxy?.enabled) {
    env.JAVA_TOOL_OPTIONS = `-Dhttp.proxyHost=${config.proxy.host || '127.0.0.1'} -Dhttp.proxyPort=${Number(config.proxy.port) || 7897} -Dhttps.proxyHost=${config.proxy.host || '127.0.0.1'} -Dhttps.proxyPort=${Number(config.proxy.port) || 7897}`
  } else {
    delete env.JAVA_TOOL_OPTIONS
  }
  return env
}

function createFrontendEnvironment(projectRoot, backendUrl, config = loadLocalConfig(projectRoot), baseEnvironment = process.env) {
  const env = prependPath(baseEnvironment, [config?.nodeHome || null])
  return { ...env, VITE_API_TARGET: new URL(backendUrl).origin }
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
  throw new Error('未找到 PrivateBGM 项目目录。请将 exe 保留在项目的 desktop\\dist 中，或设置 PRIVATEBGM_PROJECT_ROOT。')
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
  const output = []
  const backendPort = new URL(backendUrl).port || '8081'
  const backendEnvironment = createBackendEnvironment(projectRoot, backendUrl)
  let child
  if (backendEnvironment) {
    const systemRoot = process.env.SystemRoot || 'C:\\Windows'
    const commandInterpreter = process.env.ComSpec || path.join(systemRoot, 'System32', 'cmd.exe')
    const wrapper = path.join(projectRoot, 'backend', 'mvnw.cmd')
    child = trackProcess(spawn(commandInterpreter, ['/d', '/c', wrapper, 'spring-boot:run'], {
      cwd: path.join(projectRoot, 'backend'),
      windowsHide: true,
      env: backendEnvironment,
      stdio: ['ignore', 'pipe', 'pipe'],
    }), 'backend')
  } else {
    const script = path.join(projectRoot, '启动后端.ps1')
    if (!fs.existsSync(script)) {
      throw new Error('尚未完成本机初始化。请先双击项目根目录的「初始化-PrivateBGM.cmd」。')
    }
    const systemRoot = process.env.SystemRoot || 'C:\\Windows'
    const powershell = path.join(systemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
    child = trackProcess(spawn(powershell, [
      '-NoLogo', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script,
    ], {
      cwd: projectRoot,
      windowsHide: true,
      env: { ...process.env, SERVER_PORT: backendPort },
      stdio: ['ignore', 'pipe', 'pipe'],
    }), 'backend')
  }
  child.stdout.on('data', (chunk) => output.push(chunk.toString()))
  child.stderr.on('data', (chunk) => output.push(chunk.toString()))
  child.on('error', (error) => { child.launchError = error })
  return waitForUrl(backendUrl, 90000, child, output)
}

function startFrontend(projectRoot, frontendUrl, backendUrl) {
  const frontend = new URL(frontendUrl)
  const port = frontend.port || '5173'
  const output = []
  const config = loadLocalConfig(projectRoot)
  let executable
  let args
  if (config?.nodeHome) {
    executable = path.join(config.nodeHome, 'node.exe')
    args = [
      path.join(projectRoot, 'frontend', 'node_modules', 'vite', 'bin', 'vite.js'),
      '--host', '127.0.0.1', '--port', port, '--strictPort', '--bypass-lock',
    ]
  } else {
    const systemRoot = process.env.SystemRoot || 'C:\\Windows'
    executable = process.env.ComSpec || path.join(systemRoot, 'System32', 'cmd.exe')
    args = ['/d', '/s', '/c', `npm.cmd run dev -- --host 127.0.0.1 --port ${port} --strictPort --bypass-lock`]
  }
  const child = trackProcess(spawn(executable, args, {
    cwd: path.join(projectRoot, 'frontend'),
    windowsHide: true,
    env: createFrontendEnvironment(projectRoot, backendUrl, config),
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

module.exports = {
  createBackendEnvironment,
  createFrontendEnvironment,
  ensureServices,
  findProjectRoot,
  isProjectRoot,
  isUrlReady,
  loadLocalConfig,
  stopServices,
}
