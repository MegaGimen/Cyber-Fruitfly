import * as T from '../node_modules/three/build/three.module.js'
import { contrast, cube, isCube } from './world/chamber.mjs'
const { PI } = Math
export function surface(scene) {
  const c = document.createElement('canvas')
  c.width = c.height = 1024
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#dbe5df'
  ctx.fillRect(0, 0, 1024, 1024)
  const data = ctx.getImageData(0, 0, 1024, 1024)
  for (let j = 0; j < data.data.length; j += 4) {
    const l = (Math.random() - 0.5) * 14
    for (let i = 0; i < 3; i++) data.data[j + i] += l
  }
  ctx.putImageData(data, 0, 0)
  for (let x = 32; x < 1024; x += 64)
    for (let y = 32; y < 1024; y += 64) {
      ctx.fillStyle = '#638e832d'
      ctx.beginPath()
      ctx.arc(x, y, 1.1, 0, 2 * PI)
      ctx.fill()
      if (x % 256 === 32 && y % 256 === 32) {
        ctx.fillRect(x - 4, y - 0.5, 8, 1)
        ctx.fillRect(x - 0.5, y - 4, 1, 8)
      }
    }
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.repeat.set(48, 48)
  tex.anisotropy = 4
  const plate = new T.Mesh(
    new T.PlaneGeometry(768, 768),
    new T.MeshStandardMaterial({ map: tex, roughness: 0.82 }),
  )
  plate.receiveShadow = true
  scene.add(plate)
  const frame = new T.Group()
  scene.add(frame)
  const rim = new T.MeshStandardMaterial({
    color: 0x89a9a5,
    roughness: 0.24,
    metalness: 0.13,
    transparent: true,
    opacity: 0.42,
  })
  for (const [x, y, w, h] of [
    [-52.35, 0, 0.7, 65.4],
    [52.35, 0, 0.7, 65.4],
    [0, -32.35, 104, 0.7],
    [0, 32.35, 104, 0.7],
  ]) {
    const wall = new T.Mesh(new T.BoxGeometry(w, h, 1.1), rim)
    wall.position.set(x, y, 0.55)
    frame.add(wall)
  }
  const ticks = []
  for (let i = -51; i <= 51; i++)
    for (const s of [1, -1]) ticks.push(i, s * 32, 0.01, i, s * (i % 5 ? 31.5 : 30.9), 0.01)
  for (let i = -31; i <= 31; i++)
    for (const s of [1, -1]) ticks.push(s * 52, i, 0.01, s * (i % 5 ? 51.5 : 50.9), i, 0.01)
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(ticks, 3))
  frame.add(new T.LineSegments(geo, new T.LineBasicMaterial({ color: 0x7e9b8d })))
  // Only the live observation room can request a larger enclosure.
  // Allocate its walls on first use and share their geometry and texture.
  let box, faces
  plate.userData.enclosure = (habitat) => {
    const on = isCube(habitat)
    frame.visible = !on
    if (on && !box) {
      box = new T.Group()
      scene.add(box)
      const edges = new T.LineSegments(
        new T.EdgesGeometry(new T.BoxGeometry(2 * cube.x, 2 * cube.y, cube.roof)),
        new T.LineBasicMaterial({ color: 0x79918b, transparent: true, opacity: 0.45 }),
      )
      edges.position.z = cube.roof / 2
      box.add(edges)
      const pixels = new Uint8Array(4 * cube.roof)
      for (let j = 0; j < cube.roof; j++) {
        const brightness = (1 + contrast(j + 0.5, true)) / 2
        pixels.set([125 + 114 * brightness, 164 + 84 * brightness, 159 + 80 * brightness, 255], 4 * j)
      }
      const pattern = new T.DataTexture(pixels, 1, cube.roof, T.RGBAFormat)
      pattern.magFilter = T.LinearFilter
      pattern.minFilter = T.LinearFilter
      pattern.colorSpace = T.SRGBColorSpace
      pattern.needsUpdate = true
      faces = [
        new T.MeshBasicMaterial({ color: 0xd6e4dc, transparent: true, opacity: 0.45, depthWrite: false }),
        new T.MeshBasicMaterial({ map: pattern, transparent: true, opacity: 0.49, depthWrite: false }),
      ]
      const wall = new T.PlaneGeometry(2 * cube.x, cube.roof)
      for (let k = 0; k < 4; k++) {
        const side = new T.Mesh(wall, faces[0]),
          a = (k * PI) / 2
        side.rotation.set(PI / 2, 0, a, 'ZXY')
        side.position.set(-cube.x * Math.sin(a), cube.y * Math.cos(a), cube.roof / 2)
        box.add(side)
      }
    }
    if (box) {
      box.visible = on
      for (const part of box.children) if (part.isMesh) part.material = faces[+(habitat === 'bands')]
    }
  }
  return plate
}
