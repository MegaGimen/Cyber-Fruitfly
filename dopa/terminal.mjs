// A scope-limited terminal perturbation. The measurement is integrated
// GCaMP fluorescence. The mapping to released transmitter is a hypothesis.
import data from '../results/unified/dopa/measured.json' with { type: 'json' }
import { JointAfferents } from '../dew/receptor.mjs'
import { sugar } from '../sap/domain.mjs'

function dose(mM, condition) {
  const item = data.terminal.table.find((q) => q.mM === mM && q.condition === condition)
  if (!item) throw Error('该条件没有实测药浴数据')
  return item.mid
}
export function factor(mM, arm) {
  if (arm === 'before' || arm === 'wash') return 1
  const da = () => dose(mM, 'dopamine')
  switch (arm) {
    case 'again':
      return da()
    case 'againstSaline':
      return da() / dose(mM, 'saline')
    case 'againstBlank':
      return (da() * dose(0, 'saline')) / (dose(mM, 'saline') * dose(0, 'dopamine'))
    default:
      return dose(mM, arm)
  }
}
export class LabellarBath extends JointAfferents {
  constructor({ dose, arm, ...opts }) {
    super({ ...opts, state: 'off' })
    this.gain = factor(dose, arm)
    this.dose = dose
    // Use a private terminal table per preparation. Input conductances,
    // foot and water cells, spike timing and motor readout are unchanged.
    this.original = this.original.slice()
    for (const k of sugar) this.original[k] *= this.gain
  }
}
