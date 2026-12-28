import { CandidateObservation as Observation } from '../../thirst_circuit/candidate.mjs'
import { inputStats } from '../../thirst_circuit/peer_cord.mjs'
import { serve } from './stream.mjs'

serve(Observation)
// Preserve the page handshake. The sensory CSR and its immutable ID mapping
// ship in this script. No network shards or opaque disk cache are needed.
const forward = self.onmessage
self.onmessage = (event) => {
  if (event.data.cns === 'begin') {
    postMessage({
      cns: 'ready',
      source: 'peripheral',
      stats: inputStats,
      hits: 0,
      downloaded: 0,
      resident: true,
    })
    return
  }
  if (event.data.cns || event.data.graph)
    throw Error('The integrated observation worker uses its embedded sensory projection')
  return forward(event)
}
