// Load the verified graph once in CLI experiments, shared across individuals.
import { loadGraph } from '../observe/world/node.mjs'
import { installGraph } from './rivals.mjs'
export const graph = await loadGraph()
installGraph(graph)
