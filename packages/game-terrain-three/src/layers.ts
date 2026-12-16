import type * as THREE_NS from 'three'
import { crackLines } from '@adatechnology/game-terrain'
import type { Terrain, TerrainDebrisKind } from '@adatechnology/game-terrain'

type ThreeLib = typeof THREE_NS

const MARK_LIFT = 0.006
const MARK_REACH = 1.5
const MARK_TEXTURE_SIZE = 64
const MARK_DARKEN = 0.85
/** How a piece of each kind is stretched over a unit icosahedron of its `radius` (drawn sides are `2 * radius * shape`): a shard is a flake, a splinter a long sliver. */
export const TERRAIN_PIECE_SHAPE: Readonly<Record<TerrainDebrisKind, readonly [number, number, number]>> = { clods: [1, 0.85, 1], chips: [1, 0.6, 0.8], shards: [1.3, 0.2, 1], splinters: [0.3, 0.25, 2.4], dust: [1, 0.8, 1], blocks: [1, 0.42, 0.65] }

/** A pock as an alpha disc: dark in the middle, a broken lighter ring where the surface chipped. */
function createMarkTexture(THREE: ThreeLib): THREE_NS.DataTexture {
  const size = MARK_TEXTURE_SIZE
  const data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size - 0.5
      const v = (y + 0.5) / size - 0.5
      const angle = Math.atan2(v, u)
      const lobes = 0.86 + 0.09 * Math.sin(angle * 5) + 0.05 * Math.sin(angle * 13 + 1)
      const q = Math.hypot(u, v) / (0.5 * lobes)
      const shade = q < 0.55 ? 0.42 + q * 0.5 : 0.7 + (q - 0.55) * 0.8
      const at = (y * size + x) * 4
      data[at] = data[at + 1] = data[at + 2] = Math.round(Math.min(1, shade) * 255)
      data[at + 3] = q < 0.8 ? 255 : q < 1 ? Math.round((1 - (q - 0.8) / 0.2) * 255) : 0
    }
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat)
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearFilter
  texture.needsUpdate = true
  return texture
}

export function createMarkLayer(THREE: ThreeLib, terrain: Terrain, drawDistance: number): { mesh: THREE_NS.InstancedMesh; sync(camera: { x: number; z: number }): void; dispose(): void } {
  const geometry = new THREE.PlaneGeometry(1, 1)
  geometry.rotateX(-Math.PI / 2)
  const texture = createMarkTexture(THREE)
  const material = new THREE.MeshStandardMaterial({ map: texture, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
  const mesh = new THREE.InstancedMesh(geometry, material, terrain.budget.maxMarks)
  mesh.name = 'terrain-marks'
  mesh.count = 0
  mesh.frustumCulled = false
  mesh.receiveShadow = true
  mesh.renderOrder = 1
  // the colour attribute is part of the program key: made on the first mark it would link the program in the middle of the game
  mesh.setColorAt(0, new THREE.Color(1, 1, 1))
  const matrix = new THREE.Matrix4()
  const rotation = new THREE.Matrix4()
  const scale = new THREE.Matrix4()
  const colour = new THREE.Color()
  let seen = ''
  let cameraX = Infinity
  let cameraZ = Infinity
  return {
    mesh,
    sync(camera) {
      const marks = terrain.marks()
      let blows = 0
      for (const mark of marks) blows += mark.count
      const stamp = `${terrain.marksVersion}:${blows}`
      if (stamp === seen && Math.hypot(camera.x - cameraX, camera.z - cameraZ) < 5) return
      seen = stamp
      cameraX = camera.x
      cameraZ = camera.z
      let count = 0
      for (const mark of marks) {
        if (Math.hypot(mark.x - camera.x, mark.z - camera.z) > drawDistance) continue
        const size = mark.radius * 2 * MARK_REACH
        rotation.makeRotationY(mark.id * 2.399)
        scale.makeScale(size, 1, size)
        matrix.multiplyMatrices(rotation, scale)
        matrix.setPosition(mark.x, terrain.heightAt(mark.x, mark.z) + MARK_LIFT, mark.z)
        mesh.setMatrixAt(count, matrix)
        const [r, g, b] = terrain.material(mark.material).color
        colour.setRGB(r * MARK_DARKEN + 0.04, g * MARK_DARKEN + 0.04, b * MARK_DARKEN + 0.04)
        mesh.setColorAt(count, colour)
        count++
      }
      mesh.count = count
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    },
    dispose() {
      geometry.dispose()
      material.dispose()
      texture.dispose()
      mesh.removeFromParent()
    },
  }
}

export function createDebrisLayer(THREE: ThreeLib, terrain: Terrain): { mesh: THREE_NS.InstancedMesh; sync(): void; dispose(): void } {
  const geometry = new THREE.IcosahedronGeometry(1, 0)
  const material = new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true })
  const mesh = new THREE.InstancedMesh(geometry, material, terrain.budget.maxDebris)
  mesh.name = 'terrain-debris'
  mesh.count = 0
  mesh.castShadow = true
  mesh.frustumCulled = false
  mesh.setColorAt(0, new THREE.Color(1, 1, 1))
  const matrices = mesh.instanceMatrix.array as Float32Array
  const colours = mesh.instanceColor!.array as Float32Array
  let seenVersion = -1
  return {
    mesh,
    sync() {
      // a pile at rest is written once: only a thrown, moving or removed piece rewrites the instances
      if (terrain.debrisVersion === seenVersion) return
      seenVersion = terrain.debrisVersion
      const pieces = terrain.debris()
      let count = 0
      // Written straight into the instance arrays, with no three.js call in between: a double passed to a call that V8 does not inline is boxed, and this loop is every moving
      // piece in every frame. The turn is the Euler XYZ → quaternion → `Matrix4.compose` of three.js, step by step.
      for (let at = 0; at < pieces.length; at++) {
        const piece = pieces[at]!
        const x = piece.position[0]
        const y = piece.position[1]
        const z = piece.position[2]
        // the turn follows the distance travelled, so that a piece at rest stays as it landed
        const travelled = x * 1.7 + z * 1.3 + y
        const ex = piece.spin[0] * travelled * 0.2 + piece.id
        const ey = piece.spin[1] * travelled * 0.2
        const ez = piece.spin[2] * travelled * 0.2
        const c1 = Math.cos(ex / 2)
        const c2 = Math.cos(ey / 2)
        const c3 = Math.cos(ez / 2)
        const s1 = Math.sin(ex / 2)
        const s2 = Math.sin(ey / 2)
        const s3 = Math.sin(ez / 2)
        const qx = s1 * c2 * c3 + c1 * s2 * s3
        const qy = c1 * s2 * c3 - s1 * c2 * s3
        const qz = c1 * c2 * s3 + s1 * s2 * c3
        const qw = c1 * c2 * c3 - s1 * s2 * s3
        const x2 = qx + qx
        const y2 = qy + qy
        const z2 = qz + qz
        const xx = qx * x2
        const xy = qx * y2
        const xz = qx * z2
        const yy = qy * y2
        const yz = qy * z2
        const zz = qz * z2
        const wx = qw * x2
        const wy = qw * y2
        const wz = qw * z2
        const shape = TERRAIN_PIECE_SHAPE[piece.kind]
        const sx = shape[0] * piece.radius
        const sy = shape[1] * piece.radius
        const sz = shape[2] * piece.radius
        const m = count * 16
        matrices[m] = (1 - (yy + zz)) * sx
        matrices[m + 1] = (xy + wz) * sx
        matrices[m + 2] = (xz - wy) * sx
        matrices[m + 3] = 0
        matrices[m + 4] = (xy - wz) * sy
        matrices[m + 5] = (1 - (xx + zz)) * sy
        matrices[m + 6] = (yz + wx) * sy
        matrices[m + 7] = 0
        matrices[m + 8] = (xz + wy) * sz
        matrices[m + 9] = (yz - wx) * sz
        matrices[m + 10] = (1 - (xx + yy)) * sz
        matrices[m + 11] = 0
        matrices[m + 12] = x
        matrices[m + 13] = y
        matrices[m + 14] = z
        matrices[m + 15] = 1
        const rgb = terrain.material(piece.material).color
        const tone = 0.85 + ((piece.id * 37) % 30) / 100
        const c = count * 3
        colours[c] = rgb[0] * tone
        colours[c + 1] = rgb[1] * tone
        colours[c + 2] = rgb[2] * tone
        count++
      }
      mesh.count = count
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    },
    dispose() {
      geometry.dispose()
      material.dispose()
      mesh.removeFromParent()
    },
  }
}

const CRACK_LIFT = 0.004
/** Quads all the cracks of the terrain can take at once; past it the farthest stars are left out. */
const MAX_CRACK_QUADS = 8192
/** A crack shows the material's own colour, much darker: the shadow inside the line. */
const CRACK_SHADE = 0.22
/** Under this luminance a surface is dark (asphalt) and its cracks are drawn lighter than it. */
const DARK_SURFACE = 0.1
const DUST_LIFT = 2
const DUST_GREY = 0.12

/**
 * The cracks of rigid ground (`Terrain.cracks`) as thin ribbons on the surface, wide at the point and thin at the tips, in one draw call. The geometry is rebuilt only when a crack
 * is added or grows, or the ground under them moves, never per frame.
 */
export function createCrackLayer(THREE: ThreeLib, terrain: Terrain): { mesh: THREE_NS.Mesh; sync(): void; dispose(): void } {
  const positions = new Float32Array(MAX_CRACK_QUADS * 4 * 3)
  const colours = new Float32Array(MAX_CRACK_QUADS * 4 * 3)
  const indices = new Uint32Array(MAX_CRACK_QUADS * 6)
  for (let quad = 0; quad < MAX_CRACK_QUADS; quad++) {
    const first = quad * 4
    indices.set([first, first + 2, first + 1, first + 1, first + 2, first + 3], quad * 6)
  }
  const geometry = new THREE.BufferGeometry()
  const position = new THREE.BufferAttribute(positions, 3)
  const colour = new THREE.BufferAttribute(colours, 3)
  position.setUsage(THREE.DynamicDrawUsage)
  colour.setUsage(THREE.DynamicDrawUsage)
  geometry.setAttribute('position', position)
  geometry.setAttribute('color', colour)
  geometry.setIndex(new THREE.BufferAttribute(indices, 1))
  geometry.setDrawRange(0, 0)
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = 'terrain-cracks'
  mesh.frustumCulled = false
  mesh.renderOrder = 2
  let seen = -1
  let groundMoved = false
  const stopListening = terrain.onDeform(() => {
    groundMoved = true
  })
  const lift = (x: number, z: number): number => terrain.heightAt(x, z) + CRACK_LIFT
  return {
    mesh,
    sync() {
      const cracks = terrain.cracks()
      if (seen === terrain.cracksVersion && !(groundMoved && cracks.length > 0)) return
      seen = terrain.cracksVersion
      groundMoved = false
      let quad = 0
      // the newest first: when the buffer is full, it is the old hairlines that go unseen
      for (let n = cracks.length - 1; n >= 0 && quad < MAX_CRACK_QUADS; n--) {
        const crack = cracks[n]!
        const tone = terrain.material(crack.material).color
        // on a dark surface (asphalt) a crack reads by the grey dust of the broken binder at its lips, not by a shadow darker than black
        const dark = tone[0] * 0.3 + tone[1] * 0.59 + tone[2] * 0.11 < DARK_SURFACE
        const k = dark ? DUST_LIFT : CRACK_SHADE
        const r = dark ? Math.min(1, tone[0] * k + DUST_GREY) : tone[0] * k
        const g = dark ? Math.min(1, tone[1] * k + DUST_GREY) : tone[1] * k
        const b = dark ? Math.min(1, tone[2] * k + DUST_GREY) : tone[2] * k
        for (const s of crackLines(crack)) {
          if (quad >= MAX_CRACK_QUADS) break
          if (!terrain.contains(s.x0, s.z0) || !terrain.contains(s.x1, s.z1)) continue
          const length = Math.hypot(s.x1 - s.x0, s.z1 - s.z0)
          if (length < 1e-5) continue
          // across the line, half the width each side
          const ax = -(s.z1 - s.z0) / length
          const az = (s.x1 - s.x0) / length
          const corners = [
            [s.x0 + ax * s.w0 * 0.5, s.z0 + az * s.w0 * 0.5],
            [s.x0 - ax * s.w0 * 0.5, s.z0 - az * s.w0 * 0.5],
            [s.x1 + ax * s.w1 * 0.5, s.z1 + az * s.w1 * 0.5],
            [s.x1 - ax * s.w1 * 0.5, s.z1 - az * s.w1 * 0.5],
          ] as const
          corners.forEach(([x, z], corner) => {
            const at = (quad * 4 + corner) * 3
            positions[at] = x
            positions[at + 1] = lift(x, z)
            positions[at + 2] = z
            colours[at] = r
            colours[at + 1] = g
            colours[at + 2] = b
          })
          quad++
        }
      }
      position.needsUpdate = true
      colour.needsUpdate = true
      geometry.setDrawRange(0, quad * 6)
    },
    dispose() {
      stopListening()
      geometry.dispose()
      material.dispose()
    },
  }
}
