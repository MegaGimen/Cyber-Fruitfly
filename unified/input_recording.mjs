import body from '../fly-brain/public/data/bodymap.json' with { type: 'json' }
import { graph } from './native_node.mjs'
import { Community } from './world.mjs'
import { setup } from './scenes.mjs'
import { NerveCord } from '../observe/world/cns.mjs'
import assert from 'node:assert/strict'
export function capture(config = setup('rivals'), windows = 30, { legacy = false } = {}) {
  const room = new Community(config)
  // Reproduce the published pre-7T control without changing the new room.
  if (legacy) room.cut.no7T = room.dark.no7T = true
  const frames = []
  const a = room.flies[0]
  let initial
  // Capture pre-step phase offsets and all external current changes without
  // copying the entire CNS for every window.
  a.rival.core = new NerveCord(graph, 0.275, 2000, 0.15)
  a.rival.photo = new Float32Array(body.eyes.reduce((s, e) => s + e.idx.length, 0))
  const core = a.rival.core
  const original = core.advance.bind(core)
  const previous = new Float32Array(graph.n)
  core.advance = function (steps) {
    const delta = []
    for (let i = 0; i < graph.n; i++)
      if (previous[i] !== this.current[i]) {
        assert.ok(graph.sensory[i] && !graph.motor[i])
        delta.push([i, this.current[i]])
        previous[i] = this.current[i]
      }
    if (!frames.length) initial = this.v.slice()
    frames.push(delta)
    return original(steps)
  }
  for (let i = 0; i < windows; i++) room.step()
  assert.equal(frames.length, windows)
  return { frames, initial, sum: a.rival.sum }
}
