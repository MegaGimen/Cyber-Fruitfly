// Compare to any checkout. No rendering or background network requests.
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { cpus } from 'node:os'
const root = process.argv[2] || '.'
const { create, scenes } = await import(pathToFileURL(resolve(root, 'observe/scenes.mjs')))
const { Timeline } = await import(pathToFileURL(resolve(root, 'observe/history.mjs')))
const out = { node: process.version, cpu: cpus()[0].model, scenes: scenes.length, perTick: {}, budgetMs: 10 }
function run(id, record, n) {
  const t = new Timeline(create(id, 137))
  const begin = process.cpuUsage(),
    st = performance.now()
  for (let i = 0; i < n; i++) {
    if (record) t.advance()
    else t.w.step()
  }
  const elapsed = performance.now() - st,
    cpu = process.cpuUsage(begin)
  return { elapsedMs: elapsed / n, cpuMs: ((cpu.system + cpu.user) * 0.001) / n }
}
for (const [name, id, record] of [
  ['single', 1, false],
  ['wallHistory', 6, true],
  ['pairHistory', 5, true],
  ['plumeHistory', 13, true],
  ['learningHistory', 14, true],
]) {
  if (!scenes[id]) continue
  run(id, record, 450)
  const rates = Array.from({ length: 5 }, () => run(id, record, 1000))
  const median = (k) =>
    +rates
      .map((x) => x[k])
      .sort((a, b) => a - b)[2]
      .toFixed(5)
  out.perTick[name] = { elapsedMs: median('elapsedMs'), cpuMs: median('cpuMs') }
}
console.log(JSON.stringify(out, null, 2))
