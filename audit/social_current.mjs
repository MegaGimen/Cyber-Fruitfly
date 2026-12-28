// Record which identified afferents actually reach the motor pathway in
// free encounters. Explicit copies, no live array writes or extra dynamics.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
const { max, min, abs } = Math
const raw = (repo, name) => JSON.parse(readFileSync(resolve(repo, name + '.json')))
const peak = (v) => v.reduce((a, b) => max(a, b), 0)
const norm = (v) => v.reduce((a, b) => max(a, abs(b)), 0)
const round = (v) => +v.toFixed(9)
const vec = (v) => Array.from(v, round)
export function monitor(repo, world, m, f, report) {
  const graph = raw(repo, 'thirst_circuit/frontal_network'),
    central = raw(repo, 'thirst_circuit/court_inputs')
  const male = raw(repo, 'reproduction/male')
  const hz = raw(repo, 'thirst_circuit/engagement').reference.referenceHz,
    anData = raw(repo, 'thirst_circuit/song_feedback')
  const a = m.thirstCandidate,
    z = a.court,
    q = z.front,
    e = m.reproductive.engagement,
    b = e.terminal,
    d = z.convergence
  const sample = (key) => central.groups.middle.flatMap((i, j) => (central.cells[i][1] === key ? [j] : []))
  const middleTypes = [
    'PVLP207m',
    'PVLP214m',
    'LoVP18',
    'PLP060',
    'SIP141m',
    'WED014',
    'AVLP096',
    'VES202m',
    'AOTU008',
    'SMP550',
  ]
  const focus = Object.fromEntries(middleTypes.map((key) => [key, sample(key)]))
  const previous = new Float64Array(2)
  const highest = {},
    lowest = {},
    first = {},
    at = {},
    front = {},
    events = {}
  const r = (report.currents = {
    highest,
    lowest,
    first,
    at,
    front,
    events,
    exposure: 0,
    integrity: { maxCurrentError: 0 },
    sampled: [],
  })
  const sources = graph.inputs.map(([group, i, global, id, type]) => ({ group, i, global, id, type }))
  const fields = Object.fromEntries([...new Set(sources.map((k) => k.type))].map((k) => [k, []]))
  for (let k = 0; k < sources.length; k++) {
    const v = sources[k]
    fields[v.type].push(k)
    if (v.group === 'middle') assert.equal(central.groups.middle[v.i], v.global)
    else assert.equal(graph.newCells[v.i][0], v.global)
  }
  function addProjection(key, pre) {
    const row = male.edges[key],
      pool = male.groups[key.split('>')[0]]
    const dest = [0, 0]
    for (let h = 0; h < row.length; h += 3) {
      const i = row[h + 1]
      dest[row[h]] += pre[i] * row[h + 2] * male.cells[pool[i]][2]
    }
    return dest
  }
  function record(values, extra) {
    for (const [k, x] of Object.entries(values)) {
      assert.ok(Number.isFinite(x), k)
      if (x > 1e-6) first[k] ??= world.ms
      lowest[k] = min(lowest[k] ?? Infinity, x)
      if (x > (highest[k] ?? -Infinity)) {
        highest[k] = x
        at[k] = world.ms
        if (k === 'upper' || k === 'sensory' || k === 'total' || k === 'peakField' || k === 'vestibule')
          events[k] = extra()
      }
    }
  }
  return {
    before() {
      previous.set(e.engage)
    },
    after() {
      const up = addProjection('an>engage', e.an),
        loop = addProjection('engage>engage', previous)
      for (let i = 0; i < 2; i++) {
        let pulses = 0
        if (b.packets?.steps) {
          pulses = b.packets.arrivals[i].reduce((sum,x)=>sum+x,0)/(0.01*hz)
          assert.ok(abs(pulses-b.eventCurrent[i]) < 1e-8)
          const imbalance = b.packets.emitted[i]-b.packets.arrived[i]-b.packets.remaining[i]
          r.integrity.maxEventError = max(r.integrity.maxEventError??0,abs(imbalance))
        }
        const reconstructed = e.p1Current[i] + up[i] + loop[i] + b.synaptic[i] + pulses
        r.integrity.maxCurrentError = max(r.integrity.maxCurrentError, abs(b.asp[i] - reconstructed))
      }
      const metrics = {
        total: peak(b.asp),
        ...(b.eventCurrent ? { pulses: peak(b.eventCurrent), inhibition: min(...b.eventCurrent) } : {}),
        upper: peak(e.p1Current),
        sensory: peak(b.synaptic),
        ascending: peak(up),
        recurrent: peak(loop),
        peakField: norm(q.transfer),
        fieldNet: norm(q.output.middle),
        direct: norm(q.output.engage),
        LC10a: peak(m.brain.lc),
        P1: m.brain.P1,
        photo: peak(q.local),
        AN: peak(e.an),
        anPositive: peak(b.ascending),
        anNegative: min(...b.ascending),
        leg: peak(z.tarsal),
        ppn: peak(z.ppn),
        vab: peak(z.vab),
        mal: peak(z.mal),
        va: peak(z.va),
        dc1: peak(z.dc1),
        touch: m.stimulus.touch,
        pip: peak(m.reproductive.song.pip),
        pmp: peak(m.reproductive.song.pmp),
        pulse: peak(b.events),
        curl: e.curl,
        lipGrip: e.lick,
        song: m.muscle.song,
        vestibule: f?.reproductive.valve.open ?? 0,
      }
      for (const [key, list] of Object.entries(focus)) {
        metrics[key] = list.reduce((best, i) => max(best, d.membrane[i]), 0)
        metrics[key + '_input'] = list.reduce((best, i) => max(best, d.u[i]), 0)
      }
      for (const [key, index] of Object.entries(fields)) {
        const w = (front[key] ??= {
          peak: 0,
          trough: 0,
          rate: 0,
          spikes: 0,
          peakVoltage: 0,
          peakTime: null,
          firstSpike: null,
        })
        for (const j of index) {
          const { group, i } = sources[j],
            shared = group === 'middle',
            sp = shared ? d.spikes : q.spikes
          const value = q.transfer[j],
            rate = (shared ? d.membrane : q.local)[i]
          w.rate = max(w.rate, rate)
          w.peakVoltage = max(w.peakVoltage, sp.vm[i])
          w.trough = min(w.trough, value)
          if (value > w.peak) {
            w.peak = value
            w.peakTime = world.ms
          }
          if (sp.count[i]) w.firstSpike ??= world.ms
          w.spikes += sp.count[i]
        }
      }
      const view = () => ({
        ms: world.ms,
        pose: [m.x, m.y, m.z, m.yaw],
        other: f ? [f.x, f.y, f.z, f.yaw] : null,
        upper: vec(e.p1Current),
        sensory: vec(b.synaptic),
        an: vec(up),
        recurrent: vec(loop),
        net: vec(b.asp),
        eventCurrent: b.eventCurrent ? vec(b.eventCurrent) : undefined,
        topology: vec(b.ascending),
        rate: vec(e.an),
        aspVM: vec(b.spiking.vm),
        recruitment: vec(b.firing),
        direct: vec(q.output.engage),
        peakField: metrics.peakField,
        lip: m.proboscis,
        contact: m.stimulus.touch,
        legs: vec(z.tarsal),
        ppm: vec(z.ppn),
        vab: vec(z.vab),
        VA: vec(z.va),
        P1: m.brain.P1,
      })
      record(metrics, view)
      if (m.stimulus.touch > 0) {
        r.exposure += 10
        events.contact ??= view()
      }
      if (metrics.pulse > 0) events.spike ??= view()
      const row = [world.ms, ...Object.values(metrics).map(round)]
      r.columns ??= ['ms', ...Object.keys(metrics)]
      if (world.ms % 100 === 0) r.sampled.push(row)
    },
    finish() {
      assert.ok(r.integrity.maxCurrentError < 1e-8)
      if(b.packets) {
        assert.ok((r.integrity.maxEventError??0)<1e-7)
        r.packetCount=vec(b.packets.events)
        r.packetContacts=vec(b.packets.arrived)
      }
      assert.equal(r.exposure, report.contactMS)
      assert.equal(q.steps, d.steps)
      r.steps = q.steps
      r.anatomy = graph.newCells.map(([i, id, type], j) => ({ id, type, spikes: q.spikes.total[j] }))
      r.asc = anData.target.map((x, i) => [anData.cells[x][0], anData.cells[x][1], e.an[i]])
    },
  }
}
