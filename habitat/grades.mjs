// Independent read-only graders. A biological boundary condition never
// imports this file. The grader cannot change or restart a trial.
export const hours = 3600
export function interventions(state, index) {
  const t = state.flies[index]
  const list = t.monitor?.eventTimes ?? []
  return list.map((e, k) => {
    const end = list[k + 1]?.at ?? state.ms / 1000
    const key = (x) => x != null && x >= e.at && x < end
    return {
      at: e.at / 3600,
      kind: e.type,
      motion: key(e.firstMove),
      food: key(e.tookFood),
      water: key(e.tookWater),
      contrast: e.exposed,
      latency: key(e.firstSip) ? e.firstSip - e.at : null,
    }
  })
}
export function grade(state, seconds = 48 * hours) {
  return state.flies.map((t, index) => {
    const errors = []
    const m = t.monitor
    if (!t.alive || t.death) errors.push(t.death ?? 'dead')
    if (state.ms < 1000 * seconds) errors.push('short')
    if (!(state.maxError < 1e-5)) errors.push('conservation')
    if (!(t.fluid.spentEnergy > 0 && t.budget.basal > 0)) errors.push('unpaid')
    if (!(m.maxHold < 60 && m.jammed < 60)) errors.push('jam')
    if (!(t.meals >= 2)) errors.push('food')
    if (!(t.drinks >= 2)) errors.push('waterSessions')
    if (!(t.asleep > 0 && m.firstSit != null && m.firstWake > m.firstSit)) errors.push('sleepWake')
    const events = interventions(state, index)
    const changes = events.filter((e) => e.kind === 'remove' || e.kind === 'move')
    const responses = changes.filter((e) => e.motion && (e.food || e.water))
    if (!responses.some((e) => e.at >= 24)) errors.push('replenishment')
    const threat = events.filter((e) => e.kind === 'shadow')
    if (!threat.some((e) => e.contrast > 0 && e.motion)) errors.push('challenge')
    return { index, success: !errors.length, errors, interventions: events }
  })
}
