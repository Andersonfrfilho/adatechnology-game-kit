import { skeleton as pure } from '@adatechnology/game-characters'
import type * as THREE_NS from 'three'

/**
 * Interpenetration harness: named volumes attached to a posed body, measured against each other over demo sequences, bodies and samples.
 *
 * A `Volume` is a stack of elliptic rings (the same `{ y, breadth, depth, cx, cz }` rings the mannequin lofts its pieces through) in a moving `Frame`, plus the surface points
 * that represent it (a mesh's vertices, or points sampled around its own rings). `depthAt` is how far a world point lies inside the stack: (1 - u) times the ring's smaller
 * semi-axis, u the elliptic radius (a lower bound of the distance to the surface, as `penetrationsOf` reads it). A pair `[a, b]` is measured both ways: every point of `a`
 * in `b` and every point of `b` in `a`; the deepest per (sequence, sample, body, pair) makes one row.
 *
 * To add a pair (a body region, later a clothing layer, hair, an accessory): build its `Volume` in the `scene` callback from what it is attached to (`ringVolume` with a
 * `jointFrame` for a pure section stack, `meshVolume` with an `objectFrame` for a drawn piece whose vertices the mannequin moves), add the ids to `pairs`, and pass the
 * crossings you accept today (named, with the reason) as the `known` set of `unknownCrossings`: anything outside it fails, so a new crossing cannot slip in.
 */
export type Ring = { readonly y: number; readonly breadth: number; readonly depth: number; readonly cx?: number; readonly cz?: number }
/** A rigid frame: world to local and local to world, writing into `out` (no allocation). */
export type Frame = {
  toLocal(x: number, y: number, z: number, out: Float64Array): void
  toWorld(x: number, y: number, z: number, out: Float64Array): void
}
export type Volume = {
  readonly id: string
  /** Visits every surface point of the volume, in world coordinates, at the current pose. */
  points(visit: (x: number, y: number, z: number) => void): void
  /** Depth of a world point inside the volume, metres (0 outside). */
  depthAt(x: number, y: number, z: number): number
}
export type Scene = {
  readonly volumes: readonly Volume[]
  /** Moves the volumes to a posed skeleton (the mannequin's `apply`, or nothing when the volumes read the posed skeleton directly). */
  apply(posed: pure.PosedSkeleton): void
  dispose(): void
}
export type Body = { readonly id: string; readonly skeleton: pure.Skeleton }
export type Crossing = { readonly sequence: string; readonly t: number; readonly label: string; readonly body: string; readonly pair: string; readonly depth: number }

const L = new Float64Array(3)
const W = new Float64Array(3)

/** The frame of joint `i` of a posed skeleton (position and orientation quaternion of `posed`). */
export const jointFrame = (posed: pure.PosedSkeleton, i: number): Frame => {
  const rotate = (x: number, y: number, z: number, sign: number, out: Float64Array): void => {
    const o = posed.orientation
    const qx = sign * o[i * 4]!, qy = sign * o[i * 4 + 1]!, qz = sign * o[i * 4 + 2]!, qw = o[i * 4 + 3]!
    const tx = 2 * (qy * z - qz * y)
    const ty = 2 * (qz * x - qx * z)
    const tz = 2 * (qx * y - qy * x)
    out[0] = x + qw * tx + qy * tz - qz * ty
    out[1] = y + qw * ty + qz * tx - qx * tz
    out[2] = z + qw * tz + qx * ty - qy * tx
  }
  const p = posed.position
  return {
    toLocal: (x, y, z, out) => rotate(x - p[i * 3]!, y - p[i * 3 + 1]!, z - p[i * 3 + 2]!, -1, out),
    toWorld: (x, y, z, out) => {
      rotate(x, y, z, 1, out)
      out[0] += p[i * 3]!
      out[1] += p[i * 3 + 1]!
      out[2] += p[i * 3 + 2]!
    },
  }
}

/** The frame of a scene object (its world matrix, read at every call: call `updateMatrixWorld` after posing). */
export const objectFrame = (THREE: typeof THREE_NS, object: THREE_NS.Object3D): Frame => {
  const v = new THREE.Vector3()
  const inverse = new THREE.Matrix4()
  return {
    toLocal: (x, y, z, out) => {
      inverse.copy(object.matrixWorld).invert()
      v.set(x, y, z).applyMatrix4(inverse)
      out[0] = v.x
      out[1] = v.y
      out[2] = v.z
    },
    toWorld: (x, y, z, out) => {
      v.set(x, y, z).applyMatrix4(object.matrixWorld)
      out[0] = v.x
      out[1] = v.y
      out[2] = v.z
    },
  }
}

/** Depth of a local point in a ring stack sorted by `y` (0 outside its height span). */
const depthInRings = (rings: readonly Ring[], x: number, y: number, z: number): number => {
  if (y < rings[0]!.y || y > rings[rings.length - 1]!.y) return 0
  let k = 0
  while (k < rings.length - 2 && y > rings[k + 1]!.y) k++
  const a = rings[k]!
  const b = rings[k + 1]!
  const t = b.y > a.y ? (y - a.y) / (b.y - a.y) : 0
  const lerp = (p: number, q: number): number => p + (q - p) * t
  const breadth = lerp(a.breadth, b.breadth)
  const depth = lerp(a.depth, b.depth)
  const u = Math.hypot((x - lerp(a.cx ?? 0, b.cx ?? 0)) / (breadth / 2), (z - lerp(a.cz ?? 0, b.cz ?? 0)) / (depth / 2))
  return u >= 1 ? 0 : (1 - u) * (Math.min(breadth, depth) / 2)
}

const sorted = (rings: readonly Ring[]): Ring[] => [...rings].sort((p, q) => p.y - q.y)

/** A ring stack in `frame` whose surface points are sampled on its own rings, `around` per ring and `between` extra rows between two rings. */
export const ringVolume = (id: string, rings: readonly Ring[], frame: Frame, around = 24, between = 3): Volume => {
  const stack = sorted(rings)
  const local: [number, number, number][] = []
  for (let k = 0; k < stack.length; k++) {
    const rows = k < stack.length - 1 ? between + 1 : 1
    for (let r = 0; r < rows; r++) {
      const a = stack[k]!
      const b = stack[Math.min(k + 1, stack.length - 1)]!
      const t = r / rows
      const lerp = (p: number, q: number): number => p + (q - p) * t
      for (let j = 0; j < around; j++) {
        const angle = (j / around) * 2 * Math.PI
        local.push([lerp(a.cx ?? 0, b.cx ?? 0) + (Math.cos(angle) * lerp(a.breadth, b.breadth)) / 2, lerp(a.y, b.y), lerp(a.cz ?? 0, b.cz ?? 0) + (Math.sin(angle) * lerp(a.depth, b.depth)) / 2])
      }
    }
  }
  return {
    id,
    points: (visit) => {
      for (const [x, y, z] of local) {
        frame.toWorld(x, y, z, W)
        visit(W[0]!, W[1]!, W[2]!)
      }
    },
    depthAt: (x, y, z) => {
      frame.toLocal(x, y, z, L)
      return depthInRings(stack, L[0]!, L[1]!, L[2]!)
    },
  }
}

/** A drawn piece: its vertices (those `keep` accepts, by index) are the surface points, in the mesh's world frame; the depth reads `rings` in `frame`. */
export const meshVolume = (THREE: typeof THREE_NS, id: string, mesh: THREE_NS.Mesh, rings: readonly Ring[], frame: Frame, keep: (vertex: number) => boolean = () => true): Volume => {
  const stack = sorted(rings)
  const v = new THREE.Vector3()
  const position = (): THREE_NS.BufferAttribute => mesh.geometry.getAttribute('position') as THREE_NS.BufferAttribute
  return {
    id,
    points: (visit) => {
      const p = position()
      for (let i = 0; i < p.count; i++) {
        if (!keep(i)) continue
        v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld)
        visit(v.x, v.y, v.z)
      }
    },
    depthAt: (x, y, z) => {
      frame.toLocal(x, y, z, L)
      return depthInRings(stack, L[0]!, L[1]!, L[2]!)
    },
  }
}

/** The half-space under the floor plane y = `level` (no surface points of its own: pair it with a volume whose points must stay above). */
export const floorVolume = (id = 'floor', level = 0): Volume => ({ id, points: () => {}, depthAt: (_x, y) => Math.max(0, level - y) })

/** Points only (no inside): every vertex of `meshes` in world coordinates, for pairs whose other side is a half-space or a volume that only receives points. */
export const pointsVolume = (THREE: typeof THREE_NS, id: string, meshes: readonly THREE_NS.Mesh[]): Volume => {
  const v = new THREE.Vector3()
  return {
    id,
    points: (visit) => {
      for (const mesh of meshes) {
        const p = mesh.geometry.getAttribute('position') as THREE_NS.BufferAttribute
        for (let i = 0; i < p.count; i++) {
          v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld)
          visit(v.x, v.y, v.z)
        }
      }
    },
    depthAt: () => 0,
  }
}

/** The deepest point of `a` inside `b`. */
const deepest = (a: Volume, b: Volume): number => {
  let worst = 0
  a.points((x, y, z) => {
    const d = b.depthAt(x, y, z)
    if (d > worst) worst = d
  })
  return worst
}

/**
 * Measures every pair on every body over every sequence at `rate` samples per second; returns the rows deeper than `tolerance` (metres, per body and pair), the deepest of each
 * (sequence, sample, body, pair). `pairs` are volume ids; a pair missing on a body is skipped.
 */
export const measureInterpenetration = (options: {
  readonly bodies: readonly Body[]
  readonly sequences: (skeleton: pure.Skeleton) => readonly pure.DemoSequence[]
  readonly rate: number
  readonly scene: (skeleton: pure.Skeleton, posed: pure.PosedSkeleton) => Scene
  readonly pairs: readonly (readonly [string, string])[]
  readonly tolerance: (body: Body, pair: readonly [string, string]) => number
}): Crossing[] => {
  const rows: Crossing[] = []
  for (const body of options.bodies) {
    const { skeleton } = body
    const posed = pure.createPosedSkeleton(skeleton)
    const pose = pure.createPose(skeleton)
    const scene = options.scene(skeleton, posed)
    const byId = new Map(scene.volumes.map((volume) => [volume.id, volume]))
    for (const source of options.sequences(skeleton)) {
      const compiled = pure.compileSequence(skeleton, source)
      const samples = Math.ceil(source.duration * options.rate)
      for (let s = 0; s <= samples; s++) {
        const t = Math.min(source.duration, s / options.rate)
        const { label } = pure.sampleSequence(compiled, t, pose)
        pure.poseSkeleton(skeleton, pose, posed)
        scene.apply(posed)
        for (const pair of options.pairs) {
          const a = byId.get(pair[0])
          const b = byId.get(pair[1])
          if (!a || !b) continue
          const depth = Math.max(deepest(a, b), deepest(b, a))
          if (depth > options.tolerance(body, pair)) rows.push({ sequence: source.id, t, label, body: body.id, pair: `${pair[0]} x ${pair[1]}`, depth })
        }
      }
    }
    scene.dispose()
  }
  return rows
}

/** The key a crossing is known by: sequence, body and pair (not the sample: a known crossing may move in time). */
export const crossingKey = (row: Crossing): string => `${row.sequence} ${row.body} ${row.pair}`

/** The crossings whose key is not in `known` (each key with the reason it is accepted today): the guard expects this to be empty. */
export const unknownCrossings = (rows: readonly Crossing[], known: Readonly<Record<string, string>>): string[] => {
  const worst = new Map<string, Crossing>()
  for (const row of rows) if (!(crossingKey(row) in known) && (worst.get(crossingKey(row))?.depth ?? 0) < row.depth) worst.set(crossingKey(row), row)
  return [...worst.values()].map((row) => `${crossingKey(row)} at ${row.t.toFixed(2)} s (${row.label}) ${(row.depth * 1000).toFixed(1)} mm`)
}

/** A markdown table of the crossings, the deepest per (sequence, label, body, pair) with the time it peaks. */
export const crossingTable = (rows: readonly Crossing[], level: string): string => {
  const worst = new Map<string, Crossing>()
  for (const row of rows) {
    const k = `${row.sequence}|${row.label}|${row.body}|${row.pair}`
    if ((worst.get(k)?.depth ?? 0) < row.depth) worst.set(k, row)
  }
  const lines = [...worst.values()].map((row) => `| ${row.sequence} | ${row.label} (${row.t.toFixed(2)} s) | ${row.body} | ${level} | ${row.pair} | ${(row.depth * 1000).toFixed(1)} |`)
  return ['| sequência | fase (pico) | corpo | nível | par | profundidade mm |', '|---|---|---|---|---|---|', ...lines].join('\n')
}
