import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { tdtContraction, singleImpulse } from '../thirst_circuit/tdt.mjs'
import { JumpMuscle } from '../motor/jump.mjs'
import { Stance } from '../radial/stance.mjs'
import { takeoffState, gfcPool, rotatorInput } from '../thirst_circuit/takeoff.mjs'
import { vector, side } from '../motor/connect.mjs'
const close = (x, y) => assert.ok(Math.abs(x - y) < 1e-10, x + ' differs from ' + y)
const read = (k) => readFileSync(new URL('../' + k, import.meta.url), 'utf8')

test('preserve every sealed transduction line and require registered wind and landing inputs at their exact sites', () => {
  const section = (s) =>
    s
      .slice(s.indexOf('const { contact, previous, buf, loom, flow } = this'), s.indexOf("P['long>gfc']("))
      .replace(/\s/g, '')
  // Build an exact expectation from the historical module. Do not
  // strip or ignore any lines in the implementation under test.
  const ref = read('motor/flight.mjs')
  const sites = [
    ['settle(this.moon,', 'receiveMoonReturns(this,a.thirstCandidate.wingPower.descent,cut,ids)'],
    ['settle(this.contactIN,', "excludeContact(this,'contactIN',ids,1/170)"],
    ["P['contact>moon'](", 'maskContactIN(this,cut,ids)'],
    ["P['contactIN>moon'](", "excludeContact(this,'moon',ids,1/390)"],
    ['if (s.native) {\n      // The ascending cells', 'maskMoon(this,cut,ids)'],
    [
      'settle(this.flowIN,',
      "const air=a.thirstCandidate.wingPower.antenna\nwindPool(air,'flowIN',buf.flowIN)",
    ],
    ['// AN08B098 increases', "windPool(air,'gf',buf.gf)"],
    ['settle(this.long,', "windPool(air,'long',buf.long)"],
    ["P['loom>land'](this.expanding,", 'if (!landingVision(a,this,s,cut)) {'],
    ["P['moon>land'](", '}'],
    ['settle(this.land,', "windPool(air,'land',buf.land)\nreceiveLanding(a,this,cut)"],
    ['this.reach = mean(this.land)', 'landingInterneurons(a,this,cut)'],
  ]
  let expected = ref
  for (const [at, addition] of sites) {
    assert.equal(ref.split(at).length, 2)
    expected = expected.replace(at, addition + '\n' + at)
  }
  assert.ok(section(ref).length > 3700)
  assert.equal(section(read('thirst_circuit/flight_inputs.mjs')), section(expected))
})
test('one sample of tarsal and proprioceptive input, shared identities, fixed output pool', () => {
  const wings = { buf: { gfc: vector('gfc') }, gfc: vector('gfc'), contact: new Float64Array(12).fill(0.4) }
  const legs = { sense: new Float64Array(18).fill(0.2) }
  const q = takeoffState(),
    upper = new Float64Array(4).fill(0.75)
  const fly = {
    brain: { wings, environment: { flight: { upper } } },
    thirstCandidate: { wingPower: { takeoff: q } },
  }
  gfcPool(fly, wings, legs, { IN13A022: true }, null)
  assert.ok(Math.max(...q.touch) > 0 && Math.max(...q.elevator) > 0 && Math.max(...q.proprioception) > 0)
  assert.ok(Math.max(...wings.gfc) > 0)
  const legsIn = vector('legMN')
  rotatorInput(fly, {}, legsIn)
  close(
    legsIn.reduce((x, y) => x + y),
    0.75 * 128 +
      wings.gfc.reduce((x, y, j) => {
        const d = JSON.parse(read('motor/jump-map.json')),
          e = d.edges['gfc>rotator']
        for (let i = 0; i < e.length; i += 3) if (e[i + 1] === j) x += y * e[i + 2]
        return x
      }, 0),
  )
  gfcPool(fly, wings, legs, { IN13A022: true, GFC2: true }, null)
  assert.ok(wings.gfc.every((x) => x === 0))
  rotatorInput(fly, { upperRotators: true }, legsIn.fill(0))
  assert.ok(legsIn.every((x) => x === 0))
  assert.deepEqual([...side.jump], [1, 0])
})
test('muscle pulse without load, physical left vs right, isolated pulse and NMJ block', () => {
  const mech = { tdt: new JumpMuscle(), foot: 1, stance: new Stance() }
  mech.stance.compute = () => {}
  const drive = { capacity: 1, twitch: [0, 0] },
    m = mech.tdt
  const dt = 0.01,
    mass = 0.98462147
  const step = (l, r, block = false) => {
    drive.twitch = [l, r]
    return tdtContraction({}, mech, drive, block, dt, mass)
  }
  mech.stance.contact = [0, 1]
  assert.equal(step(0.23, 0), 0)
  assert.deepEqual(m.spikes, [1, 0])
  assert.ok(m.activation[0] > 0 && m.activation[1] === 0)
  assert.equal(step(0.9, 0), 0)
  close(step(0, 0.1), singleImpulse / mass)
  assert.deepEqual(m.spikes, [1, 1])
  assert.equal(step(0, 0), 0)
  assert.equal(step(1, 1, true), 0)
  assert.deepEqual(m.spikes, [1, 1])
  step(0, 0)
  mech.stance.contact = [1, 1]
  close(step(0.3, 0.3), 266.9876017178719 / mass)
  assert.equal(step(0.3, 0.3), 0)
  assert.deepEqual(m.spikes, [2, 2])
})
test('fixed loads, an intact inhibitory volley and no ghost current after cutting all eight cells', async () => {
  const { ttmCurrent } = await import('../thirst_circuit/ttm_inputs.mjs')
  const d = JSON.parse(read('thirst_circuit/ttm_inputs.json'))
  const base = JSON.parse(read('motor/projections.json'))
  const init = JSON.parse(read('motor/initiation.json'))
  const landing = JSON.parse(read('thirst_circuit/landing_inputs.json'))
  const zeros = (g) => Object.fromEntries(Object.entries(g).map(([k, v]) => [k, new Float64Array(v.length)]))
  const w = zeros(base.groups)
  for (const k of ['contact', 'wingCS', 'haltere']) w[k] = new Float64Array(k === 'contact' ? 12 : 2)
  w.buf = { gfc: vector('gfc') }
  const legs = { ...zeros(base.groups), sense: new Float64Array(18), tactile: new Float64Array(2) }
  const q = takeoffState()
  const fly = {
    brain: { wings: w, environment: { flight: zeros(init.groups) } },
    thirstCandidate: {
      wingPower: {
        takeoff: q,
        relay: new Float64Array(landing.groups.relay.length),
        feedback: { cells: new Float64Array(landing.groups.local.length) },
      },
      circuit: { maintenance: { vpre: new Float64Array(landing.groups.vpre.length) } },
    },
  }
  const b = q.interneuron
  const blank = () => {
    w.buf.gfc.fill(0)
    w.gfc.fill(0)
  }
  w.contact.fill(1)
  gfcPool(fly, w, legs, {}, null)
  // Contact also supplies 12 contacts to IN13. Rebuild that branch
  // from the raw counts instead of assuming a silent interneuron.
  const afferent = new Float64Array(8)
  const shunt = new Float64Array(10)
  for (const [, j, n, sign] of d.edges['contact>in13']) afferent[j] += n * sign
  close(
    afferent.reduce((x, y) => x + y),
    12,
  )
  for (const [i, j, n, sign] of d.edges['in13>gfc']) {
    const u = afferent[i]
    shunt[j] += n * sign * 0.86 * Math.tanh(u / (d.targets.in13[i].full + u))
  }
  for (const [j, entry] of d.targets.gfc.entries()) {
    const aff = q.touch[j]
    close(b.toGFC[j], shunt[j])
    close(w.gfc[j], 0.86 * Math.max(0, Math.tanh((aff + shunt[j]) / (entry.full + aff - shunt[j]))))
  }
  blank()
  w.wingCS.fill(1)
  gfcPool(fly, w, legs, {}, null)
  close(
    b.wing.reduce((x, y) => x + y),
    620,
  )
  assert.ok(b.toTTM.every((x) => x < 0) && b.toGFC.some((x) => x < 0))
  const voltage = [0.5, 0.5]
  ttmCurrent(fly, voltage, {})
  for (const [j, entry] of d.targets.jump.entries())
    close(voltage[j], (0.5 * entry.full + b.toTTM[j]) / (entry.full - b.toTTM[j]))
  blank()
  gfcPool(fly, w, legs, {}, new Set(d.targets.in13.map((x) => x.body)))
  assert.ok(b.toTTM.every((x) => x === 0) && b.toGFC.every((x) => x === 0))
  voltage.fill(0.5)
  ttmCurrent(fly, voltage, {})
  assert.deepEqual(voltage, [0.5, 0.5])
})
