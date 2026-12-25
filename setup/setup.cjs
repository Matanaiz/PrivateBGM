#!/usr/bin/env node
'use strict'

const fs = require('node:fs')
const path = require('node:path')
const readline = require('node:readline')
const { spawnSync } = require('node:child_process')

const projectRoot = path.resolve(__dirname, '..')
const localConfigPath = path.join(projectRoot, 'privatebgm.local.json')

function parseArguments(argv) {
  const options = { checkOnly: false, configPath: null }
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index]
    if (argument === '--check') options.checkOnly = true
    else if (argument === '--config') {
      options.configPath = argv[index + 1]
      index += 1
      if (!options.configPath) throw new Error('--config 后面需要配置文件路径。')
    } else if (argument === '--help' || argument === '-h') options.help = true
    else throw new Error(`未知参数：${argument}`)
  }
  return options
}

function nodeVersionSupported(version = process.versions.node) {
  const [major, minor] = version.split('.').map(Number)
  return (major === 20 && minor >= 19) || (major === 22 && minor >= 12) || major > 22
}

function nodeHomeWorks(nodeHome) {
  if (!nodeHome) return false
  const executable = path.join(nodeHome, process.platform === 'win32' ? 'node.exe' : 'node')
  if (!fs.existsSync(executable)) return false
  if (process.platform === 'win32' && !fs.existsSync(path.join(nodeHome, 'npm.cmd'))) return false
  const result = spawnSync(executable, ['-p', 'process.versions.node'], { encoding: 'utf8', windowsHide: true })
  return !result.error && result.status === 0 && nodeVersionSupported(result.stdout.trim())
}

function detectNodeHome(preferred) {
  const candidates = [preferred, process.env.PRIVATEBGM_NODE_HOME, 'C:\\nvm4w\\nodejs', 'C:\\Program Files\\nodejs']
  if (path.basename(process.execPath).toLowerCase() === 'node.exe') candidates.push(path.dirname(process.execPath))
  if (process.platform === 'win32') {
    const where = spawnSync('where.exe', ['node'], { encoding: 'utf8', windowsHide: true })
    if (!where.error && where.status === 0) {
      for (const line of where.stdout.split(/\r?\n/).filter(Boolean)) {
        if (line.trim().toLowerCase().endsWith('\\node.exe')) candidates.push(path.dirname(line.trim()))
      }
    }
  }
  const nodeHome = candidates.filter(Boolean).find(nodeHomeWorks)
  if (!nodeHome) {
    throw new Error('未找到带 npm 的 Node.js 22.12+（也支持 20.19+）。请安装 Node.js LTS 后重试。')
  }
  return path.resolve(nodeHome)
}

function javaExecutable(javaHome) {
  return path.join(javaHome, 'bin', process.platform === 'win32' ? 'java.exe' : 'java')
}

function javaHomeWorks(javaHome) {
  if (!javaHome || !fs.existsSync(javaExecutable(javaHome))) return false
  const result = spawnSync(javaExecutable(javaHome), ['-version'], {
    encoding: 'utf8',
    windowsHide: true,
    env: environmentWithJava(javaHome),
  })
  if (result.error || result.status !== 0) return false
  const output = `${result.stderr || ''}${result.stdout || ''}`
  const match = output.match(/version "(?:1\.)?(\d+)(?:[._][^"]*)?"/)
  return Boolean(match && Number(match[1]) >= 17)
}

function environmentWithJava(javaHome, baseEnvironment = process.env) {
  const bin = path.join(javaHome, 'bin')
  return {
    ...baseEnvironment,
    JAVA_HOME: javaHome,
    PATH: `${bin};${baseEnvironment.PATH || baseEnvironment.Path || ''}`,
    Path: `${bin};${baseEnvironment.Path || baseEnvironment.PATH || ''}`,
  }
}

function detectJavaHome(preferred) {
  const candidates = [preferred, process.env.JAVA_HOME, 'E:\\jdk']
  if (process.platform === 'win32') {
    const where = spawnSync('where.exe', ['java'], {
      encoding: 'utf8',
      windowsHide: true,
      env: preferred ? environmentWithJava(preferred) : process.env,
    })
    if (!where.error && where.status === 0) {
      for (const line of where.stdout.split(/\r?\n/).filter(Boolean)) {
        candidates.push(path.dirname(path.dirname(line.trim())))
      }
    }
    for (const parent of ['C:\\Program Files\\Java', 'C:\\Program Files\\Eclipse Adoptium', 'C:\\Program Files\\Microsoft']) {
      if (!fs.existsSync(parent)) continue
      for (const entry of fs.readdirSync(parent, { withFileTypes: true })) {
        if (entry.isDirectory()) candidates.push(path.join(parent, entry.name))
      }
    }
  }
  const javaHome = candidates.filter(Boolean).find(javaHomeWorks)
  if (!javaHome) {
    throw new Error('未找到 Java 17 或更新版本。请安装 JDK，或将 JAVA_HOME 设置为 JDK 根目录后重试。')
  }
  return path.resolve(javaHome)
}

function validateConfig(input) {
  if (!input || typeof input !== 'object') throw new Error('本地配置必须是 JSON 对象。')
  const mysql = input.mysql
  if (!mysql || typeof mysql !== 'object') throw new Error('缺少 mysql 配置。')
  if (!/^[A-Za-z0-9.-]+$/.test(mysql.host || '')) throw new Error('MySQL 地址格式不正确。')
  const port = Number(mysql.port)
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('MySQL 端口格式不正确。')
  if (typeof mysql.username !== 'string' || !mysql.username.trim()) throw new Error('MySQL 账号不能为空。')
  if (typeof mysql.password !== 'string') throw new Error('MySQL 密码必须是字符串；无密码时请使用空字符串。')
  if (!javaHomeWorks(input.javaHome)) throw new Error(`配置的 Java 路径不可用：${input.javaHome || '(空)'}`)
  if (!nodeHomeWorks(input.nodeHome)) {
    throw new Error(`配置的 Node.js 路径不可用或缺少 npm：${input.nodeHome || '(空)'}`)
  }
  return {
    version: 1,
    javaHome: path.resolve(input.javaHome),
    nodeHome: path.resolve(input.nodeHome),
    mysql: {
      host: mysql.host,
      port,
      database: 'privatebgm',
      username: mysql.username,
      password: mysql.password,
    },
    ownerUsername: 'owner',
    ownerPassword: typeof input.ownerPassword === 'string' ? input.ownerPassword : '',
    bangumiMode: ['AUTO', 'ONLINE', 'OFFLINE'].includes(input.bangumiMode) ? input.bangumiMode : 'AUTO',
    proxy: {
      enabled: Boolean(input.proxy?.enabled),
      host: input.proxy?.host || '127.0.0.1',
      port: Number(input.proxy?.port) || 7897,
    },
  }
}

function readJson(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'))
  } catch (error) {
    throw new Error(`无法读取 JSON 配置 ${filePath}：${error.message}`)
  }
}

function runCommand(command, args, { cwd, env, label }) {
  console.log(`\n[运行] ${label}`)
  let result
  if (process.platform === 'win32') {
    result = spawnSync(process.env.ComSpec || 'C:\\Windows\\System32\\cmd.exe', ['/d', '/c', command, ...args], {
      cwd,
      env,
      stdio: 'inherit',
      windowsHide: false,
    })
  } else {
    result = spawnSync(command, args, { cwd, env, stdio: 'inherit' })
  }
  if (result.error || result.status !== 0) {
    throw new Error(`${label}失败${result.status == null ? '' : `（退出代码 ${result.status}）`}。${result.error?.message || '请查看上方日志。'}`)
  }
}

function createPrompter() {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout })
  const ask = (label, fallback = '') => new Promise((resolve) => {
    rl.question(fallback ? `${label} [${fallback}]： ` : `${label}： `, (answer) => resolve(answer.trim() || fallback))
  })
  const askSecret = (label, preserveExisting = false) => new Promise((resolve) => {
    const suffix = preserveExisting ? '（直接回车保留已保存密码）' : ''
    const query = `${label}${suffix}： `
    const originalWrite = rl._writeToOutput
    let writingQuery = true
    rl._writeToOutput = function maskedOutput(value) {
      if (writingQuery || value === '\r\n' || value === '\n') originalWrite.call(this, value)
      else originalWrite.call(this, '*')
    }
    rl.question(query, (answer) => {
      rl._writeToOutput = originalWrite
      process.stdout.write('\n')
      resolve(answer)
    })
    writingQuery = false
  })
  return { ask, askSecret, close: () => rl.close() }
}

async function collectInteractiveConfig(javaHome, nodeHome, previous) {
  const prompter = createPrompter()
  try {
    console.log('\n请填写本机 MySQL 信息。输入只写入当前电脑的 privatebgm.local.json，不会打包进 exe。')
    const host = await prompter.ask('MySQL 地址', previous?.mysql?.host || '127.0.0.1')
    const port = await prompter.ask('MySQL 端口', String(previous?.mysql?.port || 3306))
    const username = await prompter.ask('MySQL 账号', previous?.mysql?.username || 'root')
    const password = await prompter.askSecret('MySQL 密码（无密码可直接回车）', Boolean(previous))
    const proxyAnswer = await prompter.ask('Bangumi 是否使用本地代理？输入 y 启用，其他输入跳过', previous?.proxy?.enabled ? 'y' : 'n')
    const proxyPort = /^y(es)?$/i.test(proxyAnswer)
      ? await prompter.ask('本地代理端口', String(previous?.proxy?.port || 7897))
      : previous?.proxy?.port || 7897
    return validateConfig({
      javaHome,
      nodeHome,
      mysql: {
        host,
        port,
        username,
        password: password || previous?.mysql?.password || '',
      },
      ownerPassword: previous?.ownerPassword || '',
      bangumiMode: previous?.bangumiMode || 'AUTO',
      proxy: { enabled: /^y(es)?$/i.test(proxyAnswer), host: '127.0.0.1', port: Number(proxyPort) },
    })
  } finally {
    prompter.close()
  }
}

function writeLocalConfig(config) {
  fs.writeFileSync(localConfigPath, `${JSON.stringify(config, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 })
  console.log(`\n[完成] 本地启动配置：${localConfigPath}`)
}

async function run(argv = process.argv.slice(2)) {
  const options = parseArguments(argv)
  if (options.help) {
    console.log('用法：初始化-PrivateBGM.cmd [--check] [--config 本地配置.json]')
    console.log('--check 只检查 Node.js 和 Java；--config 用于自动化安装，配置不会上传。')
    return
  }
  if (process.platform !== 'win32') throw new Error('当前一键初始化向导仅支持 Windows。')
  const nodeHome = detectNodeHome()
  const javaHome = detectJavaHome()
  console.log(`[环境] Node.js 22.12+ 与 npm：${nodeHome}`)
  console.log(`[环境] Java 17+：${javaHome}`)
  if (options.checkOnly) {
    console.log('[检查完成] Node.js、npm 和 Java 环境可用；MySQL 将在正式初始化时通过 JDBC 检查。')
    return
  }

  const previous = fs.existsSync(localConfigPath) ? readJson(localConfigPath) : null
  let config
  if (options.configPath) {
    const fileConfig = readJson(path.resolve(options.configPath))
    config = validateConfig({ javaHome, nodeHome, ...fileConfig })
  } else {
    config = await collectInteractiveConfig(javaHome, nodeHome, previous)
  }
  writeLocalConfig(config)

  const backendEnvironment = environmentWithJava(config.javaHome, {
    ...process.env,
    PATH: `${config.nodeHome};${process.env.PATH || ''}`,
    Path: `${config.nodeHome};${process.env.Path || process.env.PATH || ''}`,
    PRIVATEBGM_SETUP_DB_HOST: config.mysql.host,
    PRIVATEBGM_SETUP_DB_PORT: String(config.mysql.port),
    PRIVATEBGM_SETUP_DB_NAME: config.mysql.database,
    PRIVATEBGM_SETUP_SCHEMA: path.join(projectRoot, 'backend', 'src', 'main', 'resources', 'db', 'schema.sql'),
    DB_USERNAME: config.mysql.username,
    DB_PASSWORD: config.mysql.password,
  })
  const backend = path.join(projectRoot, 'backend')
  runCommand(path.join(backend, 'mvnw.cmd'), ['-q', '-DskipTests', 'compile', 'exec:java'], {
    cwd: backend,
    env: backendEnvironment,
    label: '解析后端依赖并初始化 MySQL（不会清空已有数据）',
  })

  const npmEnvironment = {
    ...process.env,
    PATH: `${config.nodeHome};${process.env.PATH || ''}`,
    Path: `${config.nodeHome};${process.env.Path || process.env.PATH || ''}`,
  }
  for (const directory of ['frontend', 'desktop']) {
    runCommand('npm.cmd', ['ci', '--no-audit', '--no-fund'], {
      cwd: path.join(projectRoot, directory),
      env: npmEnvironment,
      label: `安装 ${directory} 依赖`,
    })
  }
  const electronInstall = path.join(projectRoot, 'desktop', 'node_modules', 'electron', 'install.js')
  const electronExecutable = path.join(projectRoot, 'desktop', 'node_modules', 'electron', 'dist', 'electron.exe')
  if (!fs.existsSync(electronExecutable)) {
    runCommand(path.join(config.nodeHome, 'node.exe'), [electronInstall], {
      cwd: path.join(projectRoot, 'desktop'),
      env: npmEnvironment,
      label: '准备 Electron 运行时',
    })
  }
  runCommand('npm.cmd', ['run', 'build'], {
    cwd: path.join(projectRoot, 'frontend'),
    env: npmEnvironment,
    label: '构建前端',
  })
  runCommand('npm.cmd', ['run', 'dist'], {
    cwd: path.join(projectRoot, 'desktop'),
    env: npmEnvironment,
    label: '重新打包 PrivateBGM Windows exe',
  })

  const desktopPackage = readJson(path.join(projectRoot, 'desktop', 'package.json'))
  const executable = path.join(projectRoot, 'desktop', 'dist', `PrivateBGM-Windows-${desktopPackage.version}.exe`)
  if (!fs.existsSync(executable)) throw new Error(`打包命令结束，但未找到预期文件：${executable}`)
  console.log('\n========================================')
  console.log('PrivateBGM 初始化完成。')
  console.log(`以后直接双击：${executable}`)
  console.log('数据保存在你自己的 MySQL 中；项目源码、Java、Node.js 和 MySQL 仍需保留。')
  console.log('========================================')
}

if (require.main === module) {
  run().catch((error) => {
    console.error(`\n[初始化失败] ${error.message}`)
    process.exitCode = 1
  })
}

module.exports = { nodeVersionSupported, validateConfig, javaHomeWorks, detectJavaHome, nodeHomeWorks, detectNodeHome }
