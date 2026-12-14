const fs = require('node:fs/promises')
const path = require('node:path')
const { ModArchive } = require('./mod-archive.cjs')
const { MinecraftLayout, ignored, profileJson, launcherProperties, loaderNames, instanceLayout, folderRole } = require('./minecraft-layout.cjs')
const { jarName, sampleName, samePath, within, excludedApplication, locationKey, exists } = require('./scope.cjs')

const configNames = new Set([
  'strenthphone.json', 'strenthphone_identity.json', 'strenthphone_messages.json', 'strenthphone_phone.json'
])

function namedArchive(name) {
  return sampleName.test(name.replace(/\.(?:jar|zip).*$/i, '')) && /\.(?:jar|zip)(?:\.[\w.-]+)?$/i.test(name)
}

class MinecraftScanner {
  constructor(report) {
    this.report = report
    this.archive = new ModArchive(report)
    this.layout = new MinecraftLayout(report)
    this.visited = new Set()
    this.links = []
  }

  async inspectArchive(filename, stat, target = filename) {
    const targetStat = target === filename ? stat : await fs.stat(target)
    if (!targetStat.isFile()) return
    this.report.files++
    this.report.log('[CHECK] Minecraft archive: ' + filename)
    const reason = await this.archive.inspect(target, targetStat.size, /\.zip$/i.test(filename))
    if (reason) this.report.remember(filename, stat, target === filename ? reason : reason + '; only the link will be removed')
  }

  async walk(directory, context, queue) {
    if (excludedApplication(directory)) return
    const visit = locationKey(directory) + '\0' + context.role + (context.loader ? ':loader' : '')
    if (this.visited.has(visit)) return
    this.visited.add(visit)
    let entries
    try {
      entries = await fs.readdir(directory, { withFileTypes: true })
    } catch (error) {
      this.report.warn(directory + ': ' + error.message)
      return
    }
    const game = context.instance || Boolean(instanceLayout(directory, entries))
    const overlay = path.basename(directory).toLowerCase() === 'overlay' &&
      directory.split(path.sep).some(part => part.toLowerCase() === 'instances')
    if (game || overlay || context.role !== 'layout') {
      this.report.directories++
      this.report.log('[SCAN] ' + directory)
    }
    if (context.role === 'layout') {
      const profileEntries = game ? entries : entries.filter(entry => profileJson.test(entry.name) || launcherProperties.test(entry.name))
      await this.layout.addProfileRoots(directory, profileEntries, queue)
    }
    for (const entry of entries) {
      const name = entry.name.toLowerCase()
      const filename = path.join(directory, entry.name)
      if (excludedApplication(filename)) continue
      const loader = context.loader || loaderNames.test(name)
      const role = context.role === 'mods' ? 'mods' : folderRole(name, loader)
      try {
        if ((game || overlay) && name === 'strenthphone') {
          if (entry.isDirectory()) {
            this.report.remember(filename, await fs.lstat(filename), 'Strenthphone game data directory')
          } else if (entry.isSymbolicLink()) {
            const target = await fs.readlink(filename)
            const absolute = path.resolve(directory, target.replace(/^\\\\\?\\/, ''))
            if (path.basename(absolute).toLowerCase() === name && !excludedApplication(absolute)) {
              this.links.push({ filename, target: absolute })
            }
          }
          continue
        }
        if (entry.isDirectory()) {
          if (context.role === 'cache' || context.role === 'config' || ignored.has(name)) continue
          if (context.depth > 0) {
            await this.walk(filename, { role, loader, depth: context.depth - 1 }, queue)
          }
          continue
        }
        const gameArchive = (context.role === 'mods' && jarName.test(name)) ||
          ((game || context.role === 'mods') && namedArchive(name))
        const linkedEntry = entry.isSymbolicLink()
        if (gameArchive && (entry.isFile() || linkedEntry)) {
          const target = linkedEntry ? await fs.realpath(filename) : filename
          if (!excludedApplication(target)) await this.inspectArchive(filename, await fs.lstat(filename), target)
        } else if (entry.isFile() && context.role === 'config' && configNames.has(name)) {
          this.report.log('[CHECK] Strenthphone configuration path: ' + filename)
          this.report.remember(filename, await fs.lstat(filename), 'Strenthphone config or local identity data')
        } else if (entry.isFile() && context.role === 'cache' && /(?:\.bin(?:\.new)?|^last-key\.txt)$/i.test(name)) {
          this.report.files++
          this.report.log('[CHECK] Minecraft transform cache: ' + filename)
          const index = name === 'last-key.txt'
          const marker = Buffer.from(index ? 'strenthphone-' : 'com/strenthphone/')
          const prefix = Buffer.from(index ? 'version ' : 'LMTC')
          if (await this.archive.matchesCache(filename, marker, prefix)) {
            this.report.remember(filename, await fs.lstat(filename), 'Generated transform cache with a Strenthphone marker')
          }
        } else if (linkedEntry && (role === 'mods' || role === 'config' || role === 'cache' ||
          ['minecraft', '.minecraft', 'instances', 'clusters'].includes(name))) {
          const target = await fs.realpath(filename)
          if (!excludedApplication(target) && (await fs.stat(target)).isDirectory() && !within(target, directory)) {
            this.report.log('[DISCOVERED] Linked Minecraft folder: ' + filename + ' -> ' + target)
            queue.push({ dir: target, role, loader, explicit: true, instance: name === '.minecraft' || name === 'minecraft' })
          }
        }
      } catch (error) {
        this.report.warn(filename + ': ' + error.message)
      }
    }
  }

  async scanRoots(roots) {
    for (const root of roots) {
      if (excludedApplication(root.dir)) {
        if (root.explicit) this.report.log('[SKIP] Excluded application path: ' + root.dir)
        continue
      }
      try {
        const stat = await exists(root.dir)
        if (!stat) {
          if (root.explicit) this.report.warn('Instance directory does not exist: ' + root.dir)
          continue
        }
        const canonical = await fs.realpath(root.dir)
        if (excludedApplication(canonical)) {
          if (root.explicit) this.report.log('[SKIP] Excluded application path: ' + canonical)
          continue
        }
        if (!(await fs.stat(canonical)).isDirectory()) throw new Error('Root is not a directory.')
        if (samePath(canonical, path.parse(canonical).root)) throw new Error('Use --search for a drive root.')
        const role = root.role || folderRole(path.basename(root.dir).toLowerCase(), root.loader)
        if (this.visited.has(locationKey(canonical) + '\0' + role + (root.loader ? ':loader' : ''))) continue
        this.report.roots.add(canonical)
        this.report.log('[ROOT] ' + canonical)
        await this.walk(canonical, { role, loader: root.loader || loaderNames.test(path.basename(canonical)),
          depth: 10, instance: root.instance || root.explicit }, roots)
      } catch (error) {
        this.report.warn(root.dir + ': ' + error.message)
      }
    }
  }

  async scan(options) {
    await this.scanRoots(options.roots)
    const discovered = []
    await this.layout.find(options.searches, discovered)
    await this.scanRoots(discovered)
    for (const { filename, target } of this.links) {
      try {
        if ([...this.report.roots].some(root => within(root, target))) {
          this.report.remember(filename, await fs.lstat(filename), 'Strenthphone data link; only the link will be removed')
        }
      } catch (error) {
        this.report.warn(filename + ': ' + error.message)
      }
    }
    for (const file of new Set(options.files)) {
      try {
        if (excludedApplication(file)) {
          this.report.log('[SKIP] Excluded application path: ' + file)
          continue
        }
        const canonical = await fs.realpath(file)
        if (excludedApplication(canonical)) {
          this.report.log('[SKIP] Excluded application path: ' + canonical)
          continue
        }
        if (!jarName.test(canonical) && !/\.zip$/i.test(canonical)) throw new Error('Expected a Minecraft JAR or a ZIP copy of a mod.')
        const stat = await fs.lstat(canonical)
        if (!stat.isFile()) throw new Error('Archive path is not a file.')
        this.report.explicitFiles.add(locationKey(canonical))
        await this.inspectArchive(canonical, stat)
      } catch (error) {
        this.report.warn(file + ': ' + error.message)
      }
    }
  }
}

module.exports = { MinecraftScanner }
