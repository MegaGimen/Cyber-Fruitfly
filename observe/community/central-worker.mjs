import { Spatial } from '../../central/spatial.mjs'
import { prepareWorker } from '../../central/load.mjs'
import { serve } from './stream.mjs'
serve(Spatial)
prepareWorker()
