import { Bench } from './experiment.mjs'

let bench
async function inflate(name) {
  const response = await fetch(new URL(name + '?v=3', self.location.href))
  if (!response.ok) throw Error('物理组件读取失败 ' + response.status)
  return new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}
function progress(label, fraction) {
  postMessage({ label, fraction })
}
self.onmessage = async (event) => {
  try {
    if (!bench) {
      progress('加载本机物理引擎', 0)
      const [code, body] = await Promise.all([inflate('engine.gz'), inflate('body.gz')])
      const mj = await globalThis.initPhysics({ wasmBinary: new Uint8Array(code) })
      bench = new Bench(mj, JSON.parse(new TextDecoder().decode(body)))
    }
    const result = bench.run(event.data, progress)
    self.postMessage({ result }, [result.positions.buffer])
  } catch (error) {
    self.postMessage({ error: String(error?.message || error) })
  }
}
