// Neural preparation. Stimulate only a taste surface at known concentrations,
// retain all cells and original contact denominators in every intervention.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, existsSync, renameSync } from 'node:fs'
import { UnifiedLocalCircuit, UNIFIED_G as g } from '../thirst_circuit/candidate.mjs'
import data from '../thirst_circuit/taste_feedback.json' with { type: 'json' }
import { terminalRelease } from '../thirst_circuit/taste_feedback.mjs'
const out = process.argv[process.argv.indexOf('--out') + 1]
assert.ok(process.argv.includes('--out') && !existsSync(out))
const { abs, max } = Math
const git = (...cmd) => execFileSync('git', cmd, { encoding: 'utf8' }).trim()
const sha = () => createHash('sha256')
const r = {
  gitHead: git('rev-parse', 'HEAD'),
  gitDirty: !!git('status', '--porcelain', '--untracked-files=no'),
  harness: sha()
    .update(readFileSync(new URL(import.meta.url)))
    .digest('hex'),
  complete: false,
  scope:
    'Isolated chemical inputs to the actual shared rate circuit. Exposure-continuation uses the measured end-of-train receptor state, with central neurons initially at rest. Rates, motor activity and free withdrawal are distinct outcomes. Axon and transmitter assignments remain predictions.',
  stages: {},
  checks: {},
  effects: {},
}
function save() {
  writeFileSync(out + '.part', JSON.stringify(r, null, 2) + '\n')
  renameSync(out + '.part', out)
}
const series = [
  'LgAG2',
  'LgLG4',
  'LB3a',
  'LB3b',
  'LB3c',
  'DNg103',
  'AN27X021',
  'AN01B004',
  'GNG250',
  'DNg60',
  'GNG458',
  'GNG353',
  'DNge174',
  'DNge173',
  'GNG108',
  'GNG143',
  'GNG588',
  'MN9',
  'MN6',
  'MN7',
]
const slots = Object.fromEntries(series.map((t) => [t, Array.from(g.byType.get(t) ?? [])]))
const peak = (v, indices) => indices.reduce((q, i) => max(q, v[i]), 0)
const bodyIds = (k) => slots[k].map((i) => g.nodes[i].bodyId)
const rnd = (x) => +x.toFixed(9)
const plans = {
  intact: {},
  noDN: { DNg103: true },
  noAN: { AN27X021: true },
  noGNG: { GNG250: true },
  noReturn: { noTasteReturn: true },
  dnOutput: { noDNReturn: true },
  anOutput: { noANReturn: true },
  noCells: { tasteFeedbackCells: true },
  byId: { bodyIds: bodyIds('DNg103') },
  reconnect: {},
}
let duplicate = 0,
  registered = 0,
  terminal = 0
const seen = new Set()
for (const [i, j, n] of data.edges) {
  if (seen.has(i + '>' + j)) duplicate++
  seen.add(i + '>' + j)
  const target = g.gng458Mask[j] || g.bluebellMask[j] ? g.locoIncoming[j] : g.incoming[j]
  assert.equal(target.filter(([k, w]) => k === i && w === n * g.nodes[i].sign).length, 1)
  registered++
  if (data.terminals.includes(j)) terminal++
}
const post = Array.from(g.inSum)
r.anatomy = { registered, terminal, duplicate, byType: data.contacts }
r.checks.unique = registered === 829 && duplicate === 0 && new Set(g.nodes.map((n) => n.bodyId)).size === g.n
r.checks.dimensions =
  data.terminals.length === 64 &&
  data.nodes.length === 6 &&
  slots.DNg103.length === 2 &&
  slots.AN27X021.length === 2 &&
  slots.GNG250.length === 2
// Charge injection only for a terminal-level identity check. A separate
// preparation below uses actual sensory currents without direct stimulation.
{
  const from = new Float64Array(g.n),
    raw = new Float64Array(g.n)
  for (const i of slots.DNg103) from[i] = 1
  const c = new UnifiedLocalCircuit()
  const drive = (flag) => {
    const value = raw.slice()
    for (const j of data.terminals) value[j] = 1
    terminalRelease(c, from, value, flag, () => false)
    return value
  }
  const v = drive({}),
    off = drive({ noDNReturn: true })
  r.checks.returnBlocked = data.terminals.every((i) => off[i] === 1 && v[i] >= 0 && v[i] <= 1)
  r.checks.onlyReleases = [...v].every((x, i) => data.terminals.includes(i) || x === 0)
  r.checks.physicalEdgeCounts = data.terminals.every((i) => {
    const w = g.incoming[i].filter(([j]) => slots.DNg103.includes(j)).reduce((q, [, w]) => q - w, 0)
    const den = data.loads.find(([j]) => i === j)[1]
    return abs(v[i] - 1 / (1 + w / den)) < 1e-12
  })
}
function trial(surface, cut, late = false) {
  const s = {
    native: 1,
    thirst: 0.7,
    humidity: [50, 50],
    crop: 0,
    tarsal: [0, 0, 0, 0, 0, 0],
    waterPads: [0, 0],
    waterLips: [0, 0],
    sweetLips: [0, 0],
    sweetLipsMM: [1000, 1000],
    distalMM: [0, 0, 0, 0, 0, 0],
    fourthMM: [0, 0, 0, 0, 0, 0],
  }
  const c = new UnifiedLocalCircuit()
  const arm = { surface, cut, late, peak: {}, last: {}, post: {}, units: [], mean: {} }
  const digest = sha()
  if (late) for (const v of [c.gustation.adapt, c.gustation.fourthAdapt, c.gustation.lipAdapt]) v.fill(7)
  for (let tick = 0; tick < 100; tick++) {
    if (tick === 0 || tick === 60) {
      const on = +(tick === 0)
      if (surface === 'leg') {
        s.distalMM.fill(1000 * on)
        s.fourthMM.fill(1000 * on)
      }
      if (surface === 'lip') s.sweetLips.fill(on)
      if (surface === 'water') s.waterLips.fill(on)
    }
    c.step(s, { akh: 0.4, insulin: 0.5 }, { brain: { alarm: 0 } }, cut, 0.01)
    const raw = {
      legRaw: peak(c.gustation.tarsal, [0, 1, 2, 3, 4, 5]),
      lipRaw: max(...c.gustation.sweet),
      waterRaw: max(...c.gustation.water),
    }
    const y = {
      ...raw,
      ...Object.fromEntries(series.map((k) => [k, peak(c.v, slots[k])])),
      hinge: c.mn4,
      labL: c.labL,
      labR: c.labR,
    }
    assert.ok(Object.values(y).every(Number.isFinite))
    for (const [k, v] of Object.entries(y)) {
      arm.peak[k] = max(arm.peak[k] ?? 0, v)
      if (tick < 60) arm.mean[k] = (arm.mean[k] ?? 0) + v / 60
    }
    if (tick === 59) arm.last = y
    if (tick === 99) arm.post = y
    if (tick % 5 === 4) arm.units.push([10 * (tick + 1), ...Object.values(y).map(rnd)])
    r.columns ??= ['ms', ...Object.keys(y)]
    digest.update(new Uint8Array(c.v.buffer, c.v.byteOffset, c.v.byteLength))
    digest.update(new Uint8Array(c.vMean.buffer, c.vMean.byteOffset, c.vMean.byteLength))
  }
  arm.digest = digest.digest('hex')
  return arm
}
for (const [label, surface, late] of [
  ['leg', 'leg', false],
  ['sustained', 'leg', true],
  ['lip', 'lip', false],
  ['water', 'water', false],
]) {
  const a = (r.stages[label] = {})
  for (const [k, mask] of Object.entries(plans)) a[k] = trial(surface, mask, late)
  r.checks[label + 'Stable'] = a.intact.digest === a.reconnect.digest
  r.checks[label + 'Identity'] = a.noDN.digest === a.byId.digest
  r.checks[label + 'Stimulus'] = Object.values(a).every((x) =>
    ['waterRaw', 'lipRaw', 'legRaw'].every((k) => x.mean[k] === a.intact.mean[k]),
  )
  r.effects[label] = {
    peakDNg103: a.intact.peak.DNg103,
    peakAN27X021: a.intact.peak.AN27X021,
    peakGNG250: a.intact.peak.GNG250,
    ascending: a.noReturn.mean.LgAG2 - a.intact.mean.LgAG2,
    local: a.noReturn.mean.LgLG4 - a.intact.mean.LgLG4,
    lip: a.noReturn.mean.LB3c - a.intact.mean.LB3c,
    DNg60: a.noGNG.mean.DNg60 - a.intact.mean.DNg60,
    MN9: a.noCells.mean.MN9 - a.intact.mean.MN9,
    off: a.intact.post.MN9,
  }
  console.log(label, r.effects[label])
  save()
}
r.checks.loadPreserved = post.every((v, i) => v === g.inSum[i])
const l = r.effects.leg
r.phenotype = {
  dn: l.peakDNg103 > 0,
  an: l.peakAN27X021 > 0,
  bothSegments: l.ascending > 0 && l.local > 0,
  legInternal: l.peakGNG250 > 0,
  bluebell: l.DNg60 > 0,
  lip: r.effects.lip.lip > 0,
  water: r.stages.water.intact.peak.MN9 > 0,
}
r.integrity = Object.values(r.checks).every(Boolean)
r.allPassed = r.integrity && Object.values(r.phenotype).every(Boolean)
assert.equal(git('rev-parse', 'HEAD'), r.gitHead)
r.complete = true
save()
console.log(r.checks, r.phenotype)
if (!r.allPassed || r.gitDirty) process.exitCode = 1
