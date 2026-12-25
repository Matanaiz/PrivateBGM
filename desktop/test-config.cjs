'use strict'

const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const {
  createBackendEnvironment,
  createFrontendEnvironment,
  findProjectRoot,
  isProjectRoot,
  loadLocalConfig,
} = require('./services.cjs')
const { nodeVersionSupported } = require('../setup/setup.cjs')

const fixtureRoot = path.join(__dirname, 'test-results', `config-fixture-${process.pid}`)
fs.mkdirSync(path.join(fixtureRoot, 'frontend'), { recursive: true })
fs.mkdirSync(path.join(fixtureRoot, 'backend'), { recursive: true })
fs.writeFileSync(path.join(fixtureRoot, 'frontend', 'package.json'), '{}\n')
fs.writeFileSync(path.join(fixtureRoot, 'backend', 'mvnw.cmd'), '@echo off\n')

const previousRoot = process.env.PRIVATEBGM_PROJECT_ROOT
const previousConfig = process.env.PRIVATEBGM_CONFIG
try {
  process.env.PRIVATEBGM_PROJECT_ROOT = fixtureRoot
  delete process.env.PRIVATEBGM_CONFIG
  assert.equal(isProjectRoot(fixtureRoot), true, '项目识别不应依赖启动后端.ps1')
  assert.equal(findProjectRoot(), fixtureRoot)

  const config = {
    version: 1,
    javaHome: 'C:\\Java\\jdk-17',
    nodeHome: 'C:\\Node',
    mysql: { host: '127.0.0.1', port: 3306, username: 'root', password: 'local-only-secret' },
    ownerPassword: '',
    bangumiMode: 'OFFLINE',
    proxy: { enabled: true, host: '127.0.0.1', port: 7897 },
  }
  fs.writeFileSync(path.join(fixtureRoot, 'privatebgm.local.json'), JSON.stringify(config))
  assert.deepEqual(loadLocalConfig(fixtureRoot), config)

  const backend = createBackendEnvironment(fixtureRoot, 'http://127.0.0.1:8182/api/footprints', config, {})
  assert.equal(backend.JAVA_HOME, config.javaHome)
  assert.equal(backend.DB_USERNAME, 'root')
  assert.equal(backend.DB_PASSWORD, 'local-only-secret')
  assert.equal(backend.DB_URL.startsWith('jdbc:mysql://127.0.0.1:3306/privatebgm?'), true)
  assert.equal(backend.SERVER_PORT, '8182')
  assert.equal(backend.BANGUMI_MODE, 'OFFLINE')
  assert.match(backend.JAVA_TOOL_OPTIONS, /127\.0\.0\.1/)
  assert.match(backend.PATH, /Java\\jdk-17\\bin/)

  const frontend = createFrontendEnvironment(fixtureRoot, 'http://127.0.0.1:8182/api/footprints', config, {})
  assert.equal(frontend.VITE_API_TARGET, 'http://127.0.0.1:8182')
  assert.equal(frontend.DB_PASSWORD, undefined, '数据库密码不应注入前端进程')
  assert.match(frontend.PATH, /C:\\Node/)

  const noProxy = createBackendEnvironment(fixtureRoot, 'http://127.0.0.1:8182', {
    ...config,
    proxy: { enabled: false },
  }, { JAVA_TOOL_OPTIONS: 'old-proxy' })
  assert.equal(noProxy.JAVA_TOOL_OPTIONS, undefined)

  const desktopPackage = JSON.parse(fs.readFileSync(path.join(__dirname, 'package.json'), 'utf8'))
  assert.equal(desktopPackage.scripts.predist, undefined, '打包不应要求 Python')
  assert.ok(desktopPackage.build.files.includes('!build/project-root.json'), '不得打入开发机绝对路径')
  assert.equal(nodeVersionSupported('20.18.0'), false)
  assert.equal(nodeVersionSupported('20.19.0'), true)
  assert.equal(nodeVersionSupported('22.12.0'), true)

  console.log('CONFIG_AND_PORTABLE_ROOT_OK')
  console.log(`FIXTURE=${fixtureRoot}`)
} finally {
  if (previousRoot === undefined) delete process.env.PRIVATEBGM_PROJECT_ROOT
  else process.env.PRIVATEBGM_PROJECT_ROOT = previousRoot
  if (previousConfig === undefined) delete process.env.PRIVATEBGM_CONFIG
  else process.env.PRIVATEBGM_CONFIG = previousConfig
}
