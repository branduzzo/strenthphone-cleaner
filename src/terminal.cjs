const { createInterface } = require('node:readline')

class Terminal {
  log(message) {
    console.log(String(message).replace(/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g, '?'))
  }

  pauseForInput() {
    const input = createInterface({ input: process.stdin, output: process.stdout, terminal: Boolean(process.stdin.isTTY) })
    const iterator = input[Symbol.asyncIterator]()
    return {
      close: () => input.close(),
      choose: async (prompt, choices) => {
        for (;;) {
          process.stdout.write(prompt)
          const answer = await iterator.next()
          if (answer.done) return null
          const normalized = answer.value.trim().toLowerCase()
          if (choices.includes(normalized)) return normalized
          this.log(`Enter one of: ${choices.join(', ')}.`)
        }
      }
    }
  }

  waitForKey(prompt) {
    const input = process.stdin
    if (!input.isTTY) return Promise.resolve(true)
    const previousMode = input.isRaw
    return new Promise((resolve, reject) => {
      function finish(pressed, error) {
        input.off('data', onData)
        input.off('end', onEnd)
        input.off('error', onError)
        input.pause()
        try {
          input.setRawMode(previousMode)
        } catch (restoreError) {
          error ??= restoreError
        }
        if (error) reject(error)
        else resolve(pressed)
      }
      function onData(chunk) {
        const cancelled = chunk.includes(typeof chunk === 'string' ? '\x03' : 3)
        if (cancelled) process.exitCode = 130
        finish(!cancelled)
      }
      function onEnd() {
        finish(false)
      }
      function onError(error) {
        finish(false, error)
      }
      input.setRawMode(true)
      input.once('data', onData)
      input.once('end', onEnd)
      input.once('error', onError)
      this.log(prompt)
      input.resume()
    })
  }
}

module.exports = { Terminal }
