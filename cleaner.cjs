const { parseArgs } = require('./src/options.cjs')
const { Terminal } = require('./src/terminal.cjs')
const { ScanReport } = require('./src/scan-report.cjs')
const { MinecraftScanner } = require('./src/minecraft-scanner.cjs')
const { Cleanup } = require('./src/cleanup.cjs')

const infoUrl = 'https://vm.tiktok.com/ZGd4skhnt/'
const activityUrl = 'https://support.microsoft.com/en-us/accounts-billing/security/what-is-the-recent-activity-page'
const signOutUrl = 'https://support.microsoft.com/en-us/accounts-billing/manage/how-to-sign-out-of-your-microsoft-account-everywhere'
const credit = 'Created by Branduzzo'

function accountAdvice(terminal) {
  terminal.log('[ACCOUNT] If Strenthphone was loaded or you confirmed that it authenticated to the relay, review your Microsoft account activity.')
  terminal.log('If you see sign-ins you do not recognize, sign out everywhere and change your password.')
  terminal.log(`Recent activity: ${activityUrl}`)
  terminal.log(`Sign out everywhere: ${signOutUrl}`)
}

async function main(options, terminal) {
  if (!options) {
    terminal.log('Usage: Strenthphone-Cleaner [--root PATH ...] [--search PATH ...] [--file JAR ...] [--no-defaults] [--report-only]')
    terminal.log('Use --root for a Minecraft launcher or instance, --search for layout discovery, or --file for one downloaded mod.')
    terminal.log('Use --report-only to keep every file in place.')
    terminal.log('Close Minecraft and its launchers before removal.')
    return
  }
  terminal.log('[START] Checking Minecraft Java mod locations for Strenthphone.')
  terminal.log('More information: ' + infoUrl)
  const scan = new ScanReport(terminal)
  const scanner = new MinecraftScanner(scan)
  await scanner.scan(options)
  terminal.log(`[SUMMARY] ${scan.searched} layout(s), ${scan.directories} Minecraft location(s), ${scan.files} archive/cache check(s), ${scan.matches.size} confirmed match(es), ${scan.reviews.size} review item(s), ${scan.problems} warning(s).`)
  if (scan.problems) process.exitCode = 2
  if (!scan.matches.size) {
    terminal.log('No Strenthphone artifacts were confirmed in the locations checked.')
    if (scan.reviews.size) terminal.log('Review the items marked REVIEW. They are kept in place.')
    terminal.log('That result alone cannot confirm or rule out a RAT. This tool checks for known Strenthphone indicators.')
    return
  }
  if (options.reportOnly) {
    terminal.log('[DONE] Report only. All files were kept in place.')
    return
  }
  const io = terminal.pauseForInput()
  try {
    terminal.log('Close Minecraft and its launchers before proceeding. The items marked MATCH will be permanently deleted, including any Strenthphone data listed above.')
    const answer = await io.choose('Remove all listed Strenthphone items? [y/n] ', ['y', 'n'])
    if (answer !== 'y') {
      terminal.log('[SKIP] Nothing was removed.')
      return
    }
    const cleanup = new Cleanup(scan)
    await cleanup.remove()
    await cleanup.verify()
    accountAdvice(terminal)
  } finally {
    io.close()
    if (scan.problems) process.exitCode = 2
  }
}

async function run() {
  const terminal = new Terminal()
  terminal.log('Strenthphone Cleaner')
  terminal.log(credit)
  let options
  try {
    options = parseArgs()
    if (options && !await terminal.waitForKey('Press any key to start...')) return
    await main(options, terminal)
  } catch (error) {
    terminal.log(`[ERROR] ${error.message}`)
    process.exitCode = 2
  } finally {
    terminal.log(credit)
    if (options !== null && process.exitCode !== 130) {
      try {
        await terminal.waitForKey('Press any key to exit...')
      } catch (error) {
        terminal.log(`[ERROR] ${error.message}`)
        process.exitCode = 2
      }
    }
  }
}

run()
