// One experimental timing schedule, used for the original free trial
// and for a separate height-constrained preparation. Preserve both.
import assert from 'node:assert/strict'
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'
import { receptor } from '../learning/memory.mjs'
import { odors } from '../learning/experience.mjs'
const dm1 = odors.map((odor) => receptor(odor)[0])
const air = [
  [1, 0],
  [0, 1],
  [0, 0],
]
const mean = (arr) => arr.reduce((s, x) => s + x, 0) / arr.length
export function runConditioningArm(arm, first, seed = 71643, fixture = false, Room = CandidateRoom) {
  const cfg = {
    seed,
    food: [{ x: 4000, y: 0, r: 1500, units: 30, molarity: 0.7, aroma: 0 }],
    flies: [{ sex: 'M', energy: 0.32, water: 0.94, x: -3, y: 0, yaw: 0 }],
  }
  // An external mechanical constraint in the apparatus arm only. The
  // arena plane, translational motion, muscles and leg/lip contacts all
  // remain live. Zero vertical travel represents a thoracic height guide.
  // No internal reward, crop content, actuator or yaw can be assigned here.
  if (fixture) cfg.limits = { x: 52, y: 32, z: 0 }
  const w = new Room(cfg)
  const exposures = []
  if (arm === 'frozen') {
    w.cut.frozen = true
    w.dark.frozen = true
  }
  const a = w.flies[0]
  const m = a.memory
  const expose = (ms, l = 2, r = l, sugar = false) => {
    w.carrier = { left: air[l], right: air[r], dm1 }
    w.food[0].x = sugar ? 0 : 4000
    const observation = {
      begin: w.ms,
      duration: ms,
      odor: [l, r],
      solutionPresent: sugar,
      air: 0,
      pads: 0,
      lips: 0,
      minZ: Infinity,
      maxZ: -Infinity,
      peakMN9: 0,
      peakOpen: 0,
      firstFoot: null,
      firstLip: null,
      firstDraw: null,
      firstSwallow: null,
      drawn: a.stats.intakeBySource[0],
      swallowed: a.stats.foodNL,
    }
    const end = w.ms + ms
    let rew = 0
    let yaw = 0
    let steer = 0
    while (w.ms < end) {
      const dt = w.stepUntil(end) * 0.001
      const q = observation
      q.minZ = Math.min(q.minZ, a.z)
      q.maxZ = Math.max(q.maxZ, a.z)
      q.air += +!!a.thorax.activeFlight
      if (a.pads.last?.hit.includes(0)) {
        q.pads++
        q.firstFoot ??= w.ms
      }
      if (a.jaw.last?.hit.includes(0)) {
        q.lips++
        q.firstLip ??= w.ms
      }
      if (a.stats.intakeBySource[0] > q.drawn) q.firstDraw ??= w.ms
      if (a.stats.foodNL > q.swallowed) q.firstSwallow ??= w.ms
      q.peakMN9 = Math.max(q.peakMN9, a.thirstCandidate.circuit.mn9)
      q.peakOpen = Math.max(q.peakOpen, a.brain.mouth.open)
      rew += m.reward * dt
      yaw += a.turn * dt
      steer += a.brain.steer * dt
    }
    observation.drawn = a.stats.intakeBySource[0] - observation.drawn
    observation.swallowed = a.stats.foodNL - observation.swallowed
    observation.reward = rew
    exposures.push(observation)
    return { rew, yaw, steer }
  }
  let rewardDelivered = 0
  for (let k = 0; k < 2; k++) {
    const rev = !!(k % 2)
    for (const give of [rev, !rev]) {
      const l = give ? first : 1 - first
      if (arm === 'unpaired_matched') {
        // Equal sugar reward duration delivered strictly in odor-free clean air (temporal offset!)
        expose(750, 2, 2, false)
        if (give) {
          rewardDelivered += expose(1500, 2, 2, true).rew
          expose(750, 2, 2, false)
        }
        expose(1500, l, l, false)
      } else {
        expose(750)
        rewardDelivered += expose(1500, l, l, give && arm !== 'unpaired_no_reward').rew
      }
    }
  }
  const p0 = +m.probe(0).toFixed(5)
  const p1 = +m.probe(1).toFixed(5)
  const delta0minus1 = +(p0 - p1).toFixed(5)
  // Unrewarded split-stream behavioral turn test (left/right counterbalanced)
  const pairTurn = []
  for (const flank of [0, 1]) {
    expose(690, 2, 2, false)
    const l = flank ? 1 - first : first
    const t = expose(590, l, 1 - l, false)
    const polarity = flank ? -1 : 1
    pairTurn.push({
      left: l,
      turnTowardFirst: +(t.yaw * polarity).toFixed(5),
      steerTowardFirst: +(t.steer * polarity).toFixed(5),
    })
  }
  const meanTurnTowardFirst = +mean(pairTurn.map((x) => x.turnTowardFirst)).toFixed(5)
  const meanSteerTowardFirst = +mean(pairTurn.map((x) => x.steerTowardFirst)).toFixed(5)
  const changed = m.mb.changes().reduce((s, r) => s + r.n, 0)
  assert.ok(w.maxError < 1e-5, `conditioning ${arm}/${first} maxError=${w.maxError}`)
  const row = {
    arm,
    first,
    fixture,
    exposures,
    foodNL: +a.stats.foodNL.toFixed(4),
    rewardDelivered: +rewardDelivered.toFixed(5),
    writes: m.writes,
    changed,
    probe0: p0,
    probe1: p1,
    delta0minus1,
    meanTurnTowardFirst,
    meanSteerTowardFirst,
    pairTurn,
    maxError: w.maxError,
  }
  globalThis.gc?.()
  return row
}
