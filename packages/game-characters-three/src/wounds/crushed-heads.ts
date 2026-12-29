import { BLOOD } from '@adatechnology/game-contracts'

import type { THREE_NS, Three } from '../three'

/** Design values, no source: what is left of a head under a heel (m, from its middle), the seconds it takes to give and how long it lies there. */
const LONG = 0.145
const WIDE = 0.125
const FLAT = 0.03
const ROUND = 0.1
const GIVES = 0.09
const LASTS = 60
const SINKS = 3
const SINK_DEPTH = 0.08
const TINTS = { skin: 0x76604c, hair: 0x1c1511, meat: 0x5c100e, bone: 0xc9b894, brain: 0x9a6a62 } as const

/** How far over the mass's surface under it the middle of a piece stands, metres. */
const SEAT = { plate: 0.0025, lump: 0.004 } as const

type Tint = keyof typeof TINTS | 'blood'
/** A plate of the skull: where it stands in the mass, how it leans and turns, and its size. */
const SHARDS: readonly (readonly [x: number, z: number, lean: number, turn: number, size: number])[] = [
  [0.06, 0.035, 0.9, 0.4, 0.05], [-0.06, 0.02, 1.1, 2.3, 0.042], [0.01, -0.07, 0.7, 4.1, 0.055], [0.09, -0.03, 0.35, 5.2, 0.036], [-0.03, 0.09, 0.5, 1.2, 0.045],
  [-0.1, -0.05, 0.25, 3.3, 0.034], [0.03, 0.12, 0.2, 0.2, 0.03], [-0.02, 0, 1.3, 2.9, 0.038],
]
const LUMPS: readonly (readonly [x: number, z: number, size: number])[] = [[0.02, 0.02, 0.042], [-0.035, -0.03, 0.036], [0.055, -0.055, 0.026], [-0.07, 0.06, 0.022], [0.11, 0.06, 0.018]]

/** Not smooth, the same on every head: the edge of what burst. */
const roughAt = (x: number, z: number): number => 0.5 + 0.5 * Math.sin(x * 61 + z * 37) * Math.sin(z * 73 - x * 29)

/** The flattened mass: scalp and hair over it, burst open in the middle, the plates of the skull standing out of it and what they held. */
const crushedGeometry = (THREE: Three): THREE_NS.BufferGeometry => {
  const position: number[] = [], normal: number[] = [], color: number[] = []
  const colors = { ...Object.fromEntries(Object.entries(TINTS).map(([id, hex]) => [id, new THREE.Color(hex)])), blood: new THREE.Color(BLOOD.fresh.thick) } as Record<Tint, THREE_NS.Color>
  const tint = new THREE.Color()
  const add = (part: THREE_NS.BufferGeometry, tintAt: (x: number, y: number, z: number, k: number) => void): void => {
    const flat = part.index ? part.toNonIndexed() : part
    if (flat !== part) flat.computeVertexNormals()
    const at = flat.getAttribute('position'), out = flat.getAttribute('normal')
    for (let k = 0; k < at.count; k++) {
      position.push(at.getX(k), at.getY(k), at.getZ(k))
      normal.push(out.getX(k), out.getY(k), out.getZ(k))
      tintAt(at.getX(k), at.getY(k), at.getZ(k), k)
      color.push(tint.r, tint.g, tint.b)
    }
    part.dispose()
    if (flat !== part) flat.dispose()
  }

  const mass = new THREE.IcosahedronGeometry(1, 5)
  const at = mass.getAttribute('position')
  for (let k = 0; k < at.count; k++) {
    const [x, y, z] = [at.getX(k), at.getY(k), at.getZ(k)]
    const far = Math.hypot(x, z), rough = roughAt(x * LONG, z * WIDE)
    const spread = 1 + 0.22 * rough * far
    // pressed in where the heel was, thicker towards the edge
    at.setXYZ(k, x * LONG * spread, Math.max(0, y) * FLAT * (0.55 + 0.75 * rough * far) + 0.002, z * WIDE * spread)
  }
  mass.computeVertexNormals()
  // what stands in the mass is seated on its surface there, not at one height: where the two ran nearly level they flickered (CLAUDE.md §13)
  const surface = new THREE.Mesh(mass.clone())
  const down = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0))
  const topAt = (x: number, z: number): number => {
    down.ray.origin.set(x, 1, z)
    return down.intersectObject(surface)[0]?.point.y ?? 0
  }
  add(mass, (x, _y, z) => {
    const far = Math.hypot(x / LONG, z / WIDE), rough = roughAt(x * 1.7, z * 1.4)
    if (far < 0.5 + 0.3 * rough) tint.copy(colors.meat).lerp(colors.blood, 0.6 * rough)
    else tint.copy(z > 0.02 ? colors.skin : colors.hair).lerp(colors.blood, 0.25 + 0.6 * rough)
  })
  const turn = new THREE.Matrix4(), way = new THREE.Euler()
  for (const [x, z, lean, round, size] of SHARDS) {
    const plate = new THREE.CylinderGeometry(size, size * 0.8, 0.005, 5, 1)
    plate.scale(1, 1, 0.62)
    plate.applyMatrix4(turn.makeRotationFromEuler(way.set(lean, round, 0, 'YXZ')).setPosition(x, topAt(x, z) + SEAT.plate + size * 0.45 * Math.sin(lean), z))
    add(plate, (px, py) => void tint.copy(colors.bone).lerp(colors.blood, py < FLAT ? 0.75 : 0.18 + 0.3 * roughAt(px * 3, py * 5)))
  }
  for (const [x, z, size] of LUMPS) {
    const lump = new THREE.IcosahedronGeometry(size, 2)
    lump.scale(1, 0.5, 0.8)
    lump.translate(x, topAt(x, z) + SEAT.lump, z)
    add(lump, (px, _py, pz) => void tint.copy(colors.brain).lerp(colors.blood, 0.25 + 0.55 * roughAt(px * 4, pz * 4)))
  }
  surface.geometry.dispose()
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3))
  return geometry
}

export type CrushedHeads = {
  /** The head at (`x`, `z`) gives, `yaw` the way it lay; the floor is at `floor`. The body itself is drawn without it (`MISSING.SKULL`). */
  crush(head: { readonly x: number; readonly z: number; readonly yaw: number; readonly floor?: number }): void
  update(dt: number): void
  clear(): void
  dispose(): void
}

/** What a heel leaves of the heads it comes down on: it goes flat in the time the foot takes, and lies there. A fixed number of them, the oldest gives way. */
export const createCrushedHeads = (THREE: Three, scene: THREE_NS.Object3D, capacity = 16): CrushedHeads => {
  const geometry = crushedGeometry(THREE)
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38 })
  const mesh = new THREE.InstancedMesh(geometry, material, capacity)
  mesh.castShadow = true
  mesh.receiveShadow = true
  mesh.frustumCulled = false
  scene.add(mesh)
  const heads = Array.from({ length: capacity }, () => ({ isThere: false, age: 0, x: 0, z: 0, yaw: 0, floor: 0 }))
  const matrix = new THREE.Matrix4(), place = new THREE.Vector3(), way = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), scale = new THREE.Vector3()
  let next = 0
  const write = (n: number, across: number, high: number, sunk: number): void => {
    const head = heads[n]!
    mesh.setMatrixAt(n, matrix.compose(place.set(head.x, head.floor - sunk, head.z), way.setFromAxisAngle(up, head.yaw), scale.set(across, high, across)))
    mesh.instanceMatrix.needsUpdate = true
  }
  const hide = (n: number): void => {
    heads[n]!.isThere = false
    write(n, 0, 0, 0)
  }
  heads.forEach((_, n) => hide(n))
  return {
    crush({ x, z, yaw, floor = 0 }) {
      Object.assign(heads[next]!, { isThere: true, age: 0, x, z, yaw, floor })
      write(next, 0.62, ROUND / FLAT, 0)
      next = (next + 1) % capacity
    },
    update(dt) {
      for (let n = 0; n < capacity; n++) {
        const head = heads[n]!
        if (!head.isThere) continue
        const before = head.age
        head.age += dt
        if (head.age > LASTS + SINKS) hide(n)
        else if (before < GIVES) {
          const share = Math.min(1, head.age / GIVES)
          write(n, 0.62 + 0.38 * share, ROUND / FLAT + (1 - ROUND / FLAT) * share, 0)
        } else if (head.age > LASTS) write(n, 1, 1, ((head.age - LASTS) / SINKS) * SINK_DEPTH)
      }
    },
    clear: () => heads.forEach((_, n) => hide(n)),
    dispose() {
      scene.remove(mesh)
      mesh.dispose()
      geometry.dispose()
      material.dispose()
    },
  }
}
