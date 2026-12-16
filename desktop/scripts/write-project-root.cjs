'use strict'

const fs = require('node:fs')
const path = require('node:path')

const projectRoot = path.resolve(__dirname, '..', '..')
const buildDirectory = path.resolve(__dirname, '..', 'build')
fs.mkdirSync(buildDirectory, { recursive: true })
const target = path.join(buildDirectory, 'project-root.json')
fs.writeFileSync(target, `${JSON.stringify({ projectRoot }, null, 2)}\n`, 'utf8')
console.log(`Embedded project root: ${projectRoot}`)
