// Same physical and physiological initial conditions for the CLI and the live viewer.
export function release(distance, seed, offset = 0, angle = 0, arm = 'intact') {
  const cut = arm === 'intact' || arm === 'separate' ? {} : { [arm]: true }
  return {
    seed,
    cut,
    food: [],
    flies: [
      { sex: 'M', x: -distance, y: offset, yaw: angle, energy: 0.89, water: 0.94 },
      { sex: 'F', x: 0, y: 0, yaw: 0, energy: 0.86, water: 0.94 },
    ],
    female: { ripe: 3 },
  }
}
export function preload(a, t, mated, cut = {}) {
  t.receive(mated ? 4000 : 0, mated ? 1 : 0, cut)
  for (let i = 0; i < 7200 && t.tension < 1; i++) {
    a.life++
    t.advance(a, 1, cut)
  }
  if (!t.uterus || t.tension !== 1) throw Error('preparation did not reach uterine fullness')
  t.check()
  return a.life
}
