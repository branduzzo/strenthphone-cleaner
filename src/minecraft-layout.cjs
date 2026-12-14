const fs = require('node:fs/promises')
const path = require('node:path')
const { blockedApp, excludedApplication, locationKey, samePath, within } = require('./scope.cjs')

const ignored = new Set(['.git', '.idea', 'node_modules', 'assets', 'saves', 'screenshots', 'logs', 'crash-reports',
  'resourcepacks', 'resource-packs', 'shaderpacks', 'texturepacks', 'libraries', 'natives', 'runtime', 'jre', 'java',
  'versions', 'plugins', 'backups', 'world', 'worlds', 'downloads', 'media', 'projects-cache'])
const discoveryIgnored = new Set([...ignored, '.cache', '.codex', '.agents', '.gradle', '.m2', '.npm', '.rustup', '.cargo',
  'code cache', 'cache', 'gpucache', 'temp', 'system volume information', '$recycle.bin',
  'appdata', 'windows', 'programdata', 'program files', 'program files (x86)', 'android'])
const instanceFiles = new Set(['mmc-pack.json', 'minecraftinstance.json', 'servers.dat'])
const instanceFolders = new Set(['resourcepacks', 'shaderpacks', 'saves', 'versions', '.fabric', '.quilt', 'labymod-neo'])
const modsFolder = /^mods(?:[-_.](?:old|backup|disabled))?$/i
const profileJson = /^launcher_profiles(?:[_-][\w-]+)?\.json$/i
const launcherProperties = /^(?:prismlauncher|multimc|polymc|ultimmc)\.cfg$/i
const launcherMode = /^(?:remapped|processedmods|processed-mods)$/i
const loaderNames = /^(?:\.fabric|fabric|fabricloader|\.quilt|quilt|labymod-neo)$/i

function instanceLayout(directory, entries) {
  const folders = entries.filter(entry => entry.isDirectory() || entry.isSymbolicLink()).map(entry => entry.name.toLowerCase())
  const files = new Set(entries.filter(entry => entry.isFile()).map(entry => entry.name.toLowerCase()))
  const hasMods = folders.some(name => modsFolder.test(name))
  const hasGameFolders = folders.some(name => instanceFolders.has(name))
  if (path.basename(directory).toLowerCase() === '.minecraft') return 'Minecraft game directory'
  if ([...files].some(file => instanceFiles.has(file)) ||
    (files.has('instance.cfg') && (folders.includes('.minecraft') || hasMods)) ||
    (files.has('.instance.json') && (hasMods || hasGameFolders || files.has('.dedicated_directory'))) ||
    (hasMods && (hasGameFolders || files.has('options.txt')))) {
    return 'Minecraft instance layout'
  }
  return null
}

function folderRole(name, loader) {
  if (modsFolder.test(name) || name === 'addons' || (loader && launcherMode.test(name))) return 'mods'
  if (name === 'config') return 'config'
  if (name === 'transform-cache' && loader) return 'cache'
  return 'layout'
}

class MinecraftLayout {
  constructor(report) {
    this.report = report
  }

  async addProfileRoots(directory, entries, queue) {
    for (const entry of entries) {
      const jsonProfile = profileJson.test(entry.name)
      if (!entry.isFile() || (!jsonProfile && !launcherProperties.test(entry.name) && entry.name !== 'instance.cfg')) continue
      const filename = path.join(directory, entry.name)
      this.report.log(`[CHECK] Launcher profiles: ${filename}`)
      try {
        const stat = await fs.lstat(filename)
        if (stat.size > 8 * 1024 * 1024) throw new Error('Launcher profile exceeds the size limit.')
        const content = (await fs.readFile(filename, 'utf8')).replace(/^\uFEFF/, '')
        const paths = jsonProfile
          ? Object.values(JSON.parse(content).profiles || {}).map(item => item?.gameDir)
          : [...content.matchAll(/^\s*(?:InstanceDir|GameDir|MinecraftDir)\s*=\s*(.+)$/gmi)]
            .map(match => path.resolve(directory, match[1].trim().replace(/^"(.*)"$/, '$1')))
        for (const dir of paths) {
          if (typeof dir === 'string' && path.isAbsolute(dir)) {
            this.report.log(`[DISCOVERED] Launcher profile directory: ${dir}`)
            queue.push({ dir, explicit: true, instance: jsonProfile })
          }
        }
      } catch (error) {
        this.report.warn(`${filename}: ${error.message}`)
      }
    }
  }

  async find(searches, queue) {
    const visited = new Map()
    for (const root of searches) {
      if (excludedApplication(root.dir)) continue
      let start
      try {
        start = await fs.realpath(root.dir)
        if (excludedApplication(start)) continue
        if (!(await fs.stat(start)).isDirectory()) throw new Error('Search path is not a directory.')
      } catch (error) {
        if (root.explicit || error.code !== 'ENOENT') this.report.warn('Cannot search ' + root.dir + ': ' + error.message)
        continue
      }
      this.report.log('[DISCOVERY] Looking for Minecraft layouts under ' + start)
      const pending = [{ directory: start, depth: root.depth }]
      while (pending.length) {
        const { directory, depth } = pending.pop()
        const key = locationKey(directory)
        if ((visited.get(key) ?? -1) >= depth || excludedApplication(directory)) continue
        visited.set(key, depth)
        if ([...this.report.roots].some(known => within(known, directory))) continue
        this.report.searched++
        if (this.report.searched % 2000 === 0) this.report.log('[DISCOVERY] Minecraft layouts checked: ' + this.report.searched)
        let entries
        try {
          entries = await fs.readdir(directory, { withFileTypes: true })
        } catch (error) {
          this.report.warn('Cannot inspect folder layout ' + directory + ': ' + error.message)
          continue
        }
        const layout = instanceLayout(directory, entries)
        if (layout && !samePath(directory, path.parse(directory).root)) {
          this.report.log('[DISCOVERED] ' + layout + ': ' + directory)
          queue.push({ dir: directory, instance: true })
          continue
        }
        await this.addProfileRoots(directory, entries.filter(entry => profileJson.test(entry.name) || launcherProperties.test(entry.name)), queue)
        if (depth === 0) continue
        for (const entry of entries) {
          const name = entry.name.toLowerCase()
          const child = path.join(directory, entry.name)
          if (discoveryIgnored.has(name) || blockedApp.test(name)) continue
          if (entry.isDirectory()) {
            pending.push({ directory: child, depth: depth - 1 })
          } else if (entry.isSymbolicLink() && name === '.minecraft') {
            queue.push({ dir: child, explicit: true, instance: true })
          }
        }
      }
    }
  }
}

module.exports = { MinecraftLayout, ignored, profileJson, launcherProperties, loaderNames, instanceLayout, folderRole }
