import { Observation } from '../../integrated/room.mjs'
import { prepareWorker } from '../../central/load.mjs'
import { serve } from './stream.mjs'
serve(Observation)
prepareWorker()
