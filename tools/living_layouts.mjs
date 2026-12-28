// Generate only physical initial conditions and scheduled external events.
// The SHA-derived random coordinates live in survival3/layout.mjs. The
// browser worker never imports node:crypto or an earlier trajectory.
import { scene } from '../survival3/layout.mjs'
import { readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const data = ['normal', 'noFood', 'noWater', 'sweetOnly', 'shared'].map((mode) => scene(1, 1, mode))
const target = new URL('../integrated/living.json', import.meta.url)
const file = JSON.stringify(data, null, 2) + '\n'
if (process.argv.includes('--check')) assert.equal(readFileSync(target, 'utf8'), file)
else writeFileSync(target, file)
console.log('Matched living layouts', data.length)
