import type { THREE_NS, Three } from '../three'

/** Pigment mapped onto the chest itself. Rest-pose UVs keep it on the skin as the chest moves. */
export const applyAreolaPigment = (
  THREE: Three,
  mesh: THREE_NS.Mesh,
  skin: THREE_NS.MeshStandardMaterial,
  centreX: number,
  centreY: number,
  radius: number,
  fitToApex = false,
): THREE_NS.MeshStandardMaterial => {
  const position = mesh.geometry.getAttribute('position')
  let surfaceX = centreX
  let centreZ = 0
  let closest = Infinity
  for (let v = 0; v < position.count; v++) {
    const z = position.getZ(v)
    if (z <= 0) continue
    const distance = Math.hypot(Math.abs(position.getX(v)) - centreX, position.getY(v) - centreY)
    if (distance < closest) {
      closest = distance
      centreZ = z
    }
  }
  if (fitToApex) {
    // Place the pigment on the most projected point of the same ring.
    // Restrict the search to the mound so the sternal wall cannot win.
    let rowDistance = Infinity
    for (let v = 0; v < position.count; v++) rowDistance = Math.min(rowDistance, Math.abs(position.getY(v) - centreY))
    let apex = -Infinity
    for (let v = 0; v < position.count; v++) {
      const x = Math.abs(position.getX(v))
      const z = position.getZ(v)
      if (Math.abs(position.getY(v) - centreY) > rowDistance + 1e-6 || Math.abs(x - centreX) > 2 * radius) continue
      if (z > 0 && z > apex) {
        apex = centreZ = z
        surfaceX = x
      }
    }
  }
  const centreAngle = Math.atan2(surfaceX, centreZ)
  const extent = radius * 4
  const surfaceRadius = Math.hypot(surfaceX, centreZ)
  const uv = new Float32Array(position.count * 2)
  for (let v = 0; v < position.count; v++) {
    const angle = Math.atan2(Math.abs(position.getX(v)), position.getZ(v))
    uv[v * 2] = 0.5 + ((angle - centreAngle) * surfaceRadius) / extent
    uv[v * 2 + 1] = 0.5 + (position.getY(v) - centreY) / extent
  }
  mesh.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))

  const size = 64
  const pixels = new Uint8Array(size * size * 4)
  const relief = fitToApex ? new Uint8Array(pixels.length) : undefined
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const r = Math.hypot((x + 0.5) / size - 0.5, (y + 0.5) / size - 0.5) * 4
    const edge = Math.min(1, Math.max(0, (1 - r) / 0.25))
    const intensity = edge * edge * (3 - 2 * edge)
    const centre = Math.max(0, 1 - (r / 0.36) ** 2) ** 2
    const tint = fitToApex ? intensity * (0.76 + 0.24 * edge) + 0.24 * centre : intensity
    const i = (x + y * size) * 4
    pixels[i] = 255 - 53 * tint
    pixels[i + 1] = 255 - 79 * tint
    pixels[i + 2] = 255 - 92 * tint
    pixels[i + 3] = 255
    if (relief) {
      const height = Math.round(255 * (0.88 * centre + 0.12 * intensity))
      relief[i] = relief[i + 1] = relief[i + 2] = height
      relief[i + 3] = 255
    }
  }
  const map = new THREE.DataTexture(pixels, size, size)
  map.colorSpace = THREE.SRGBColorSpace
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.magFilter = THREE.LinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  const material = skin.clone()
  material.map = map
  if (relief) {
    const bump = new THREE.DataTexture(relief, size, size)
    bump.minFilter = THREE.LinearMipmapLinearFilter
    bump.magFilter = THREE.LinearFilter
    bump.generateMipmaps = true
    bump.needsUpdate = true
    material.bumpMap = bump
    material.bumpScale = radius * 0.15
  }
  mesh.material = material
  return material
}
