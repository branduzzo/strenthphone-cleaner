class ScanReport {
  constructor(terminal) {
    this.terminal = terminal
    this.files = 0
    this.directories = 0
    this.searched = 0
    this.problems = 0
    this.matches = new Map()
    this.reviews = new Set()
    this.roots = new Set()
    this.explicitFiles = new Set()
  }

  log(message) {
    this.terminal.log(message)
  }

  warn(message) {
    this.problems++
    this.log(`[WARNING] ${message}`)
  }

  remember(filename, stat, reason) {
    if (this.matches.has(filename)) return
    this.matches.set(filename, { filename, stat, reason })
    this.log(`[MATCH] ${filename} (${reason})`)
  }

  review(filename, reason) {
    if (this.reviews.has(filename)) return
    this.reviews.add(filename)
    this.log(`[REVIEW] ${filename} (${reason})`)
  }
}

module.exports = { ScanReport }
