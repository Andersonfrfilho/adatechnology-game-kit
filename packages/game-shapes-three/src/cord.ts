import type * as ThreeNS from 'three'

export type Vec3 = [number, number, number]
type ThreeLib = typeof ThreeNS

/**
 * Points of a hanging cord between `a` and `b` (n points including both ends, n >= 2). The deepest point sits `sag` meters below
 * the straight line between the ends, on a real catenary (y = a cosh(x/a)); when the ends differ in height the curve is
 * measured against the straight line between them.
 */
export function catenary(a: Vec3, b: Vec3, sag: number, n = 12): Vec3[] {
  const count = Math.max(2, Math.floor(n))
  const { span, c } = catenaryOf(a[0], a[1], a[2], b[0], b[1], b[2], sag)
  const out: Vec3[] = []
  for (let i = 0; i < count; i++) {
    const s = i / (count - 1)
    out.push([a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s + catenaryDrop(span, c, s), a[2] + (b[2] - a[2]) * s])
  }
  return out
}

/** The span of a cord between two points (its horizontal run, or its length when it hangs straight down) and the parameter `c` of its catenary (0 when it hangs straight). */
const catenaryOf = (ax: number, ay: number, az: number, bx: number, by: number, bz: number, sag: number): { span: number; c: number } => {
  const span = Math.hypot(bx - ax, bz - az) || Math.hypot(bx - ax, by - ay, bz - az)
  const depth = Math.max(0, sag)
  if (depth <= 1e-6 || span <= 1e-6) return { span, c: 0 }
  // Solve depth = c (cosh(span / 2c) - 1) for c by bisection (depth grows as c shrinks).
  let lo = 1e-4
  let hi = span * 1000
  for (let i = 0; i < 80; i++) {
    const c = (lo + hi) / 2
    const d = c * (Math.cosh(span / (2 * c)) - 1)
    if (d > depth) lo = c
    else hi = c
  }
  return { span, c: (lo + hi) / 2 }
}

/** How far below the straight line the cord hangs at `s` (0..1 along it). */
const catenaryDrop = (span: number, c: number, s: number): number => (c > 0 ? c * (Math.cosh(((s - 0.5) * span) / c) - Math.cosh(span / (2 * c))) : 0)

/** A thin tube through `points` (Catmull-Rom smoothed) for wires, cords and conduits. */
export function createCord(THREE: ThreeLib, points: readonly Vec3[], radius: number, material: ThreeNS.Material, radialSegments = 5): ThreeNS.Mesh {
  if (points.length < 2) throw new Error('createCord needs at least two points')
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p[0], p[1], p[2])), false, 'centripetal')
  const segments = Math.max(4, (points.length - 1) * 4)
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, segments, radius, radialSegments, false), material)
  mesh.name = 'cord'
  mesh.castShadow = true
  return mesh
}

/** A point as three.js and plain objects give it. */
export interface PointLike {
  readonly x: number
  readonly y: number
  readonly z: number
}

/** A cord that hangs again between two moving ends every frame (a hose from a pack to the hand): one geometry, rewritten in place. */
export interface HangingCord {
  readonly mesh: ThreeNS.Mesh
  /** Hangs the cord from `a` to `b` with `sag` (m) below the straight line, rewriting its geometry in place: no allocation. */
  hang(a: PointLike, b: PointLike, sag: number): void
}

/**
 * A tube of `segments` lengths around a catenary between two ends that move (`createCord` draws one that stays). The vertices and normals are written in place on every `hang`, the rings
 * carried along the cord by parallel transport, so nothing is made or freed per frame.
 */
export function createHangingCord(THREE: ThreeLib, options: { readonly segments: number; readonly radius: number; readonly material: ThreeNS.Material; readonly radialSegments?: number }): HangingCord {
  const segments = Math.max(1, Math.floor(options.segments))
  const radial = Math.max(3, Math.floor(options.radialSegments ?? 5))
  const ring = radial + 1
  const positions = new Float32Array((segments + 1) * ring * 3)
  const normals = new Float32Array((segments + 1) * ring * 3)
  const index: number[] = []
  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * ring + j
      const b = (i + 1) * ring + j
      index.push(a, b, a + 1, b, b + 1, a + 1)
    }
  }
  const geometry = new THREE.BufferGeometry()
  const positionAttribute = new THREE.BufferAttribute(positions, 3)
  const normalAttribute = new THREE.BufferAttribute(normals, 3)
  geometry.setAttribute('position', positionAttribute)
  geometry.setAttribute('normal', normalAttribute)
  geometry.setIndex(index)
  const sphere = new THREE.Sphere()
  geometry.boundingSphere = sphere
  const mesh = new THREE.Mesh(geometry, options.material)
  mesh.name = 'cord'
  mesh.castShadow = true
  const centre = new Float64Array((segments + 1) * 3)
  const tangent = new THREE.Vector3()
  const normal = new THREE.Vector3()
  const binormal = new THREE.Vector3()
  const previous = new THREE.Vector3()
  const low = new THREE.Vector3()
  const high = new THREE.Vector3()
  const tangentAt = (i: number): void => {
    const from = Math.max(0, i - 1)
    const to = Math.min(segments, i + 1)
    tangent.set(centre[to * 3]! - centre[from * 3]!, centre[to * 3 + 1]! - centre[from * 3 + 1]!, centre[to * 3 + 2]! - centre[from * 3 + 2]!).normalize()
  }
  return {
    mesh,
    hang(a, b, sag) {
      const { span, c } = catenaryOf(a.x, a.y, a.z, b.x, b.y, b.z, sag)
      for (let i = 0; i <= segments; i++) {
        const s = i / segments
        centre[i * 3] = a.x + (b.x - a.x) * s
        centre[i * 3 + 1] = a.y + (b.y - a.y) * s + catenaryDrop(span, c, s)
        centre[i * 3 + 2] = a.z + (b.z - a.z) * s
      }
      low.set(Infinity, Infinity, Infinity)
      high.set(-Infinity, -Infinity, -Infinity)
      for (let i = 0; i <= segments; i++) {
        tangentAt(i)
        if (i === 0) {
          // a first normal across the tangent, from the axis it leans on least
          const ax = Math.abs(tangent.x)
          const ay = Math.abs(tangent.y)
          const az = Math.abs(tangent.z)
          normal.set(ax <= ay && ax <= az ? 1 : 0, ay < ax && ay <= az ? 1 : 0, az < ax && az < ay ? 1 : 0)
          normal.sub(binormal.copy(tangent).multiplyScalar(normal.dot(tangent))).normalize()
        } else {
          // parallel transport: the last normal, without its part along the new tangent
          normal.copy(previous).sub(binormal.copy(tangent).multiplyScalar(previous.dot(tangent))).normalize()
        }
        previous.copy(normal)
        binormal.crossVectors(tangent, normal)
        const px = centre[i * 3]!
        const py = centre[i * 3 + 1]!
        const pz = centre[i * 3 + 2]!
        for (let j = 0; j <= radial; j++) {
          const angle = (j / radial) * Math.PI * 2
          const cos = Math.cos(angle)
          const sin = -Math.sin(angle)
          const nx = cos * normal.x + sin * binormal.x
          const ny = cos * normal.y + sin * binormal.y
          const nz = cos * normal.z + sin * binormal.z
          const at = (i * ring + j) * 3
          normals[at] = nx
          normals[at + 1] = ny
          normals[at + 2] = nz
          positions[at] = px + options.radius * nx
          positions[at + 1] = py + options.radius * ny
          positions[at + 2] = pz + options.radius * nz
        }
        low.set(Math.min(low.x, px), Math.min(low.y, py), Math.min(low.z, pz))
        high.set(Math.max(high.x, px), Math.max(high.y, py), Math.max(high.z, pz))
      }
      positionAttribute.needsUpdate = true
      normalAttribute.needsUpdate = true
      sphere.center.addVectors(low, high).multiplyScalar(0.5)
      sphere.radius = sphere.center.distanceTo(high) + options.radius
    },
  }
}
