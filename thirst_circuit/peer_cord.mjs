// The local spiking preparation retains original indices only at its ports.
// Voltage, current, the event queue and every synapse live in the compact
// index space. Four extra compartments belong to two DA1 interneurons.
import data from './peer_inputs.json' with { type: 'json' }
import { NerveCord } from '../observe/world/cns.mjs'
import { membrane } from '../unified/nerve_readout.mjs'
const slot = new Int32Array(data.originalN + data.extraCompartments).fill(-1)
const original = Uint32Array.from(data.cells, (c) => c[0])
for (let j = 0; j < original.length; j++) {
  const i = original[j]
  if (i >= slot.length || slot[i] !== -1) throw Error('Unregistered input port')
  slot[i] = j
}
const n = data.cells.length
export const inputGraph = {
  n,
  origins: original,
  edges: data.links.length,
  contacts: data.contacts,
  links: Uint32Array.from(data.links),
  ptr: Uint32Array.from(data.ptr),
  ids: Uint32Array.from(data.cells, (c) => c[1]),
  sign: Float32Array.from(data.cells, (c) => c[3]),
  sensory: Uint8Array.from(data.cells, (c) => c[4]),
  motor: Uint8Array.from(data.cells, (c) => c[5]),
  fanIn: Uint32Array.from(data.cells, (c) => c[6]),
}
if (inputGraph.ptr[n] !== inputGraph.edges || inputGraph.motor.some((x) => x))
  throw Error('Incorrect local input graph')
export const inputStats = {
  cells: n - data.extraCompartments,
  compartments: data.extraCompartments,
  edges: inputGraph.edges,
  contacts: inputGraph.contacts,
  inputs: data.afferents,
  readouts: data.ports,
  extra: data.additional,
}
export function inputIndex(i) {
  return slot[i] ?? -1
}
export function inputOrigin(i) {
  return original[i]
}
const mask = (1 << 18) - 1
export class PeerCord {
  constructor() {
    this.bank = new NerveCord(inputGraph, 0.275, 2000, 0.15)
    // These are I/O addresses, not additional membranes. Existing modules
    // read and mask global IDs, so the mapping remains one-to-one.
    this.spikes = new Uint16Array(slot.length)
    this.silent = new Uint8Array(slot.length)
    this.emitted = new Uint32Array(n)
  }
  get graph() {
    return this.bank.graph
  }
  get addressLimit() {
    return slot.length
  }
  get localInputs() {
    return true
  }
  get fired() {
    return this.bank.fired
  }
  get clock() {
    return this.bank.clock
  }
  get afferents() {
    return this.bank.afferents
  }
  get efferent() {
    return this.bank.efferent
  }
  get visited() {
    return this.bank.visited
  }
  get distinct() {
    return this.bank.distinct
  }
  get nEmitted() {
    return this.bank.nEmitted
  }
  inject(i, x) {
    const j = inputIndex(i)
    if (j < 0) throw Error('Unknown local sensory input ' + i)
    this.bank.inject(j, x)
  }
  advance(steps = 100) {
    const n = this.bank,
      sp = this.spikes
    for (let j = 0; j < n.nEmitted; j++) sp[original[n.emitted[j]]] = 0
    for (let i = 0; i < original.length; i++) n.silent[i] = this.silent[original[i]]
    const count = n.advance(steps)
    for (let j = 0; j < n.nEmitted; j++) {
      const i = n.emitted[j]
      this.emitted[j] = original[i]
      sp[original[i]] = n.spikes[i]
    }
    return count
  }
  raster() {
    const dots = this.bank.raster()
    for (let j = 0; j < dots.length; j++) dots[j] = (dots[j] & ~mask) | original[dots[j] & mask]
    return dots
  }
  bodyId(i) {
    const j = inputIndex(i)
    return j < 0 ? null : inputGraph.ids[j]
  }
  includes(i) {
    return inputIndex(i) >= 0
  }
  voltageAt(i) {
    const j = inputIndex(i)
    return j < 0 ? null : membrane(this.bank, j)
  }
}
