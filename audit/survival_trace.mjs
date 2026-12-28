// Observation only. A release to MN6/7 reaches the oral model on the
// following step. Count that step's source withdrawal independently from
// swallowing, which may be later. Accumulate in checkpointed metadata.
export function makeTrace(w, meta) {
  const a = w.flies[0],
    e = a.reproductive?.engagement
  if (a.sex !== 'M' || !e?.terminal || w.flies.length !== 1) return null
  const z = e.terminal,
    c = a.thirstCandidate.circuit
  const lips = [...c.g.byType.get('MN6'), ...c.g.byType.get('MN7')]
  if (lips.length !== 6) throw Error('Unregistered lip motor pool')
  const s = (meta.solitary ??= {
    fromMs: w.ms,
    ticks: 0,
    firstSpikeMs: null,
    firstLipDriveMs: null,
    firstOverlapMs: null,
    firstFoodMs: null,
    firstWaterMs: null,
    total: [0, 0],
    spikeTicks: 0,
    labellarTicks: 0,
    episodes: 0,
    prevActive: false,
    peakLabellar: 0,
    peakCurl: 0,
    peakAN: 0,
    peakAscending: 0,
    peerTouchTicks: 0,
    firstRecruitment: null,
    firstOverlap: null,
    sourceNL: [0, 0],
    sourceWithDriveNL: [0, 0],
    swallowedWithDriveNL: [0, 0],
    peakOverflow: 0,
    contactMismatch: 0,
  })
  const before = new Float64Array(w.food.length)
  let prior = 0,
    food = 0,
    water = 0
  const describe = () => ({
    ms: w.ms,
    bodyWater: a.thermal.water,
    energy: a.e,
    crop: a.digest.crop,
    p1: [...e.p1Current],
    an: [...e.an],
    anInput: [...z.ascending],
    aSP22: [...z.asp],
    activity: [...z.firing],
    lipMotor: lips.map((i) => c.v[i]),
    used: prior,
    curl: e.curl,
    foodNL: a.stats.foodNL,
    waterNL: a.stats.waterNL,
  })
  return {
    before() {
      prior = 0
      for (const i of lips) prior = Math.max(prior, c.aspDrive[i])
      before.set(a.stats.intakeBySource)
      food = a.stats.foodNL
      water = a.stats.waterNL
    },
    after() {
      s.ticks++
      s.total[0] = z.total[0]
      s.total[1] = z.total[1]
      s.peerTouchTicks = z.peerTouchTicks
      if (z.events[0] + z.events[1] > 0) {
        s.firstSpikeMs ??= w.ms
        s.firstRecruitment ??= describe()
        s.spikeTicks++
      }
      s.peakLabellar = Math.max(s.peakLabellar, prior)
      s.peakCurl = Math.max(s.peakCurl, e.curl)
      s.peakOverflow = Math.max(s.peakOverflow, a.thermal.fluid.overflow)
      for (let j = 0; j < e.an.length; j++) {
        s.peakAN = Math.max(s.peakAN, e.an[j])
        s.peakAscending = Math.max(s.peakAscending, z.ascending[j])
      }
      if (a.stats.foodNL > food) s.firstFoodMs ??= w.ms
      if (a.stats.waterNL > water) s.firstWaterMs ??= w.ms
      const active = prior > 1e-5 // Reporting precision only, as in solitary_history.
      if (active) {
        s.firstLipDriveMs ??= w.ms
        s.labellarTicks++
        if (!s.prevActive) s.episodes++
        s.swallowedWithDriveNL[0] += a.stats.foodNL - food
        s.swallowedWithDriveNL[1] += a.stats.waterNL - water
      }
      s.prevActive = active
      for (let j = 0; j < before.length; j++) {
        const draw = a.stats.intakeBySource[j] - before[j]
        if (!draw) continue
        if (draw < 0 || a.jaw.last?.index !== j || !a.jaw.last?.valve) s.contactMismatch++
        const channel = +w.food[j].pure
        s.sourceNL[channel] += draw
        if (active) {
          s.firstOverlapMs ??= w.ms
          s.firstOverlap ??= describe()
          s.sourceWithDriveNL[channel] += draw
        }
      }
      if (!Number.isFinite(s.peakLabellar + s.peakAN + s.peakAscending + s.peakCurl + s.peakOverflow))
        throw Error('Nonfinite oral or ascending trace')
    },
  }
}
