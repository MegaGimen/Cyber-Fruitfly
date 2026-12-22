import sensors from './foreleg_ids.json' with { type: 'json' }
import leg from './leg_ids.json' with { type: 'json' }
const groups = sensors.indices
const ofType = (prefix) =>
  Object.keys(groups)
    .filter((k) => k.startsWith(prefix))
    .flatMap((k) => groups[k])
export const vAB = ['AN09B017e', 'AN09B017f', 'AN09B017g']
export const P1Types = Object.keys(groups).filter((k) => k.startsWith('pC1_'))
export const malTypes = Object.keys(groups).filter((k) => k.startsWith('mAL_m'))
export const sensory_F = [...groups.LgLG5, ...groups.LgLG8]
export const sensory_M = [...groups.LgLG6, ...groups.LgLG7]
const front = (name) => ['1L', '1R'].flatMap((q) => leg.indices[name + '_' + q])
export const channel = {
  ...groups,
  vAB3: vAB.flatMap((k) => groups[k]),
  vAB3ef: vAB.slice(0, 2).flatMap((k) => groups[k]),
  mAL: ofType('mAL_m'),
  pC1cluster: ofType('pC1_'),
  F: sensory_F,
  M: sensory_M,
  FB: front('LgLG1b'),
  MA: front('LgLG1a'),
  PPN1: leg.indices.AN05B102a,
}
export function checkSensory(g) {
  for (const [k, indices] of Object.entries(groups))
    for (const [j, i] of indices.entries()) {
      if (
        g.ids[i] !== sensors.ids[k][j] ||
        !!g.motor[i] ||
        !!g.sensory[i] !== (k.startsWith('LgLG') || k.startsWith('ORN_'))
      )
        throw Error('身体和感觉编号不匹配 ' + k)
    }
}
