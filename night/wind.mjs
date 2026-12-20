// The three axes are mechanical geometry probes, not three assigned
// Johnston organ subtypes. Only arista deflection reaches WindCircuit.
import { attachImpulse } from './impact.mjs'
import { conduct } from './assay.mjs'
import { WindCircuit } from '../motor/periphery.mjs'
import geo from './arista.json' with { type: 'json' }
import response from '../results/night/currents.json' with { type: 'json' }
import { fileURLToPath } from 'node:url'
const { sin, cos, sqrt } = Math
const scale = response.gains[2]
class RelativeFlow extends WindCircuit {
  constructor(params) {
    super()
    this.axis = geo.axes.indexOf(params.axis ?? 'extend')
    if (this.axis < 0) throw RangeError('missing antennal axis')
    this.signal = [0, 0]
    this.power = params.windGain ?? 1
  }
  sense(a, env, s, cut) {
    // Use force projections in a level, yaw-aligned frame. Relative air
    // motion is measured at the appendage, including the fly's motion.
    const u = a.body.vx - env.windX,
      v = a.body.vy - env.windY,
      w = a.vz - (env.windZ ?? 0)
    const c = cos(a.yaw),
      t = sin(a.yaw)
    const fore = c * u + t * v,
      lateral = -t * u + c * v
    for (let j = 0; j < 2; j++) {
      const [x, y, z] = geo.ensemble.unit[j][this.axis]
      this.signal[j] = fore * x + lateral * y + w * z
    }
    super.sample(this.signal, s.stroke, cut)
    for (let i = 0; i < this.vertical.length; i++) this.vertical[i] *= s.dim * this.power
    for (let i = 0; i < this.bank.length; i++) this.bank[i] *= s.dim
    s.windSense = this
  }
}
export function attachWind(w, params = {}) {
  attachImpulse(w, params)
  for (const a of w.flies) {
    const feedback = a.thorax.feedback.bind(a.thorax)
    const organs = new RelativeFlow(params)
    a.thorax.airflow = organs
    a.thorax.feedback = (v, s, cut) => {
      feedback(v, s, cut)
      organs.sense(v, w.env, s, cut)
    }
  }
  return w
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const cases = []
  for (const seed of [40000, 40173, 40346]) {
    for (const [mode, p] of Object.entries({
      direct: {},
      moderate: { windGain: sqrt(scale) },
      matched: { windGain: scale },
      reversed: { axis: 'twist', windGain: sqrt(scale) },
      lateral: { axis: 'abduct', windGain: sqrt(scale) },
      sensory: { noReaction: true, windGain: sqrt(scale) },
      dusk: { windGain: sqrt(scale) },
    }))
      cases.push({
        seed,
        gust: 0,
        seconds: 75,
        light: 0,
        mode,
        params: { gain: 0.5, ...p },
        ...(mode === 'dusk' ? { edge: 4 } : {}),
      })
  }
  await conduct('wind', cases, attachWind)
}
