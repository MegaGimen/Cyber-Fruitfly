import { writeDisplayMotor } from './display.mjs'
// Mesothoracic recruitment. Cell identity is the MaleCNS CSR index, not
// just a type label. DNa04, b3 and a shared grooming cell are not re-run.
import atlas from './social.json' with { type: 'json' }
import { projectors } from '../motor/subgraph.mjs'
import flight from '../motor/projections.json' with { type: 'json' }
import { clip, mean } from '../motor/connect.mjs'
const { groups, cells, songVNC: spec } = atlas
const { max, abs, tanh } = Math
const { P, vec } = projectors(atlas)
const pools = spec.interneurons
const steering = Object.keys(spec.steering)
const effectors = ['hg', 'hg2', ...steering]
const inNames = [...pools, ...effectors]
const gaba = new Set(['hgIN', 'foldIN', 'mutual'])
const edges = Object.fromEntries(
  inNames.map((post) => [post, spec.sources.map((pre) => [pre, P[pre + '>' + post]]).filter(([, fn]) => fn)]),
)
const tags = Object.fromEntries(inNames.map((name) => [name, groups[name].map((i) => cells[i])]))
const mappedMotors = steering.flatMap((k) => spec.steering[k].map((pos, j) => [k, j, pos]))
const [[inhibitoryIndex, preIndex]] = spec.sharedVpre
if (
  !mappedMotors.every(([k, j, pos]) => flight.groups.steerMN[pos] === groups[k][j]) ||
  !groups.bank.every((id, i) => flight.groups.bank[i] === id)
)
  throw Error('wing pool order')
const relax = 0.49
// Effective conversion factors for rate currents. These are synapse-count
// scales, not unitary conductances measured on the identified neurons.
const scale = {
  vms: 120,
  v12: 410,
  dms: 620,
  foldIN: 190,
  hgIN: 92,
  mutual: 430,
  hg: 950,
  hg2: 950,
  b3: 300,
  i1: 300,
  ps1: 950,
}
const state = (names) => Object.fromEntries(names.map((k) => [k, vec(k)]))
export const wingLocal = [...pools, 'hg2', ...steering].flatMap((k) => groups[k])
export function createWing() {
  return {
    ...state(pools),
    input: state(inNames),
    block: new Uint8Array(mappedMotors.length),
    pending: false,
    ...state(['hg2', ...steering]),
  }
}
function off(k, ix, cut, blocked) {
  const cell = tags[k][ix]
  return cut[cell[1]] || (gaba.has(k) && cut.songGABA) || blocked?.has(cell[0])
}

// Same algebra as ocelli/lamp.mjs. Add the preceding frame's song input
// at the membrane, after the flight afferents and before any motor write.
// The previous activation and leak are integrated only once.
const rectify = (x) => (x > 0 ? tanh(x) : 0)
export function bindWing(a) {
  const z = a.thirstCandidate.court
  const s = (z.wing ??= createWing())
  const f = a.brain.wings,
    m = a.thirstCandidate.circuit.maintenance
  m.songIN ??= { index: preIndex, current: 0, blocked: false }
  if (Object.hasOwn(f, 'write')) throw Error('unexpected motor writer')
  const original = f.write
  f.write = (u) => {
    if (s.pending && s.beforeMotorWrite) {
      s.beforeMotorWrite = false
      for (const [q, [name, j, i]] of mappedMotors.entries()) {
        const base = f.buf.steerMN[i],
          input = s.block[q] ? 0 : s.input[name][j]
        f.steerMN[i] = s.block[q] ? 0 : f.steerMN[i] + 0.71 * (rectify(base + input) - rectify(base))
        f.buf.steerMN[i] = base + input
        s[name][j] = f.steerMN[i]
      }
      writeDisplayMotor(z.display, f)
      s.pending = false
    }
    original.call(f, u)
  }
}
// Read the wing hinge's antagonistic tension through the existing b3 MNs.
// Any asymmetry must come from afferents or anatomy: no target bearing,
// wing preference, side-specific transfer parameter or winner selection.
export function stepWing(b, w, z, m, cut, blocked, hgCurrent) {
  const s = z.wing
  const out = s.input
  const reused = m.songIN
  const ref = (key) => s[key] ?? w[key] ?? (key === 'bank' ? b.wings.bank : z[key])
  // The inhibitory cell common to the grooming and song networks was
  // integrated during head afferent processing. Its rate is read only here.
  s.hgIN[inhibitoryIndex] = max(0, m.vpre[preIndex])
  for (const key of inNames) {
    const sum = out[key].fill(0)
    const drive = z.display?.output[key]
    if (drive) for (let j = 0; j < drive.length; j++) sum[j] = drive[j] / scale[key]
    for (const [pre, project] of edges[key]) {
      if (cut.songGABA && gaba.has(pre)) continue
      if (cut.noWingPosture && (pre === 'vis' || pre === 'bank')) continue
      if (cut.noBankWing && pre === 'bank') continue
      if (cut.noVisualWing && pre === 'vis') continue
      const multiplier = gaba.has(pre) ? z.inhArea : 1
      project(ref(pre), sum, multiplier / scale[key])
    }
  }
  for (const k of pools) {
    const r = s[k],
      drive = out[k]
    for (let i = 0; i < r.length; i++) {
      if (k === 'hgIN' && i === inhibitoryIndex) continue
      r[i] = off(k, i, cut, blocked) ? 0 : r[i] + relax * (rectify(drive[i]) - r[i])
    }
  }
  reused.current = out.hgIN[inhibitoryIndex]
  reused.blocked = !!off('hgIN', inhibitoryIndex, cut, blocked)
  for (const [q, [name, k]] of mappedMotors.entries()) {
    s.block[q] = +!!(cut[name] || cut.steeringMN || off(name, k, cut, blocked))
  }
  for (let i = 0; i < s.hg2.length; i++) {
    s.hg2[i] = cut.hg || off('hg2', i, cut, blocked) ? 0 : s.hg2[i] + 0.42 * (rectify(out.hg2[i]) - s.hg2[i])
  }
  s.pending = true
  for (let j = 0; j < w.hg.length; j++) {
    w.hg[j] =
      cut.hg || off('hg', j, cut, blocked) ? 0 : w.hg[j] + 0.42 * (rectify(hgCurrent[j] + out.hg[j]) - w.hg[j])
  }
  // Phenomenological muscle torque and envelope. An extension alone does
  // not generate acoustic pressure. Flight and song share their antagonist.
  // The resting hinge and b3 resist opening proportionally to extension.
  // The four hg pools pull toward full extension. Integrate a first-order
  // overdamped joint exactly over 10 ms. Rest stiffness and muscle moment
  // arms are relative estimates, shared between the two hemisegments.
  // FlyBody wing damping / stiffness is 0.0005 / 0.01 = 50 ms.
  // The torque ratios of active muscles remain estimates.
  const passiveTau = 0.0005 / 0.01
  const extension = (i, angle) => {
    const opening = w.hg[i] + s.hg2[i] + w.hg[2 + i] + w.hg[4 + i] + (z.display?.angle[i] ?? 0)
    const stiffness = 1 + s.b3[i] + opening
    return angle + (opening / stiffness - angle) * -Math.expm1((-0.01 * stiffness) / passiveTau)
  }
  w.left = extension(0, w.left)
  w.right = extension(1, w.right)
  w.pressure += 0.1 * (clip(mean(w.tn) + mean(w.dpr)) - w.pressure)
  const pulse = (mean(w.dpr) + mean(w.vpr) + mean(s.i1) + mean(s.ps1)) * 0.25
  const sine = (mean(w.tn) + mean(s.dms)) * 0.5
  w.modulation += 0.35 * (pulse / (1e-9 + pulse + sine) - w.modulation)
  b.songMotor = w.pressure
}
export function showWing(a, emit) {
  const z = a.thirstCandidate.court,
    w = a.reproductive.song
  for (const key of [...pools, 'tn', 'dpr', 'vpr', ...effectors]) {
    const r = z.wing[key] ?? w[key]
    for (let i = 0; i < r.length; i++) {
      if (key === 'hgIN' && i === inhibitoryIndex && a.clean.active) continue
      if (r[i] > 0.02) emit(groups[key][i], r[i], false, effectors.includes(key))
    }
  }
}
