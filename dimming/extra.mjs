// Isolate only the direct contribution during the initiation summation.
// No other cell's AKHR response is changed.
export function removeDirect(w) {
  for (const a of w.flies) {
    const gate = a.brain.environment.flight
    class SingleInput extends gate.constructor {
      afferents(brain, s, cut) {
        const akhr = brain.akhr
        brain.akhr = 0
        try {
          super.afferents(brain, s, cut)
        } finally {
          brain.akhr = akhr
        }
      }
    }
    Object.setPrototypeOf(gate, SingleInput.prototype)
  }
  return w
}
