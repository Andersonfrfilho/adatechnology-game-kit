import { BLOOD } from '@adatechnology/game-contracts'

import type { THREE_NS, Three } from '../three'

/** Design values, no source: how long a piece lies there, how long it takes to sink, how high its middle rests, and how much of its speed the floor takes. */
const LASTS = 30
const SINKS = 3
const SINK_DEPTH = 0.06
const FALLS = 9.8
const REST = 0.35
const DRAGS = 5
/** Red meat, the fat on it and the skin on one side. */
const TINTS = { fat: 0x8a5a3c, skin: 0x7a4634, meat: 0x6a1412 } as const

export type MorselTear = {
  /** Where it hangs while it is held (a mouth, a hand); null: nobody holds it any more. */
  readonly at: () => readonly [number, number, number] | null
  /** Seconds it is held before it drops, or is swallowed. */
  readonly holds: number
  /** Swallowed: it gets smaller in the mouth and nothing drops. */
  readonly isEaten?: boolean
  /** Its length (m). */
  readonly size: number
  /** The way it goes when it is let go (m/s). */
  readonly thrown?: readonly [number, number, number]
  readonly floor?: number
}
export type FleshMorsels = {
  tear(morsel: MorselTear): void
  update(dt: number): void
  clear(): void
  dispose(): void
}

/** A torn strip of flesh: thick in the middle, ragged at both ends, skin on one side. One metre long. */
const stripGeometry = (THREE: Three): THREE_NS.BufferGeometry => {
  const geometry = new THREE.IcosahedronGeometry(0.5, 3)
  const position = geometry.getAttribute('position')
  const color = new Float32Array(position.count * 3)
  const [meat, fat, skin, blood] = [TINTS.meat, TINTS.fat, TINTS.skin, BLOOD.fresh.thick].map((hex) => new THREE.Color(hex)) as [THREE_NS.Color, THREE_NS.Color, THREE_NS.Color, THREE_NS.Color]
  const tint = new THREE.Color()
  for (let k = 0; k < position.count; k++) {
    const [x, y, z] = [position.getX(k), position.getY(k), position.getZ(k)]
    const rough = 0.5 + 0.5 * Math.sin(x * 19 + y * 31) * Math.sin(z * 27 - x * 11)
    const ragged = 1 - 0.45 * Math.abs(x * 2) ** 3 * rough
    // it hangs in a bow
    position.setXYZ(k, x * (1 + 0.14 * rough), y * 0.42 * ragged - x * x * 0.5, z * 0.62 * ragged + 0.08 * Math.sin(x * 9))
    tint.copy(meat).lerp(blood, 0.6 * rough)
    if (y > 0.2) tint.copy(y > 0.3 ? skin : fat).lerp(blood, 0.4 + 0.45 * rough)
    tint.toArray(color, k * 3)
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(color, 3))
  geometry.computeVertexNormals()
  return geometry
}

/** The pieces of flesh torn out of a body: in the mouth that has them, then on the floor. A fixed number of them, the oldest gives way. */
export const createFleshMorsels = (THREE: Three, scene: THREE_NS.Object3D, capacity = 48): FleshMorsels => {
  const geometry = stripGeometry(THREE)
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42 })
  const mesh = new THREE.InstancedMesh(geometry, material, capacity)
  mesh.castShadow = true
  mesh.frustumCulled = false
  mesh.count = capacity
  scene.add(mesh)
  type Piece = { tear: MorselTear | null; age: number; heldFor: number; isHeld: boolean; x: number; y: number; z: number; vx: number; vy: number; vz: number; turn: number; spin: number; size: number }
  const pieces = Array.from({ length: capacity }, (): Piece => ({ tear: null, age: 0, heldFor: 0, isHeld: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, turn: 0, spin: 0, size: 0 }))
  const matrix = new THREE.Matrix4(), place = new THREE.Vector3(), way = new THREE.Quaternion(), euler = new THREE.Euler(), scale = new THREE.Vector3()
  let next = 0
  const write = (n: number, size: number, tilt: number, x = pieces[n]!.x, y = pieces[n]!.y, z = pieces[n]!.z, turn = pieces[n]!.turn): void => {
    mesh.setMatrixAt(n, matrix.compose(place.set(x, y, z), way.setFromEuler(euler.set(tilt, turn, tilt * 0.6)), scale.setScalar(size)))
    mesh.instanceMatrix.needsUpdate = true
  }
  const hide = (n: number): void => {
    pieces[n]!.tear = null
    write(n, 0, 0)
  }
  pieces.forEach((_, n) => hide(n))

  const hold = (piece: Piece, n: number, tear: MorselTear, dt: number): void => {
    const at = tear.at()
    piece.heldFor += dt
    if (at) {
      piece.vx = (at[0] - piece.x) / Math.max(dt, 1e-3)
      piece.vz = (at[2] - piece.z) / Math.max(dt, 1e-3)
      ;[piece.x, piece.y, piece.z] = at
    }
    const share = Math.min(1, piece.heldFor / tear.holds)
    if (at && share < 1) return write(n, piece.size * (tear.isEaten ? 1 - 0.75 * share : 1), 0.5 + 0.25 * Math.sin(piece.heldFor * 14))
    if (tear.isEaten) return hide(n)
    piece.isHeld = false
    const [tx, ty, tz] = tear.thrown ?? [0, 0, 0]
    const most = Math.max(1, Math.hypot(piece.vx, piece.vz) / 1.2)
    piece.vx = piece.vx / most + tx
    piece.vz = piece.vz / most + tz
    piece.vy = ty
  }
  /**
   * Let go of, its whole way is known (it meets nothing but the floor): thrown until it lands, then dragged to a stop. Worked out from its age, so it is the same at any frame rate; its place
   * and its speed stay those it was let go with.
   */
  const drop = (piece: Piece, n: number, tear: MorselTear, dt: number): void => {
    piece.age += dt
    if (piece.age > LASTS + SINKS) return hide(n)
    const rest = (tear.floor ?? 0) + piece.size * REST * 0.42
    const height = Math.max(0, piece.y - rest)
    const lands = (piece.vy + Math.sqrt(piece.vy ** 2 + 2 * FALLS * height)) / FALLS
    const isDown = piece.age >= lands
    // it lies still: nothing to write until it sinks
    if (piece.age > Math.max(3, lands + 2) && piece.age <= LASTS) return
    const flown = Math.min(piece.age, lands)
    const goes = flown + (isDown ? (1 - Math.exp(-DRAGS * (piece.age - lands))) / DRAGS : 0)
    const sunk = (Math.max(0, piece.age - LASTS) / SINKS) * SINK_DEPTH
    const y = (isDown ? rest : piece.y + piece.vy * flown - 0.5 * FALLS * flown ** 2) - sunk
    write(n, piece.size, isDown ? 0.08 : 0.5, piece.x + piece.vx * goes, y, piece.z + piece.vz * goes, piece.turn + piece.spin * flown)
  }

  return {
    tear(tear) {
      const at = tear.at()
      if (!at) return
      const n = next
      next = (next + 1) % capacity
      const turn = (n * 2.399) % (Math.PI * 2)
      Object.assign(pieces[n]!, { tear, age: 0, heldFor: 0, isHeld: true, x: at[0], y: at[1], z: at[2], vx: 0, vy: 0, vz: 0, turn, spin: n % 2 ? 5 : -4, size: tear.size })
    },
    update(dt) {
      for (let n = 0; n < capacity; n++) {
        const piece = pieces[n]!
        if (!piece.tear) continue
        if (piece.isHeld) hold(piece, n, piece.tear, dt)
        else drop(piece, n, piece.tear, dt)
      }
    },
    clear: () => pieces.forEach((_, n) => hide(n)),
    dispose() {
      scene.remove(mesh)
      mesh.dispose()
      geometry.dispose()
      material.dispose()
    },
  }
}
