// Column-major streams of the bytes of coordinate deltas. Reduce peak
// memory by packing subframes immediately, then deflating in bounded chunks.
// The format is the same as the earlier two-array exporter.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { createGzip } from 'node:zlib'
import { createWriteStream } from 'node:fs'
import { rename, rm } from 'node:fs/promises'
import { pipeline } from 'node:stream/promises'
export class PackedPoses {
  constructor(nq, frames) {
    this.nq = nq
    this.frames = frames
    this.used = 0
    this.data = new Uint8Array(nq * frames * 4)
    this.previous = new Uint32Array(nq)
    this.hash = createHash('sha256')
  }
  append(pose) {
    const { nq, frames, data, previous } = this
    assert.ok(pose instanceof Float32Array && pose.length % nq === 0)
    assert.ok(this.used + pose.length / nq <= frames)
    const bits = new Uint32Array(pose.buffer, pose.byteOffset, pose.length)
    this.hash.update(pose)
    for (let i = 0; i < bits.length; i += nq) {
      for (let j = 0, k = this.used; j < nq; j++, k += frames * 4) {
        const next = bits[i + j]
        const delta = next - previous[j]
        data[k] = delta
        data[k + frames] = delta >>> 8
        data[k + frames * 2] = delta >>> 16
        data[k + frames * 3] = delta >>> 24
        previous[j] = next
      }
      this.used++
    }
  }
  async write(path) {
    assert.equal(this.used, this.frames)
    const { data } = this
    function* blocks() {
      for (let i = 0; i < data.length; i += 131072) yield data.subarray(i, i + 131072)
    }
    const tmp = path + '.working-' + process.pid
    const dest = createWriteStream(tmp, { flags: 'wx' })
    try {
      await pipeline(blocks(), createGzip({ level: 6 }), dest)
      await rename(tmp, path)
      return { bytes: dest.bytesWritten, sha256: this.hash.digest('hex') }
    } catch (e) {
      if (e.code !== 'EEXIST') await rm(tmp, { force: true })
      throw e
    }
  }
}
