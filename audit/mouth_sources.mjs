// The old noLab projection cut and a complete motor-neuron silencing
// experiment are deliberately separate. A second neural projection can
// still supply the same membrane in the first arm.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync, existsSync, writeFileSync, renameSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
const opt = (k, d) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : d)
const file = opt('--out'),
  root = resolve(opt('--source', '.')),
  mode = opt('--mode', 'motor')
assert.ok(file && !existsSync(file) && ['motor', 'source', 'orientation', 'solo', 'junction'].includes(mode))
const git = (...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8' }).trim()
const clean = () => git('status', '--porcelain', '--untracked-files=no') === ''
const load = (k) => import(pathToFileURL(resolve(root, k)).href)
const db = (k) => JSON.parse(readFileSync(resolve(root, 'thirst_circuit', k + '.json')))
const { prepare } = await load('integrated/room_catalog.mjs')
const { CandidateRoom, UnifiedLocalCircuit, UNIFIED_G: g } = await load('thirst_circuit/candidate.mjs')
const { IntakeLedger } = await load('labella/ledger.mjs')
const { convergenceCurrent } = await load('thirst_circuit/court_projection.mjs')
const social = db('social'),
  inputs = db('court_inputs'),
  terminal = db('engagement')
const digest = () => createHash('sha256')
const { abs, max } = Math
const ids = (...types) => types.flatMap((t) => g.byType.get(t).map((i) => g.nodes[i].bodyId))
const peak = (v, index) => index.reduce((x, i) => max(x, v[i]), 0)
const pc = social.groups.pc.flatMap((n, i) => (social.cells[n][1].startsWith('pC1_16') ? [i] : []))
const asp = terminal.groups.asp.map((i) => terminal.cells[i][0])
const smp = inputs.groups.middle.flatMap((n, i) => (inputs.cells[n][1] === 'SMP550' ? [i] : []))
const smpIDs = smp.map((i) => inputs.cells[inputs.groups.middle[i]][0])
const s389 = g.byType.get('SMP389_b')
const lab = [...g.byType.get('MN6'), ...g.byType.get('MN7')]
const v5 = g.byType.get('VP5+Z_adPN')
assert.ok(pc.length && smp.length && s389.length && lab.length === 6 && asp.length === 2)
const checks = {},
  evidence = {},
  arms = {}
const r = {
  gitHead: git('rev-parse', 'HEAD'),
  gitDirty: !clean(),
  harness: digest()
    .update(readFileSync(new URL(import.meta.url)))
    .digest('hex'),
  complete: false,
  mode,
  scope:
    'Solo release. 40 original central cell pairs to the labellar motor pools can be silenced with fixed denominator. A separate courtship axon still reaches the same cells. No messages to the sensory or motor cells in motion trials. Development scenes.',
  ids: { VP5: ids('VP5+Z_adPN'), SMP389: ids('SMP389_b'), SMP550: smpIDs, asp, lab: ids('MN6', 'MN7') },
  checks,
  evidence,
  arms,
}
assert.ok(!r.gitDirty)
function save() {
  writeFileSync(file + '.work', JSON.stringify(r, null, 2) + '\n')
  renameSync(file + '.work', file)
}
function run(name, scene, project = false, cut = {}, ticks = 150, silence = []) {
  const w = new CandidateRoom(prepare(scene), { cut })
  assert.equal(w.flies.length, 1)
  const a = w.flies[0],
    t = a.thirstCandidate,
    c = t.circuit,
    e = a.reproductive.engagement,
    z = e.terminal,
    cd = t.court
  const ledger = new IntakeLedger(w)
  let edges = 0,
    weight = 0,
    removedPairs = 0,
    removedContacts = 0
  if (project) {
    const incoming = g.incoming.map((row, i) =>
      !lab.includes(i)
        ? row
        : row.map(([pre, x]) => {
            edges++
            weight += abs(x)
            return [pre, 0]
          }),
    )
    c.g = { ...g, incoming }
    assert.equal(c.g.inSum, g.inSum)
  }
  if (silence.length) {
    const incoming = c.g.incoming.map((row, i) =>
      v5.includes(i)
        ? row.map(([j, n]) => {
            if (!silence.includes(g.nodes[j].type)) return [j, n]
            removedPairs++
            removedContacts += abs(n)
            return [j, 0]
          })
        : row,
    )
    c.g = { ...c.g, incoming }
    assert.equal(c.g.inSum, g.inSum)
    assert.ok(removedPairs > 0)
  }
  const body = digest(),
    brain = digest(),
    first = {},
    maxima = {},
    frames = []
  let total = 0
  for (let i = 0; i < ticks; i++) {
    w.step()
    ledger.tick(w)
    const q = cd.convergence
    const row = {
      moist: max(...c.ir68),
      VP5: peak(c.v, v5),
      SMP389: peak(c.v, s389),
      SMP550: peak(q.membrane, smp),
      convergence: max(...pc.map((j) => convergenceCurrent('pc', j, q.output.pc))),
      pc16: peak(cd.pc, pc),
      pC1AndRelays: max(...e.p1Current),
      sensoryToASP: max(...z.synaptic),
      contactSum: max(...z.asp),
      spikes: z.total[0] + z.total[1],
      courtToLab: peak(c.aspDrive, lab),
      motor: peak(c.v, lab),
      MN9: c.mn9,
      hinge: a.brain.mouth.hinge,
      left: a.brain.mouth.lab[0],
      right: a.brain.mouth.lab[1],
      opening: a.brain.mouth.open,
      water: a.stats.waterNL,
      food: a.stats.foodNL,
      curl: e.curl,
      emission: cd.songActivity,
      partnerContact: z.peerTouchTicks,
    }
    let event = false
    for (const [k, value] of Object.entries(row)) {
      assert.ok(Number.isFinite(value), k)
      if (value > 1e-5 && first[k] === undefined) {
        first[k] = w.ms
        event = true
      }
      maxima[k] = max(maxima[k] ?? -Infinity, value)
    }
    total = a.stats.intakeBySource.reduce((n, x) => n + x, 0)
    const u = [
      a.x,
      a.y,
      a.z,
      a.yaw,
      a.proboscis,
      row.left,
      row.right,
      row.hinge,
      row.water,
      row.food,
      total,
      e.curl,
    ]
    assert.ok(u.every(Number.isFinite))
    body.update(JSON.stringify(u))
    brain.update(new Uint8Array(c.v.buffer)).update(JSON.stringify(row))
    if (!i) r.columns = ['ms', ...Object.keys(row)]
    if (event || i % 10 === 9 || i === ticks - 1)
      frames.push([w.ms, ...Object.values(row)].map((x) => +x.toFixed(8)))
  }
  arms[name] = {
    scene,
    project,
    cut,
    ticks,
    edges,
    weight,
    ...(silence.length ? { silence, removedPairs, removedContacts } : {}),
    first,
    maxima,
    frames,
    total,
    waterNL: a.stats.waterNL,
    foodNL: a.stats.foodNL,
    body: body.digest('hex'),
    brain: brain.digest('hex'),
    ledgerError: ledger.error,
  }
  console.log(
    name,
    edges,
    first.spikes,
    first.courtToLab,
    first.water,
    maxima.spikes,
    total.toFixed(5),
    maxima.curl.toFixed(4),
  )
  save()
}
const exact = (a, b) => a.brain === b.brain && a.body === b.body
if (mode === 'motor') {
  const plan = {
    normal: [false, {}],
    local: [true, {}],
    noOral: [true, { aspOral: true }],
    asp: [true, { aSP22: true }],
    aspIds: [true, { bodyIds: asp }],
    full: [false, { MN6: true, MN7: true }],
    fullIds: [false, { bodyIds: r.ids.lab }],
    reconnect: [false, {}],
  }
  for (const [k, [proj, cut]] of Object.entries(plan)) run(k, 'pool', proj, cut)
  checks.control = arms.normal.waterNL > 0.3 && exact(arms.normal, arms.reconnect)
  checks.sameMotor = exact(arms.full, arms.fullIds)
  checks.sameASP = exact(arms.asp, arms.aspIds)
  checks.completeBlock = arms.full.maxima.motor === 0 && arms.full.total === 0
  checks.noBoth = arms.noOral.total === 0 && arms.noOral.maxima.motor === 0
  checks.projections =
    arms.local.edges === lab.reduce((n, i) => n + g.incoming[i].length, 0) && arms.local.total === 0
  evidence.noSoloTransfer = arms.local.maxima.courtToLab === 0 && arms.normal.maxima.courtToLab === 0
  evidence.noSoloSpikes = arms.normal.maxima.spikes === 0 && arms.local.maxima.spikes === 0
} else if (mode === 'junction') {
  // Do not infer the sensory source from the name of a projection neuron.
  // Test both convergent modalities with the rest of the preparation live.
  const water = ['LB3a'],
    humidity = ['HRN_VP4', 'HRN_VP5']
  for (const [name, cuts] of Object.entries({
    available: [],
    water,
    humidity,
    both: [...water, ...humidity],
    restore: [],
  }))
    run(name, 'pool', true, {}, 110, cuts)
  run('noAntennae', 'pool', true, { hygro: true }, 110)
  run('noChemistry', 'pool', true, { taste: true }, 110)
  checks.additive =
    arms.water.removedPairs + arms.humidity.removedPairs === arms.both.removedPairs &&
    arms.water.removedContacts + arms.humidity.removedContacts === arms.both.removedContacts
  checks.originalProjection = Object.values(arms).every((q) => q.edges === arms.available.edges)
  checks.restore = exact(arms.available, arms.restore)
  evidence.noSpuriousDrive = Object.values(arms).every((q) => q.maxima.spikes === 0 && q.total === 0)
} else if (mode === 'source') {
  const plan = {
    normal: {},
    SMP550: { SMP550: true },
    without550: { bodyIds: smpIDs },
    SMP389: { SMP389_b: true },
    without389: { bodyIds: r.ids.SMP389 },
    pn: { 'VP5+Z_adPN': true },
    pnIDs: { bodyIds: r.ids.VP5 },
    dry: { hygro: true },
    odour: { smell: true },
    image: { blind: true },
    P1: { P1: true },
    an: { songAN: true },
    projection: { courtFrom_head: true },
  }
  for (const [k, cut] of Object.entries(plan)) run(k, 'pool', true, cut, 110)
  for (const [label, body, readout] of [
    ['SMP389', 'without389', 'SMP389'],
    ['SMP550', 'without550', 'SMP550'],
    ['pn', 'pnIDs', 'VP5'],
  ])
    checks[label] =
      arms[label].maxima[readout] === 0 && arms[body].maxima[readout] === 0 && exact(arms[label], arms[body])
  evidence.noSoloTransfer = arms.normal.maxima.courtToLab === 0 && arms.normal.total === 0
} else if (mode === 'solo') {
  for (const id of ['pool', 'openFed', 'dropSip', 'dropHalf', 'dropFruit', 'life']) run(id, id, false, {}, 300)
  checks.intact = arms.pool.waterNL > 0.3 && arms.dropHalf.foodNL > 1 && arms.dropSip.waterNL > 0.3
  evidence.noSoloTransfer = Object.values(arms).every((a) => a.maxima.courtToLab === 0)
  evidence.noSoloSpikes = Object.values(arms).every((a) => a.maxima.spikes === 0)
} else {
  r.scope = 'Isolated 400 ms opposing relative humidity steps. No chemical pulse or motor input.'
  const plan = {
    wet: [0.9, [80, 55]],
    reverse: [0.9, [55, 80]],
    sated: [0, [85, 60]],
    dry: [0.5, [20, 50]],
    blank: [0.9, [85, 85]],
    off: [0.9, [80, 55], { hygro: true }],
    pn: [0.9, [80, 55], { VP_PN: true }],
    dn: [0.9, [80, 55], { DNa02: true }],
    smp: [0.9, [80, 55], { SMP389_b: true }],
    ids: [0.9, [80, 55], { bodyIds: r.ids.SMP389 }],
  }
  for (const [key, [thirst, humidity, cut = {}]] of Object.entries(plan)) {
    const c = new UnifiedLocalCircuit()
    for (let j = 0; j < 40; j++)
      c.step({ thirst, humidity }, { akh: 0, insulin: 0 }, { brain: { alarm: 0 } }, cut, 0.01)
    const row = {
      thirst,
      humidity,
      cut,
      turn: c.dna02Turn,
      diff: c.dna02Diff,
      relay: peak(c.v, s389),
      common: peak(c.vMean, s389),
      pn: peak(c.v, v5),
    }
    arms[key] = row
    console.log(key, row.turn.toFixed(6), row.relay.toFixed(6))
  }
  checks.moist = arms.wet.turn > 0 && arms.reverse.turn < 0
  checks.sated = arms.sated.turn < 0
  checks.dry = arms.dry.turn < 0
  checks.quiet = [arms.blank, arms.off, arms.pn, arms.dn].every((a) => abs(a.turn) < 1e-4)
  checks.shared = [arms.smp, arms.ids].every((q) => q.relay === 0 && q.common === 0)
}
if (mode !== 'orientation')
  checks.accounting = Object.values(arms).every((x) => x.ledgerError < 1e-5 && x.maxima.partnerContact === 0)
assert.ok(clean() && git('rev-parse', 'HEAD') === r.gitHead)
r.complete = true
r.allPassed = [...Object.values(checks), ...Object.values(evidence)].every(Boolean)
console.log(checks, evidence)
save()
if (!r.allPassed) process.exitCode = 1
