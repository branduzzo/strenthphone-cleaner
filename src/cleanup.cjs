const fs = require('node:fs/promises')
const path = require('node:path')
const { samePath, within, excludedApplication, locationKey, exists } = require('./scope.cjs')

class Cleanup {
  constructor(report) {
    this.report = report
  }

  async remove() {
    this.report.log('[ACTION] Removing confirmed Strenthphone items.')
    let removed = 0
    for (const { filename, stat } of this.report.matches.values()) {
      try {
        this.report.log(`[VERIFY] ${filename}`)
        const parent = path.dirname(filename)
        const approved = this.report.explicitFiles.has(locationKey(filename)) ||
          [...this.report.roots].some(root => within(root, filename) && !samePath(root, filename))
        if (!approved || excludedApplication(filename) || !samePath(parent, await fs.realpath(parent))) {
          throw new Error('The parent path changed or is outside the scan roots.')
        }
        const current = await exists(filename)
        if (!current) {
          this.report.log(`[ABSENT] ${filename}`)
          continue
        }
        if (current.dev !== stat.dev || current.ino !== stat.ino || current.mode !== stat.mode ||
          current.size !== stat.size || current.mtimeMs !== stat.mtimeMs || current.ctimeMs !== stat.ctimeMs) {
          throw new Error('This item changed since verification. Run the scan again.')
        }
        await this.removeItem(filename, current, current.dev)
        if (await exists(filename)) throw new Error('The item is still present.')
        removed++
        this.report.log(`[REMOVED] ${filename}`)
      } catch (error) {
        this.report.warn(`Removal failed for ${filename}: ${error.message}`)
      }
    }
    this.report.log(`[DONE] Removed ${removed} item(s).`)
  }

  async verify() {
    this.report.log('[START] Checking the original Minecraft artifact paths after cleanup.')
    for (const { filename } of this.report.matches.values()) {
      try {
        if (await exists(filename)) this.report.warn(`Artifact still present: ${filename}`)
        else this.report.log(`[CLEARED] ${filename}`)
      } catch (error) {
        this.report.warn(`Could not verify removal of ${filename}: ${error.message}`)
      }
    }
  }

  async removeItem(filename, stat, device) {
    if (excludedApplication(filename)) throw new Error(`Excluded application path: ${filename}.`)
    if (stat.dev !== device && !stat.isSymbolicLink()) throw new Error(`Another filesystem is mounted at ${filename}.`)
    if (stat.isDirectory()) {
      if (!samePath(filename, await fs.realpath(filename))) throw new Error(`Directory path changed: ${filename}.`)
      for (const name of await fs.readdir(filename)) {
        const child = path.join(filename, name)
        await this.removeItem(child, await fs.lstat(child), device)
      }
      this.report.log(`[REMOVE] ${filename}`)
      await fs.rmdir(filename)
    } else {
      this.report.log(`[REMOVE] ${filename}`)
      await fs.unlink(filename)
    }
  }
}

module.exports = { Cleanup }
