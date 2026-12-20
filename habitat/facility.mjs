// Uniform integration options for flight, spatial learning and resources.
// Events, species parameters and release conditions remain in the assay.
export function integrate(cfg, options = {}) {
  return {
    ...cfg,
    integrated: true,
    osmotic: true,
    arousal: true,
    localVapour: true,
    fluctuation: true,
    restingContact: true,
    blackout: true,
    modulation: 0.75,
    sweepFeedback: 0.08,
    stripes: 16,
    history: true,
    groom: true,
    memory: true,
    spatial: true,
    ...options,
  }
}
