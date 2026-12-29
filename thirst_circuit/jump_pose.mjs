// The TTM depresses the ipsilateral trochanter / femur. Tibial extension
// has a distinct innervation. Keep the historical flexion channel silent
// on a local preparation, and let the usual pad constraint resolve contact.
import calibration from './femur.json' with { type: 'json' }
export function positionFemur(pose, m, junction) {
  if (!junction || junction.legacy || junction.oldTdtPose || !pose.t2) return
  const a = m.tdt.activation
  pose.jump = 0
  for (let j = 0; j < 2; j++) pose.t2[j + 4] += calibration.rad[j] * a[j]
}
