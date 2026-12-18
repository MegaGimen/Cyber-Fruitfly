// Run on the same origin as the lab worker. Only synthetic observations
// are retained. Frame hashes are computed on the 109 float32 coordinates.
export async function measureDefaultVision(base = './') {
  const w = new Worker(new URL('lab/arena.js', new URL(base, location.href)), { type: 'module' })
  const rows = []
  let last
  const probe = {
    reset: 4,
    seed: 495,
    epoch: 1,
    whole: true,
    tdt: true,
    frontAdapt: true,
    grip: 'feedback',
    cut: 'intact',
    energy: 0.58,
  }
  try {
    await new Promise((resolve, reject) => {
      w.onerror = (e) => reject(Error(e.message))
      w.onmessage = async ({ data: m }) => {
        try {
          if (m.error) throw Error(m.error)
          if (m.progress !== undefined) return
          if (m.epoch !== 1 || m.tick !== rows.length) throw Error('unexpected frame order')
          const a = m.flies[0]
          const pose = a.qpos
          if (!(pose instanceof Float32Array) || pose.length !== 109) throw Error('unexpected pose')
          const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', pose))
          const sha = Array.from(hash, (b) => b.toString(16).padStart(2, '0')).join('')
          const values = [
            m.tick,
            a.x,
            a.y,
            a.thoraxHeight,
            a.up,
            a.takeoffs,
            a.cns.fired,
            a.cns.motor,
            a.frontOccupancy,
            a.l2Input,
            a.l2Transient,
            a.frontalInhibition,
            Number(a.liftUnconfirmed),
            Number(a.airborne),
          ]
          if (!values.every(Number.isFinite)) throw Error('invalid sample at ' + m.tick)
          rows.push([...values.map((x) => +x.toFixed(7)), sha])
          last = a
          if (m.tick === 1200) {
            resolve()
            return
          }
          w.postMessage({ step: 1, epoch: 1 })
        } catch (e) {
          reject(e)
        }
      }
      w.postMessage(probe)
    })
  } finally {
    w.terminate()
  }
  return {
    agent: navigator.userAgent,
    inputs: probe,
    columns: [
      'tick',
      'xMm',
      'yMm',
      'thoraxMm',
      'upCos',
      'confirmedBouts',
      'spikes',
      'motorSpikes',
      'front',
      'l2Input',
      'l2Transient',
      'frontalInhibition',
      'liftUnconfirmed',
      'airborne',
      'framePoseSHA256',
    ],
    rows,
    starts: last.takeoffTicks,
    airTicks: last.airTicks,
    spikes: last.cns.total,
    pulses: last.jumpPulses,
  }
}
