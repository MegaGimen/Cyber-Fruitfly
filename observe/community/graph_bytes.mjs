// Receive a single graph block without making a second Blob copy of the
// compressed file. The host may already have decoded the HTTP gzip layer.
export async function readBlock(response, length) {
  if (!Number.isInteger(length) || length < 1 || length > 8 * 1024 * 1024) throw Error('连接表分块大小异常')
  if (!response.ok || !response.body) throw Error('无法读取 MaleCNS 连接表')
  const input = response.body.getReader()
  let first = await input.read()
  if (first.done || !first.value.byteLength) throw Error('连接表分块为空')
  let output
  if (first.value[0] === 31) {
    const stream = new ReadableStream({
      async pull(ctrl) {
        const q = first ?? (await input.read())
        first = null
        if (q.done) ctrl.close()
        else ctrl.enqueue(q.value)
      },
      cancel: (reason) => input.cancel(reason),
    })
    output = stream.pipeThrough(new DecompressionStream('gzip')).getReader()
  } else output = input
  const raw = new Uint8Array(length)
  let pos = 0
  try {
    for (;;) {
      let chunk
      if (output === input && first) {
        chunk = first
        first = null
      } else chunk = await output.read()
      if (chunk.done) break
      if (pos + chunk.value.byteLength > length) throw Error('连接表分块超出预期')
      raw.set(chunk.value, pos)
      pos += chunk.value.byteLength
    }
  } catch (e) {
    await output.cancel(e).catch(() => {})
    throw e
  }
  if (pos !== length) throw Error('连接表分块不完整')
  return raw.buffer
}
