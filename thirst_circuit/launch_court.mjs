// Omitted fast-transmitter MaleCNS v1.0 edges between free local cells
// already running in recruitment.json (`launch`) and the male courtship
// pools (social.json + court_inputs.json). Zero new membranes created.
// Every synapse uses its measured sign (ntsign.bin) and intact MaleCNS
// postsynaptic total incoming load (`fullIn`) with zero rescaling on cuts.
import table from './launch_court.json' with { type: 'json' }
import rec from './recruitment.json' with { type: 'json' }
import social from './social.json' with { type: 'json' }
import court from './court_inputs.json' with { type: 'json' }
import { plpLaunch } from './plp_pair.mjs'
import { independentOfDisplay } from './display.mjs'
import { uniqueDirectionCell } from './direction.mjs'
import { decode } from '../radial/motion.mjs'

const unpack = (spec, Typed) => {
  const bytes = decode(spec)
  if (bytes.byteLength !== spec.bytes) throw Error('launch_court buffer size mismatch')
  return new Typed(bytes.buffer, bytes.byteOffset, bytes.byteLength / Typed.BYTES_PER_ELEMENT)
}

const N = table.activeLaunchCount
const launchSlots = Uint16Array.from(table.launchSlots)
const launchGlobalIds = Uint32Array.from(table.launchGlobalIds)
const launchBodyIds = table.launchBodyIds
const launchTypes = table.launchTypes
const launchSigns = Float64Array.from(table.launchSigns)
const launchNt = Uint8Array.from(table.launchNt)
const launchFullIn = Float64Array.from(table.launchFullIn)

// Validate ownership and zero duplication against recruitment.json
const owned = new Set(rec.owners.map((r) => r[0]))
const oct = new Set(rec.maps.oct)
const drv = new Set(rec.maps.drive)
const seenSlots = new Set()
if (
  launchSlots.length !== N ||
  launchGlobalIds.length !== N ||
  launchBodyIds.length !== N ||
  launchTypes.length !== N ||
  launchSigns.length !== N ||
  launchNt.length !== N ||
  launchFullIn.length !== N
) {
  throw Error('launch_court metadata length mismatch')
}
for (let k = 0; k < N; k++) {
  const slot = launchSlots[k]
  if (seenSlots.has(slot)) throw Error('Duplicate launch slot ' + slot)
  seenSlots.add(slot)
  if (rec.local[slot] !== launchGlobalIds[k] || rec.ids[slot][0] !== launchBodyIds[k]) {
    throw Error('Misregistered launch_court cell at slot ' + slot)
  }
  if (
    slot === plpLaunch ||
    !independentOfDisplay(slot) ||
    !uniqueDirectionCell(slot) ||
    owned.has(slot) ||
    oct.has(slot) ||
    drv.has(slot)
  ) {
    throw Error('Shared/owned launch slot leaked into launch_court: ' + slot)
  }
  if (launchFullIn[k] < 1) throw Error('Invalid launchFullIn at ' + slot)
}

function compileCSR(spec, expectedRows, expectedMaxCol) {
  const offsets = unpack(spec.offsets, Uint32Array)
  const columns = unpack(spec.columns, Uint16Array)
  const weights = unpack(spec.weights, Uint16Array)
  if (
    offsets.length !== expectedRows + 1 ||
    offsets[expectedRows] !== columns.length ||
    columns.length !== weights.length ||
    columns.length !== spec.pairs
  ) {
    throw Error('Invalid launch_court CSR dimensions')
  }
  let sum = 0
  for (let k = 0; k < weights.length; k++) {
    if (columns[k] >= expectedMaxCol || weights[k] === 0) throw Error('Invalid launch_court CSR entry')
    sum += weights[k]
  }
  if (sum !== spec.contacts) throw Error('launch_court contact total mismatch')
  return { offsets, columns, weights }
}

const TARGETS = ['pc', 'pip', 'pmp', 'engage']
const targetFullIn = {}
const launchToCourt = {}
for (const tk of TARGETS) {
  const size = social.groups[tk].length
  const full = Float64Array.from(table.targetFullIn[tk])
  if (full.length !== size) throw Error('targetFullIn mismatch ' + tk)
  targetFullIn[tk] = full
  launchToCourt[tk] = compileCSR(table.launchToCourt[tk], N, size)
}

const TARGET_CAP = { pc: 'Pc', pip: 'Pip', pmp: 'Pmp', engage: 'Engage' }
const SOURCE_CUT = {
  pc: 'P1',
  relay: null,
  mal: 'mAL',
  vis: null,
  dc1: 'DC1',
  lc1: 'LC1',
  aspK: 'aspK',
  vab: 'vAB3',
  ppn: 'PPN1',
  va: null,
  da: null,
  an: 'songAN',
  pip: 'pIP10',
  pmp: 'pMP2',
  engage: 'aSP22',
  middle: 'courtRelays',
}

const SOURCES = Object.keys(table.courtToLaunch).map((sk) => {
  const gids = sk === 'middle' ? court.groups.middle : social.groups[sk]
  const db = sk === 'middle' ? court : social
  const csr = compileCSR(table.courtToLaunch[sk], gids.length, N)
  const signs = Float64Array.from(table.sourceSigns[sk])
  const nt = Uint8Array.from(table.sourceNt[sk])
  const bodyIds = gids.map((id) => db.cells[id][0])
  const types = gids.map((id) => db.cells[id][1])
  if (signs.length !== gids.length || nt.length !== gids.length) {
    throw Error('source metadata mismatch ' + sk)
  }
  return {
    key: sk,
    cutKey: SOURCE_CUT[sk],
    offsets: csr.offsets,
    columns: csr.columns,
    weights: csr.weights,
    signs,
    nt,
    bodyIds,
    types,
  }
})

export const launchCourtStats = table.summary

function readSourcePool(a, z, sk, cut) {
  const r = a.reproductive
  switch (sk) {
    case 'middle': {
      const conv = z.convergence
      if (!conv) return null
      return conv.membrane
    }
    case 'an':
      return r.engagement.an
    case 'pip':
    case 'pmp':
      return r.song[sk]
    case 'engage':
      return r.engagement.engage
    default:
      return z[sk]
  }
}

export function addCourtToLaunch(a, u, cut = {}, blocked = null) {
  const z = a.thirstCandidate?.court
  if (!z || cut.noLaunchCourt || cut.noCourtToLaunch) return
  const noExc = !!cut.noLaunchCourtExc
  const noInh = !!cut.noLaunchCourtInh
  const middleReserve =
    z.convergence?.reserve && !cut.noRelayDepletion && !cut.gradedIntermediates
      ? z.convergence.reserve.filtered
      : null
  for (let s = 0; s < SOURCES.length; s++) {
    const src = SOURCES[s]
    if (src.cutKey && cut[src.cutKey]) continue
    const x = readSourcePool(a, z, src.key, cut)
    if (!x) continue
    const { key, offsets, columns, weights, signs, nt, bodyIds, types } = src
    const useReserve = key === 'middle' && middleReserve
    const flipVab = key === 'vab' && cut.vabPositiveIN
    for (let i = 0; i < signs.length; i++) {
      const start = offsets[i],
        end = offsets[i + 1]
      if (start === end) continue
      const nti = nt[i]
      if (nti !== 1 && nti !== 2 && nti !== 3) continue
      const v = useReserve && nti === 1 ? middleReserve[i] : x[i]
      if (!v) continue
      if (blocked?.has(bodyIds[i]) || cut[types[i]]) continue
      const sg = flipVab ? -signs[i] : signs[i]
      if ((noExc && sg > 0) || (noInh && sg < 0)) continue
      const scaled = v * sg
      for (let j = start; j < end; j++) {
        const col = columns[j]
        u[launchSlots[col]] += (scaled * weights[j]) / launchFullIn[col]
      }
    }
  }
}

export function addLaunchToCourt(a, targetKey, out, cut = {}, blocked = null) {
  const rates = a.thirstCandidate?.launch?.rate
  if (!rates || cut.noLaunchCourt || cut.noLaunchToCourt || cut['noLaunchTo' + TARGET_CAP[targetKey]]) return
  const csr = launchToCourt[targetKey]
  if (!csr) throw Error('Unknown launch_court target ' + targetKey)
  const { offsets, columns, weights } = csr
  const raw = targetKey === 'engage'
  const denom = targetFullIn[targetKey]
  const noExc = !!cut.noLaunchCourtExc
  const noInh = !!cut.noLaunchCourtInh
  for (let k = 0; k < N; k++) {
    const start = offsets[k],
      end = offsets[k + 1]
    if (start === end) continue
    const r = rates[launchSlots[k]]
    if (!r) continue
    const sg = launchSigns[k]
    if ((noExc && sg > 0) || (noInh && sg < 0)) continue
    if (blocked?.has(launchBodyIds[k]) || cut[launchTypes[k]]) continue
    const scaled = r * sg
    if (raw) {
      for (let j = start; j < end; j++) {
        out[columns[j]] += scaled * weights[j]
      }
    } else {
      for (let j = start; j < end; j++) {
        const col = columns[j]
        out[col] += (scaled * weights[j]) / denom[col]
      }
    }
  }
}
