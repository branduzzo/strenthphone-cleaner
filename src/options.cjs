const path = require('node:path')
const os = require('node:os')
const { windows } = require('./scope.cjs')

const home = os.homedir()

function optionalJoin(base, ...parts) {
  return base ? path.join(base, ...parts) : null
}

function defaultSearches() {
  const locations = [
    { dir: home, depth: 2 },
    ...['Desktop', 'Documents', 'Games', 'OneDrive/Desktop', 'OneDrive/Documents'].map(name => ({
      dir: path.join(home, name), depth: 4
    }))
  ]
  const appBases = windows
    ? [process.env.APPDATA || path.join(home, 'AppData', 'Roaming'), process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local')]
    : [process.env.XDG_DATA_HOME || path.join(home, '.local', 'share'), process.env.XDG_CONFIG_HOME || path.join(home, '.config')]
  return locations.concat(appBases.map(dir => ({ dir, depth: 4 })))
}

function defaultRoots() {
  const roaming = process.env.APPDATA || path.join(home, 'AppData', 'Roaming')
  const local = process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local')
  const xdg = process.env.XDG_DATA_HOME || path.join(home, '.local', 'share')
  const configHome = process.env.XDG_CONFIG_HOME || path.join(home, '.config')
  const launcherDirs = [
    '.minecraft', '.laby', 'LabyMod', 'Laby Launcher', 'LabyMod Launcher',
    'PrismLauncher', 'MultiMC', 'PolyMC', 'ATLauncher', 'ModrinthApp', 'modrinth-app',
    'Modrinth', 'gdlauncher_carbon', 'GDLauncher', 'TechnicLauncher', '.technic',
    'FTBApp', 'FTBA', 'Feather', 'LunarClient', '.lunarclient', '.tlauncher', 'HMCL', 'Badlion Client',
    'OneClient', 'OneLauncher', 'org.polyfrost.OneClient', 'Polyfrost/OneClient', 'Polyfrost/OneClient-dev',
    'Polyfrost/OneLauncher', 'oneclient', 'onelauncher', 'SKlauncher', 'Crystal-Launcher', 'Legacy Launcher',
    'PojavLauncher', 'UltimMC', 'Betacraft', 'Salwyrr', 'PvPLounge'
  ]
  const bases = windows ? [roaming, local] : [xdg, configHome]
  return [
    path.join(home, '.minecraft'),
    ...bases.flatMap(base => launcherDirs.map(dir => path.join(base, dir))),
    ...['.oneclient', '.onelauncher', 'OneClient', 'OneLauncher'].map(dir => path.join(home, dir)),
    path.join(home, '.curseforge', 'minecraft'),
    path.join(home, 'curseforge', 'minecraft'),
    path.join(home, 'CurseForge', 'Minecraft'),
    path.join(home, 'Documents', 'Curse', 'Minecraft'),
    path.join(home, 'Documents', 'Minecraft'),
    path.join(home, 'MultiMC'),
    path.join(home, 'PrismLauncher'),
    ...['org.prismlauncher.PrismLauncher/data/PrismLauncher',
      'com.mojang.Minecraft/data/minecraft', 'org.polymc.PolyMC/data/PolyMC',
      'com.modrinth.ModrinthApp/data/com.modrinth.theseus', 'org.polyfrost.OneClient/data/Polyfrost/OneClient'
    ].map(dir => path.join(home, '.var', 'app', dir)),
    path.join(home, 'snap', 'minecraft-launcher', 'common', '.minecraft'),
    path.join(xdg, 'com.modrinth.theseus'),
    optionalJoin(process.env.MINECRAFT_HOME),
    optionalJoin(process.env.MINECRAFT_DIR)
  ].filter(Boolean).map(dir => ({ dir }))
}

function parseArgs() {
  const args = process.argv.slice(2)
  const roots = []
  const searches = []
  const files = []
  let defaults = true
  let reportOnly = false
  for (let index = 0; index < args.length; index++) {
    const arg = args[index]
    if (arg === '--help' || arg === '-h') return null
    if (arg === '--no-defaults') defaults = false
    else if (arg === '--report-only') reportOnly = true
    else if (arg === '--root' && args[index + 1] && !args[index + 1].startsWith('--')) {
      roots.push({ dir: path.resolve(args[++index]), explicit: true })
    } else if (arg === '--search' && args[index + 1] && !args[index + 1].startsWith('--')) {
      searches.push({ dir: path.resolve(args[++index]), depth: Infinity, explicit: true })
    } else if (arg === '--file' && args[index + 1] && !args[index + 1].startsWith('--')) {
      files.push(path.resolve(args[++index]))
    } else throw new Error(`Invalid argument: ${arg}. Use --help.`)
  }
  if (!defaults && roots.length === 0 && searches.length === 0 && files.length === 0) {
    throw new Error('--no-defaults requires --root, --search or --file.')
  }
  return { roots: roots.concat(defaults ? defaultRoots() : []),
    searches: searches.concat(defaults ? defaultSearches() : []), files, reportOnly }
}

module.exports = { parseArgs }
