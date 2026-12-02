// A wire strung between two points the host moves (a drop from a pole to a house): drawn as a tube along the shape its span takes between them (`solveSpan` of
// game-interactables), rewritten in place when an end moves. Past its material's strength it snaps at the end that pulls the harder, and from then on hangs from
// the end that held, down to the ground and along it (`hangTail`).
import { hangTail, solveSpan } from '@adatechnology/game-interactables'
import type { Span, SpanShape } from '@adatechnology/game-interactables'

import type { ThreeLib, ThreeNS, Vec3 } from './types'

/** An end that moved less than this (metres) since the wire was last drawn leaves it as it is. */
const MOVED = 1e-3

export type SpanWireOptions = {
  readonly span: Span
  /** Radius the wire is drawn with, metres. */
  readonly radius: number
  readonly material: ThreeNS.Material
  /** Points along the wire (default 16). */
  readonly segments?: number
  /** Sides of the tube (default 5). */
  readonly radialSegments?: number
  /** Height of the ground under a point of the frame the ends are given in. */
  readonly ground?: (x: number, z: number) => number
  /** Called once, when the wire snaps. */
  readonly onSnap?: (end: 'from' | 'to', shape: SpanShape) => void
}

export type SpanWire = {
  /** The tube, in the frame the ends are given in (add it to that frame's object). */
  readonly mesh: ThreeNS.Mesh
  /** The end it snapped at, null while it holds. */
  readonly snapped: 'from' | 'to' | null
  /** Draws the wire between where its ends are now; returns the shape it took, or null when neither end moved. */
  update(from: Vec3, to: Vec3): SpanShape | null
  dispose(): void
}

/** A tube of `rings` rings of `sides` vertices, with its index; positions and normals are written by `writeTube`. */
function tubeGeometry(THREE: ThreeLib, rings: number, sides: number): ThreeNS.BufferGeometry {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(rings * sides * 3), 3))
  geometry.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(rings * sides * 3), 3))
  const index: number[] = []
  for (let r = 0; r + 1 < rings; r++) {
    for (let s = 0; s < sides; s++) {
      const a = r * sides + s
      const b = r * sides + ((s + 1) % sides)
      index.push(a, a + sides, b, b, a + sides, b + sides)
    }
  }
  geometry.setIndex(index)
  return geometry
}

type Frame = { readonly n: Vec3; readonly b: Vec3 }

/** Two sides square to the line through a point's neighbours: across it and the vertical, or across it and x where it runs up and down. */
function frameAt(points: readonly Vec3[], i: number): Frame {
  const before = points[Math.max(0, i - 1)]!
  const after = points[Math.min(points.length - 1, i + 1)]!
  const length = Math.hypot(after[0] - before[0], after[1] - before[1], after[2] - before[2]) || 1
  const t: Vec3 = [(after[0] - before[0]) / length, (after[1] - before[1]) / length, (after[2] - before[2]) / length]
  const upright = Math.abs(t[1]) > 0.9
  const raw: Vec3 = upright ? [0, t[2], -t[1]] : [-t[2], 0, t[0]]
  const nl = Math.hypot(raw[0], raw[1], raw[2]) || 1
  const n: Vec3 = [raw[0] / nl, raw[1] / nl, raw[2] / nl]
  return { n, b: [t[1] * n[2] - t[2] * n[1], t[2] * n[0] - t[0] * n[2], t[0] * n[1] - t[1] * n[0]] }
}

/** One ring of the tube round each point. */
function writeTube(geometry: ThreeNS.BufferGeometry, points: readonly Vec3[], radius: number, sides: number): void {
  const position = geometry.getAttribute('position') as ThreeNS.BufferAttribute
  const normal = geometry.getAttribute('normal') as ThreeNS.BufferAttribute
  for (let i = 0; i < points.length; i++) {
    const { n, b } = frameAt(points, i)
    const p = points[i]!
    for (let s = 0; s < sides; s++) {
      const angle = (s / sides) * Math.PI * 2
      const ox = n[0] * Math.cos(angle) + b[0] * Math.sin(angle)
      const oy = n[1] * Math.cos(angle) + b[1] * Math.sin(angle)
      const oz = n[2] * Math.cos(angle) + b[2] * Math.sin(angle)
      position.setXYZ(i * sides + s, p[0] + ox * radius, p[1] + oy * radius, p[2] + oz * radius)
      normal.setXYZ(i * sides + s, ox, oy, oz)
    }
  }
  position.needsUpdate = true
  normal.needsUpdate = true
  geometry.computeBoundingSphere()
  geometry.computeBoundingBox()
}

const movedFrom = (last: Vec3 | null, now: Vec3): boolean => !last || Math.hypot(now[0] - last[0], now[1] - last[1], now[2] - last[2]) > MOVED

/** A wire between two points that hangs as its span does and snaps past its material's strength. */
export function createSpanWire(THREE: ThreeLib, options: SpanWireOptions): SpanWire {
  const segments = Math.max(2, Math.floor(options.segments ?? 16))
  const sides = Math.max(3, Math.floor(options.radialSegments ?? 5))
  const geometry = tubeGeometry(THREE, segments, sides)
  const mesh = new THREE.Mesh(geometry, options.material)
  mesh.name = 'span-wire'
  mesh.castShadow = true
  const ground = options.ground ? { ground: options.ground } : {}
  const clearance = options.radius
  let snapped: 'from' | 'to' | null = null
  let lastFrom: Vec3 | null = null
  let lastTo: Vec3 | null = null
  return {
    mesh,
    get snapped() {
      return snapped
    },
    update(from, to) {
      if (!movedFrom(lastFrom, from) && !movedFrom(lastTo, to)) return null
      lastFrom = [from[0], from[1], from[2]]
      lastTo = [to[0], to[1], to[2]]
      const shape = solveSpan({ span: options.span, from, to, segments, clearance, ...ground })
      if (!snapped && shape.snaps) {
        snapped = shape.snaps
        options.onSnap?.(shape.snaps, shape)
      }
      if (!snapped) {
        writeTube(geometry, shape.points, options.radius, sides)
        return shape
      }
      // what is left hangs from the end that held, its loose end lying toward where the other end is
      const anchor = snapped === 'from' ? to : from
      const other = snapped === 'from' ? from : to
      const toward: Vec3 = [other[0] - anchor[0], 0, other[2] - anchor[2]]
      writeTube(geometry, hangTail({ anchor, length: options.span.length, toward, segments, clearance, ...ground }), options.radius, sides)
      return shape
    },
    dispose() {
      mesh.removeFromParent()
      geometry.dispose()
    },
  }
}
