// Use the same traced path as the whole-graph chamber. Export only
// contacts. Activity will come from the local OA population in this model.
import { loadGraph } from '../observe/world/node.mjs'
import { extractCircuit } from '../motor/maintenance.mjs'
import { writeFile } from 'node:fs/promises'
const graph = await loadGraph(true)
const circuit = extractCircuit(graph)
const body = {}
for (const row of Object.values(circuit.groups)) for (const i of row) body[i] = graph.ids[i]
const data = { ...circuit, body }
for (const [name, path] of Object.entries(data.paths))
  console.log(
    name,
    path.length,
    path.reduce((a, b) => a + b[2], 0),
  )
await writeFile(new URL('./modulation.json', import.meta.url), JSON.stringify(data) + '\n')
