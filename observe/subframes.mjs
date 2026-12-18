// Invert the coordinate-wise byte shuffle in tools/trajectory.mjs. Decode
// the four significance streams first, then accumulate modulo 2^32.
export function finePoses(bytes, nq, count) {
  if (bytes.length !== count * nq * 4) throw Error('高速记录长度错误')
  const out = new Uint32Array(count * nq)
  for (let j = 0; j < nq; j++) {
    const k = j * count * 4
    let last = 0
    for (let t = 0, i = k; t < count; t++, i++) {
      const delta =
        bytes[i] | (bytes[i + count] << 8) | (bytes[i + 2 * count] << 16) | (bytes[i + 3 * count] << 24)
      last = (last + delta) >>> 0
      out[t * nq + j] = last
    }
  }
  const q = new Float32Array(out.buffer)
  if (!q.every(Number.isFinite)) throw Error('高速记录含无效姿态')
  return q
}

// Assemble the byte planes in the destination array. Once the high byte
// arrives, finish the running sum in place. The largest recording no
// longer requires a second 65 MB array of inflated data before decoding.
export async function readPoses(stream, nq, count) {
  if (!Number.isSafeInteger(nq) || !Number.isSafeInteger(count) || nq <= 0 || count <= 0)
    throw RangeError('高速记录尺寸错误')
  const words = new Uint32Array(nq * count)
  const reader = stream.getReader()
  let plane = 0,
    frame = 0,
    previous = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      let p = 0
      while (p < value.length) {
        if (plane >= nq * 4) throw Error('高速记录过长')
        const take = Math.min(count - frame, value.length - p)
        const stop = p + take
        const shift = (plane & 3) * 8
        let dst = frame * nq + (plane >>> 2)
        if (shift === 24) {
          for (; p < stop; p++, dst += nq) {
            previous = (previous + (words[dst] | (value[p] << 24))) >>> 0
            words[dst] = previous
          }
        } else {
          for (; p < stop; p++, dst += nq) words[dst] |= value[p] << shift
        }
        frame += take
        if (frame === count) {
          plane++
          frame = previous = 0
        }
      }
    }
    if (plane !== nq * 4 || frame !== 0) throw Error('高速记录不完整')
  } catch (e) {
    await reader.cancel(e).catch(() => {})
    throw e
  } finally {
    reader.releaseLock()
  }
  const poses = new Float32Array(words.buffer)
  if (!poses.every(Number.isFinite)) throw Error('高速记录含无效姿态')
  return poses
}
