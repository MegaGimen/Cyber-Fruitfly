// This worker receives only official graph shard bytes from the page.
// A successful cache hit still goes through content and structural checks.
import index from '../docs/cns/index.json' with { type: 'json' }
import { packed } from './packed.mjs'
import { installGraph } from '../unified/rivals.mjs'

async function openData() {
  if (!globalThis.crypto?.subtle || !globalThis.navigator?.storage?.getDirectory) return null
  try {
    const required = index.parts.reduce((total, part) => total + part.raw, index.nodes.raw)
    const space = await navigator.storage.estimate?.()
    // Small ephemeral browser profiles may allow OPFS handles but no
    // writes. Choose packed memory before issuing any network requests.
    if (space && space.quota < required) return null
    const root = await navigator.storage.getDirectory()
    const file = await root.getFileHandle('cyber-fruitfly-' + index.digest + '.bin', { create: true })
    // An already open tab may have exclusive access. The memory fallback is
    // per worker and preserves the same byte order, weights and connectivity.
    if (!file.createSyncAccessHandle) return null
    const handle = await file.createSyncAccessHandle()
    try {
      const size = handle.getSize()
      if (space && required - size > space.quota - space.usage) {
        handle.close()
        return null
      }
      if (size === 0) {
        const wrote = handle.write(new Uint8Array(1), { at: 0 })
        if (wrote !== 1 || handle.getSize() !== 1) {
          handle.close()
          return null
        }
        handle.truncate(0)
      }
      return handle
    } catch (e) {
      try {
        handle.close()
      } catch {}
      throw e
    }
  } catch {
    return null
  }
}
export function prepareWorker() {
  const forward = self.onmessage
  let started = false,
    pending = null,
    serial = 0,
    opened = null
  const download = (path) =>
    new Promise((resolve, reject) => {
      if (pending) throw Error('神经连接表仍有数据未接收')
      pending = { id: ++serial, resolve, reject }
      const record = path === index.nodes.file ? index.nodes : index.parts.find((t) => t.file === path)
      if (!record) throw Error('未知连接表分段')
      postMessage({ cns: 'part', id: pending.id, path, length: record.raw })
    })
  const progress = (value) => postMessage({ cns: 'progress', value })
  async function start() {
    opened = await openData()
    let g
    if (opened) {
      try {
        g = await packed(index, download, progress, { store: opened })
      } catch (e) {
        try {
          opened.close()
        } catch {}
        opened = null
        if (e.network) throw e
      }
    }
    if (!g) g = await packed(index, download, progress)
    installGraph(g)
    const s = g.pageInfo
    postMessage({
      cns: 'ready',
      downloaded: s.downloaded,
      hits: s.hits,
      resident: s.resident,
      bytes: s.bytes,
    })
  }
  self.onmessage = (event) => {
    const m = event.data
    if (!m?.cns) {
      forward(event)
      return
    }
    if (m.cns === 'begin' && !started) {
      started = true
      start().catch((e) => {
        try {
          opened?.close()
        } catch {}
        opened = null
        started = false
        postMessage({ cns: 'failed', error: e.message })
      })
    }
    if (m.cns === 'bytes' && pending && m.id === pending.id) {
      const { resolve, reject } = pending
      pending = null
      if (m.error) reject(Object.assign(new Error(m.error), { network: true }))
      else resolve(m.data)
    }
  }
}
