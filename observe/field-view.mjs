import * as T from '../node_modules/three/build/three.module.js'
import { temperatureAt } from './world/weather.mjs'
const { min, max, sin, cos, PI } = Math

// Only a display of the environmental stimuli. No path data enter the flow.
export function fieldView(scene) {
  const surface = new T.Mesh(
    new T.PlaneGeometry(104, 64),
    new T.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: 0.36 }),
  )
  surface.position.z = 0.005
  const canvas = document.createElement('canvas')
  canvas.width = 16
  canvas.height = 256
  const pen = canvas.getContext('2d'),
    map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  surface.material.map = map
  // Log-like contrast in a floor slice at z = 1 mm. Texture rows
  // and the grid share the same (south to north) orientation.
  const levels = new Uint8Array(52 * 32 * 4)
  const vapour = new T.DataTexture(levels, 52, 32, T.RGBAFormat)
  vapour.magFilter = T.LinearFilter
  vapour.minFilter = T.LinearFilter
  vapour.colorSpace = T.SRGBColorSpace
  const scent = new T.Mesh(
    surface.geometry,
    new T.MeshBasicMaterial({ map: vapour, transparent: true, depthWrite: false }),
  )
  scent.position.z = 0.009
  scent.visible = false
  scene.add(scent)
  let previous
  const shadow = new T.Mesh(
    new T.CircleGeometry(1, 64),
    new T.MeshBasicMaterial({ color: 0x14242c, transparent: true, depthWrite: false, opacity: 0.57 }),
  )
  shadow.position.z = 0.05
  const trail = new Float32Array(6 * 55)
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.BufferAttribute(trail, 3).setUsage(T.DynamicDrawUsage))
  const wind = new T.LineSegments(
    geometry,
    new T.LineBasicMaterial({ color: 0x1c8986, transparent: true, opacity: 0.24, depthWrite: false }),
  )
  wind.frustumCulled = false
  shadow.visible = surface.visible = wind.visible = false
  scene.add(surface, shadow, wind)
  let old = ''
  return (physics, t, showOdor) => {
    const odor = physics?.scent
    scent.visible = showOdor && !!odor
    if (scent.visible && odor !== previous) {
      previous = odor
      for (let i = 0; i < odor.length; i++) {
        const v = odor[i] / 255
        levels[4 * i] = 31 + 167 * v
        levels[4 * i + 1] = 108 + 57 * v
        levels[4 * i + 2] = 157 - 91 * v
        levels[4 * i + 3] = min(167, v * 310)
      }
      vapour.needsUpdate = true
    }
    shadow.visible = Boolean(physics?.shadow)
    if (shadow.visible) {
      const s = physics.shadow
      shadow.position.set(s.x, s.y, 0.05)
      shadow.scale.setScalar(s.radius)
      shadow.material.opacity = 0.58 * min(1, max(0, (s.start + 0.36 - t) * 10))
    }
    const env = physics?.air
    const xHalf = physics?.bounds?.x ?? 52,
      yHalf = physics?.bounds?.y ?? 32
    surface.visible = !!env?.gradient
    if (surface.visible) {
      const key = env.temperature + ',' + env.gradient + ',' + yHalf
      if (old !== key) {
        old = key
        surface.scale.set(xHalf / 52, yHalf / 32, 1)
        for (let i = 0; i < 256; i++) {
          const temperature = temperatureAt(env, 0, yHalf - (2 * yHalf * i) / 255)
          const x = max(-1, min(1, (temperature - 25) / 9))
          pen.fillStyle = x < 0 ? 'rgba(52,143,219,' + -x + ')' : 'rgba(254,118,37,' + x + ')'
          pen.clearRect(0, i, 16, 1)
          pen.fillRect(0, i, 16, 1)
        }
        map.needsUpdate = true
      }
    }
    const strength = env ? Math.hypot(env.windX, env.windY) : 0
    wind.visible = strength > 1
    if (wind.visible) {
      const len = min(4, 0.8 + 0.025 * strength)
      for (let j = 0; j < 55; j++) {
        const x =
          (((((j * 21.174 * xHalf) / 52 + physics.windTravel[0]) % (xHalf * 2)) + xHalf * 2) % (xHalf * 2)) -
          xHalf
        const y =
          (((((j * 37.881 * yHalf) / 32 + physics.windTravel[1]) % (yHalf * 2)) + yHalf * 2) % (yHalf * 2)) -
          yHalf
        const z = 0.03 + 0.03 * (j % 6)
        trail.set([x, y, z, x + (env.windX * len) / strength, y + (env.windY * len) / strength, z], j * 6)
      }
      geometry.attributes.position.needsUpdate = true
    }
  }
}
