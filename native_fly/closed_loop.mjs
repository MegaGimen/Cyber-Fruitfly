import { createInterface } from 'node:readline'
import { reset, cycle } from './controller.mjs'
const lines = createInterface({ input: process.stdin, crlfDelay: Infinity })
for await (const line of lines) {
  const q = JSON.parse(line)
  if (q.start) {
    reset(q.start)
    continue
  }
  process.stdout.write(JSON.stringify(cycle(q)) + '\n')
}
