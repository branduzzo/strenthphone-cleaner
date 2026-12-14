const fs = require('node:fs/promises')
const path = require('node:path')

const sampleName = /^strenth-?phone(?:[-_][\w.-]+)?$/i
const jarName = /\.jar(?:\.(?:disabled|old|bak))?$/i
const blockedApp = /^(?:capcut(?:[._ -].*)?|[^/\\]*\.capcut(?:[._ -].*)?|com\.lemon\.lvoverseas|brave(?:software|[- .].*)?|com\.brave\.browser(?:[._-].*)?|jetbrains(?:[._ -].*)?|\.?(?:intellij(?:idea)?|ideaic|ideaiu)(?:[\d._ -].*)?|android(?:[._ -].*)?|google|mozilla|opera(?:[._ -].*)?|microsoft edge|edge|chromium|chrome|firefox|vivaldi|discord|spotify)$/i
const windows = process.platform === 'win32'

function samePath(left, right) {
  return windows ? left.toLowerCase() === right.toLowerCase() : left === right
}

function within(parent, child) {
  const relative = path.relative(parent, child)
  return relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative)
}

function excludedApplication(filename) {
  return filename.split(/[\\/]+/).some(part => blockedApp.test(part))
}

function locationKey(filename) {
  return windows ? filename.toLowerCase() : filename
}

async function exists(filename) {
  try {
    return await fs.lstat(filename)
  } catch (error) {
    if (error.code !== 'ENOENT' && error.code !== 'ENOTDIR') throw error
    return null
  }
}

module.exports = { sampleName, jarName, blockedApp, samePath, within, excludedApplication, locationKey, exists, windows }
