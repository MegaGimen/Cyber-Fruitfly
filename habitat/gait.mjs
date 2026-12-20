// Numerical quadrature of steady tarsal impulses over the published leg circuit.
// No scene, animal position, resource or required trajectory enters these tables.
import { treadmill } from '../motor/assays.mjs'
import { writeFile } from 'node:fs/promises'
const a = [0, 0.1, 0.15, 0.175, 0.2, 0.225, 0.25, 0.3, 0.375, 0.45, 0.6, 0.75, 1]
const b = [
  -1.5, -1.2, -1, -0.8, -0.6, -0.45, -0.3, -0.2, -0.1, -0.05, 0, 0.05, 0.1, 0.2, 0.3, 0.45, 0.6, 0.8, 1, 1.2,
  1.5,
]
const mean = (v) => v.reduce((s, x) => s + x) / v.length
const data = a.map((v) =>
  b.map((t) => {
    const y = treadmill({}, v, t)
    return [y.left, y.right, mean(y.stance), mean(y.hz), mean(y.recruit)]
  }),
)
console.log(a.map((v, i) => [v, ...data[i][10].map((x) => +x.toFixed(3))]))
await writeFile(
  new URL('gait.json', import.meta.url),
  JSON.stringify({ advance: a, steering: b, columns: ['left', 'right', 'stance', 'Hz', 'recruit'], data }) +
    '\n',
)
