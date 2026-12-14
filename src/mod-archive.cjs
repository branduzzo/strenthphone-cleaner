const fs = require('node:fs/promises')
const path = require('node:path')
const { createHash } = require('node:crypto')
const { inflateRawSync } = require('node:zlib')
const { jarName, sampleName } = require('./scope.cjs')

const classEntry = 'com/strenthphone/StrenthphoneClient.class'
const sourceEntry = 'com/strenthphone/StrenthphoneClient.java'
const knownHashes = new Set([
  '202633d2c014058cb28344e1a3040601c81db78fd9501ee4bbfed8c88dae2cf7',
  '9f46aa89ddd5e674e80e2c971b1ea8dbb074eb8dac110f66ec97a59ca5cda585'
])

async function readAt(file, size, offset) {
  const result = Buffer.alloc(size)
  let read = 0
  while (read < size) {
    const { bytesRead } = await file.read(result, read, size - read, offset + read)
    if (bytesRead === 0) throw new Error('Unexpected end of archive.')
    read += bytesRead
  }
  return result
}

function safeZipNumber(bytes, offset) {
  const value = bytes.readBigUInt64LE(offset)
  if (value > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error('ZIP64 field is outside the supported range.')
  return Number(value)
}

async function zipDirectory(file, tail, end, tailOffset) {
  const endOffset = tailOffset + end
  const entries = tail.readUInt16LE(end + 10)
  const length = tail.readUInt32LE(end + 12)
  const offset = tail.readUInt32LE(end + 16)
  if (tail.readUInt32LE(end + 4) !== 0) throw new Error('Multi-disk ZIP archives are unsupported.')
  if (entries !== 65535 && length !== 0xffffffff && offset !== 0xffffffff) {
    if (entries !== tail.readUInt16LE(end + 8)) throw new Error('ZIP directory entry counts disagree.')
    return { entries, length, offset, limit: endOffset }
  }
  if (endOffset < 20) throw new Error('ZIP64 directory locator is missing.')
  const locator = await readAt(file, 20, endOffset - 20)
  if (locator.readUInt32LE() !== 0x07064b50 || locator.readUInt32LE(4) !== 0 || locator.readUInt32LE(16) !== 1) {
    throw new Error('ZIP64 directory locator is invalid.')
  }
  const zip64Offset = safeZipNumber(locator, 8)
  if (zip64Offset > endOffset - 76) throw new Error('ZIP64 directory locator is out of bounds.')
  const record = await readAt(file, 56, zip64Offset)
  if (record.readUInt32LE() !== 0x06064b50 || record.readBigUInt64LE(4) < 44n ||
    record.readUInt32LE(16) !== 0 || record.readUInt32LE(20) !== 0 ||
    record.readBigUInt64LE(24) !== record.readBigUInt64LE(32)) throw new Error('ZIP64 directory record is invalid.')
  return { entries: safeZipNumber(record, 32), length: safeZipNumber(record, 40),
    offset: safeZipNumber(record, 48), limit: zip64Offset }
}

function zipEntryLocation(index, cursor, extra, end) {
  let length = index.readUInt32LE(cursor + 20)
  let offset = index.readUInt32LE(cursor + 42)
  if (length !== 0xffffffff && offset !== 0xffffffff) return { length, offset }
  while (extra + 4 <= end) {
    const type = index.readUInt16LE(extra)
    const start = extra + 4
    const stop = start + index.readUInt16LE(extra + 2)
    if (stop > end) break
    if (type === 1) {
      let position = start + (index.readUInt32LE(cursor + 24) === 0xffffffff ? 8 : 0)
      const required = (length === 0xffffffff ? 8 : 0) + (offset === 0xffffffff ? 8 : 0)
      if (position + required > stop) break
      if (length === 0xffffffff) {
        length = safeZipNumber(index, position)
        position += 8
      }
      if (offset === 0xffffffff) offset = safeZipNumber(index, position)
      return { length, offset }
    }
    extra = stop
  }
  throw new Error('ZIP64 entry metadata is missing.')
}

class ModArchive {
  constructor(report) {
    this.report = report
  }

  async inspect(filename, size, allowSource) {
    const file = await fs.open(filename, 'r')
    try {
      const tailSize = Math.min(size, 65557)
      const tail = await readAt(file, tailSize, size - tailSize)
      let end = tail.length - 22
      for (; end >= 0; end--) {
        if (tail.readUInt32LE(end) === 0x06054b50 && end + 22 + tail.readUInt16LE(end + 20) === tail.length) break
      }
      if (end < 0) throw new Error('ZIP directory is missing.')
      const { entries, length: sizeOfIndex, offset: startOfIndex, limit } = await zipDirectory(file, tail, end, size - tailSize)
      if (sizeOfIndex > 32 * 1024 * 1024 || sizeOfIndex > limit - startOfIndex || entries > Math.floor(sizeOfIndex / 46)) {
        throw new Error('ZIP directory is unsupported or invalid.')
      }
      const index = await readAt(file, sizeOfIndex, startOfIndex)
      let cursor = 0
      let entryPoint = false
      let nestedMarker = false
      let metadata
      for (let position = 0; position < entries; position++) {
        if (cursor + 46 > index.length || index.readUInt32LE(cursor) !== 0x02014b50) throw new Error('Invalid ZIP entry.')
        const nameSize = index.readUInt16LE(cursor + 28)
        const extra = cursor + 46 + nameSize
        const extraEnd = extra + index.readUInt16LE(cursor + 30)
        const next = extraEnd + index.readUInt16LE(cursor + 32)
        if (next > index.length) throw new Error('Truncated ZIP entry.')
        const name = index.toString('utf8', cursor + 46, cursor + 46 + nameSize)
        if (name === classEntry || (allowSource && name === sourceEntry)) entryPoint = true
        if (name.includes('/') && jarName.test(name) && sampleName.test(path.posix.basename(name).replace(/\.jar.*$/i, ''))) {
          nestedMarker = true
        }
        if (name === 'fabric.mod.json') {
          if (metadata) throw new Error('Duplicate Fabric manifests.')
          metadata = { method: index.readUInt16LE(cursor + 10), flags: index.readUInt16LE(cursor + 8),
            ...zipEntryLocation(index, cursor, extra, extraEnd) }
        }
        cursor = next
      }
      let fabricId = null
      if (metadata && !(metadata.flags & 1) && metadata.length <= 64 * 1024 && metadata.offset + 30 <= startOfIndex) {
        const header = await readAt(file, 30, metadata.offset)
        if (header.readUInt32LE() !== 0x04034b50) throw new Error('Invalid ZIP metadata header.')
        const offset = metadata.offset + 30 + header.readUInt16LE(26) + header.readUInt16LE(28)
        if (offset + metadata.length > startOfIndex) throw new Error('ZIP metadata exceeds archive bounds.')
        const content = await readAt(file, metadata.length, offset)
        const decoded = metadata.method === 0 ? content :
          metadata.method === 8 ? inflateRawSync(content, { maxOutputLength: 64 * 1024 }) : null
        if (decoded) {
          const document = decoded.toString('utf8').replace(/^\uFEFF/, '')
          if (entryPoint || /"id"\s*:\s*"strenthphone"/i.test(document)) fabricId = JSON.parse(document)?.id
        }
      }
      if (entryPoint && fabricId === 'strenthphone') return 'Fabric mod ID and Strenthphone entry point'
      const namedSample = sampleName.test(path.basename(filename).replace(/\.(?:jar|zip).*$/i, ''))
      if (size <= 32 * 1024 * 1024 && (entryPoint || fabricId === 'strenthphone' || namedSample)) {
        const digest = createHash('sha256').update(await readAt(file, size, 0)).digest('hex')
        if (knownHashes.has(digest)) return 'Known Strenthphone sample SHA-256'
      }
      if (entryPoint || fabricId === 'strenthphone' || nestedMarker) {
        const reason = nestedMarker ? 'File name of a nested Strenthphone JAR' : 'Only one Strenthphone indicator matched'
        this.report.review(filename, reason)
      }
      return null
    } finally {
      await file.close()
    }
  }

  async matchesCache(filename, marker, prefix) {
    const file = await fs.open(filename, 'r')
    try {
      if ((await file.stat()).size < prefix.length || !(await readAt(file, prefix.length, 0)).equals(prefix)) return false
      const buffer = Buffer.alloc(65536)
      let remainder = Buffer.alloc(0)
      for (;;) {
        const { bytesRead } = await file.read(buffer, 0, buffer.length)
        if (!bytesRead) return false
        const chunk = Buffer.concat([remainder, buffer.subarray(0, bytesRead)])
        if (chunk.includes(marker)) return true
        remainder = chunk.subarray(Math.max(0, chunk.length - marker.length + 1))
      }
    } finally {
      await file.close()
    }
  }
}

module.exports = { ModArchive }
