// Matched removal of the *unidentified* direct contribution to launch.
// Do not silence the measured moisture receptors or the Janu population.
// The other pathways see exactly the same fields during this intervention.
const missing = Symbol('unroutedJanu')
export function omitDirectJanu(a) {
  const t = a.brain.environment.flight
  if (t[missing]) throw Error('重复移除寻水到起飞的直接项')
  const run = t.afferents
  t[missing] = run
  t.afferents = function (brain, s, cut) {
    const e = brain.environment,
      value = e.janu
    e.janu = 0
    try {
      return run.call(this, brain, s, cut)
    } finally {
      e.janu = value
    }
  }
  return () => {
    if (t[missing] !== run) throw Error('重复复接')
    t.afferents = run
    delete t[missing]
  }
}
