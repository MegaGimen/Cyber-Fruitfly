// Read-only verification should never change a recorded calibration.
import { readFile, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

export async function record(url, bytes) {
  if (!process.argv.includes('--check')) return writeFile(url, bytes)
  const actual = (await readFile(url, 'utf8')).trim()
  if (actual !== bytes.trim()) {
    const data = JSON.parse(bytes).rows,
      prior = JSON.parse(actual).rows
    assert.equal(data.length, prior.length)
    for (let i = 0; i < data.length; i++) assert.deepEqual(data[i], prior[i], url.href + ' trial ' + i)
    assert.deepEqual(JSON.parse(bytes), JSON.parse(actual))
  }
  console.log('Verified', url.pathname.split('/').pop())
}
