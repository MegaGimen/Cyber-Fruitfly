import { CandidateObservation as Observation } from '../../thirst_circuit/candidate.mjs'
import { prepareWorker } from '../../central/load.mjs'
import { serve } from './stream.mjs'
serve(Observation)
prepareWorker()
