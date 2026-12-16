import type * as THREE_NS from 'three'
import { STAIN_SAMPLES, stainThickness } from '@adatechnology/game-fluids'
import type { LiquidDef, StainState, Vec3 } from '@adatechnology/game-fluids'
import type { MaterialCache } from './materials'
import { stainColorOf } from './materials'
import type { QualityProfile } from './quality'
import { clamp } from './util'
import type { ThreeLib } from './types'

/** Periodic Catmull-Rom of the 16 front radii: a smooth outline with `subdiv` points per sample. */
export const smoothOutline = (front: number[], subdiv: number, out?: number[]): number[] => {
  const n = front.length
  const res = out ?? []
  res.length = n * subdiv
  for (let i = 0; i < n; i++) {
    const p0 = front[(i + n - 1) % n]
    const p1 = front[i]
    const p2 = front[(i + 1) % n]
    const p3 = front[(i + 2) % n]
    for (let j = 0; j < subdiv; j++) {
      const t = j / subdiv
      const r = 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t)
      res[i * subdiv + j] = Math.max(0.004, r)
    }
  }
  return res
}

/**
 * One ring of a stain's mesh: where it lies between the centre and the outline (`reach`, 0..1 of the radius, pulled `inset` metres back from it), how high
 * above the surface it stands (`height`, m), how its normal leans outwards (`lean`, rad) and its alpha and colour shade.
 */
interface Ring {
  reach: number
  inset: number
  height: number
  lean: number
  alpha: number
  shade: number
}

/** The flat middle of a pool is laid in this many rings, so it follows the ground under it instead of spanning it from the centre to the rim. */
const BODY_RINGS = 4
/** How finely (m) a vertex over rising ground is drawn back towards the centre. */
const CLIMB_STEP = 0.01

/** Rings of the rounded edge past the flat top: half way down the meniscus and where it meets the surface. */
const EDGE_RINGS = 2

const blankRing = (): Ring => ({ reach: 0, inset: 0, height: 0, lean: 0, alpha: 0, shade: 1 })

interface Fan {
  mesh: THREE_NS.Mesh
  position: Float32Array
  normal: Float32Array
  color: Float32Array
  rings: Ring[]
}

/**
 * One stain: an outer film (the pool itself, as thick as `stainThickness` says, its edge rounded down to the surface at the liquid's contact angle) and an inner
 * glossy fan at `wetRadius` that recedes while it dries, both in one colour (the liquid's while wet, turning to its stain colour as it dries).
 * Both are rings with preallocated buffers; on the ground every vertex lies on `groundAt`, on any other surface on its plane.
 */
export class StainVisual {
  readonly group: THREE_NS.Group
  private readonly outer: Fan
  private readonly inner: Fan
  private readonly ring: number
  private readonly radii: number[] = []
  private readonly tint: THREE_NS.Color
  private readonly fresh: THREE_NS.Color
  stainId = ''
  signature = Number.NaN
  triangles = 0

  constructor(
    private readonly THREE: ThreeLib,
    profile: QualityProfile,
    readonly slot: number,
  ) {
    this.ring = STAIN_SAMPLES * profile.stainSubdiv
    this.group = new THREE.Group()
    this.group.name = 'fluid_stain'
    this.tint = new THREE.Color()
    this.fresh = new THREE.Color()
    this.outer = this.makeFan('fluid_stain_film', 1, BODY_RINGS + EDGE_RINGS)
    this.inner = this.makeFan('fluid_stain_wet', 2, BODY_RINGS)
    this.group.add(this.outer.mesh, this.inner.mesh)
    this.group.visible = false
  }

  private makeFan(name: string, order: number, rings: number): Fan {
    const T = this.THREE
    const count = 1 + this.ring * rings
    const position = new Float32Array(count * 3)
    const color = new Float32Array(count * 4)
    const normal = new Float32Array(count * 3)
    const geometry = new T.BufferGeometry()
    const p = new T.BufferAttribute(position, 3)
    const n = new T.BufferAttribute(normal, 3)
    const c = new T.BufferAttribute(color, 4)
    p.setUsage(T.DynamicDrawUsage)
    n.setUsage(T.DynamicDrawUsage)
    c.setUsage(T.DynamicDrawUsage)
    geometry.setAttribute('position', p)
    geometry.setAttribute('normal', n)
    geometry.setAttribute('color', c)
    const index: number[] = []
    for (let i = 0; i < this.ring; i++) index.push(0, 1 + i, 1 + ((i + 1) % this.ring))
    for (let k = 1; k < rings; k++) {
      const from = 1 + (k - 1) * this.ring
      const to = 1 + k * this.ring
      for (let i = 0; i < this.ring; i++) {
        const j = (i + 1) % this.ring
        index.push(from + i, to + i, to + j, from + i, to + j, from + j)
      }
    }
    geometry.setIndex(index)
    const mesh = new T.Mesh(geometry)
    mesh.name = name
    mesh.frustumCulled = false
    mesh.renderOrder = order
    return { mesh, position, normal, color, rings: Array.from({ length: rings }, blankRing) }
  }

  assign(def: LiquidDef, materials: MaterialCache): void {
    this.outer.mesh.material = materials.stainFilm(def)
    this.inner.mesh.material = materials.stainWet(def)
  }

  hide(): void {
    this.group.visible = false
    this.stainId = ''
    this.signature = Number.NaN
    this.triangles = 0
  }

  /** Rebuild the vertices from the stain state (skipped when nothing changed, the ground under it included). */
  update(stain: StainState, def: LiquidDef, profile: QualityProfile, groundAt?: (x: number, z: number) => number): void {
    const ground = groundAt && stain.surface === 'ground' ? groundAt : undefined
    const mean = stain.front.reduce((s, v) => s + v, 0) / stain.front.length
    let under = 0
    if (ground) {
      const [x, , z] = stain.center
      under = ground(x, z) + ground(x + mean, z) * 2 + ground(x - mean, z) * 3 + ground(x, z + mean) * 5 + ground(x, z - mean) * 7
    }
    const sig =
      stain.center[0] * 3 +
      stain.center[1] * 5 +
      stain.center[2] * 7 +
      stain.front.reduce((s, v, i) => s + v * (i + 1), 0) * 11 +
      stain.wetness * 13 +
      stain.wetRadius * 17 +
      (stain.soaked / (stain.soaked + stain.liters + 1e-6)) * 19 +
      stain.liters * 23 +
      under * 29
    if (sig === this.signature && this.group.visible) return
    this.signature = sig

    const n: Vec3 = stain.normal ?? [0, 1, 0]
    const t1: Vec3 = stain.tangent ?? [1, 0, 0]
    const t2: Vec3 = [n[1] * t1[2] - n[2] * t1[1], n[2] * t1[0] - n[0] * t1[2], n[0] * t1[1] - n[1] * t1[0]]
    smoothOutline(stain.front, profile.stainSubdiv, this.radii)
    const lift = 0.0015 + 0.0004 * (this.slot % 6)
    const wet = clamp(stain.wetness, 0, 1)
    const soakRatio = stain.soaked / (stain.soaked + stain.liters + 1e-6)

    // One liquid, one colour: while wet the whole stain is the liquid's own colour, and only the mark it dries to takes the stain colour. The film and
    // the glossy wet fan share it, so a pool never reads as a second, darker liquid around a lighter one.
    this.tint.setHex(stain.tint?.dry ?? stainColorOf(def))
    this.fresh.setHex(stain.tint?.fresh ?? def.color)
    this.tint.lerp(this.fresh, wet).multiplyScalar(1 - 0.2 * soakRatio)
    const markAlpha = def.leavesMark ? 0.34 : 0.1
    const aMid = (markAlpha + (0.62 - markAlpha) * wet) * (0.75 + 0.25 * Math.min(1, stain.liters * 20 + soakRatio))

    // The edge of a pool is an arc from its flat top down to the surface, met at the contact angle (never past upright, which a top view cannot show).
    const height = stainThickness(stain, def)
    const theta = (clamp(def.contactAngle ?? 90, 5, 90) * Math.PI) / 180
    const curve = height / (1 - Math.cos(theta))
    const width = curve * Math.sin(theta)
    // a pool keeps a sharp edge; what soaked in or dried flat fades out at its rim
    const standing = clamp(height / Math.max(1e-6, stainThickness({ front: stain.front, liters: Infinity }, def)), 0, 1)
    for (let k = 0; k < BODY_RINGS; k++) {
      const ring = this.outer.rings[k]!
      ring.reach = (k + 1) / BODY_RINGS
      ring.inset = width * ring.reach
      ring.height = height
      ring.lean = 0
      ring.alpha = aMid
      ring.shade = 1
    }
    for (let k = 1; k <= EDGE_RINGS; k++) {
      const phi = (theta * k) / EDGE_RINGS
      const ring = this.outer.rings[BODY_RINGS - 1 + k]!
      ring.reach = 1
      ring.inset = width - curve * Math.sin(phi)
      ring.height = height - curve * (1 - Math.cos(phi))
      ring.lean = phi
      ring.alpha = aMid * (0.45 + 0.55 * standing)
      // the meniscus bends the light away: the rim of a standing liquid reads darker than its flat top
      ring.shade = 1 - 0.3 * standing
    }
    this.writeFan(this.outer, stain.center, n, t1, t2, lift, this.tint, height, ground)
    this.outer.mesh.visible = true

    // Inner glossy wet fan, centred where the liquid came in, shrinking as it dries; it fades out at its rim into the film, with no edge between them.
    const wr = clamp(stain.wetRadius, 0, 1)
    const showInner = wr > 0.05 && wet > 0.03
    this.inner.mesh.visible = showInner
    if (showInner) {
      const shift = stain.flow ? -mean * 0.1 * (1 - wr) : 0
      const centre: Vec3 = stain.flow
        ? [stain.center[0] + stain.flow[0] * shift, stain.center[1] + stain.flow[1] * shift, stain.center[2] + stain.flow[2] * shift]
        : stain.center
      const a = clamp(def.opacity, 0.2, 0.85) * wet * 0.8
      for (let k = 0; k < BODY_RINGS; k++) {
        const ring = this.inner.rings[k]!
        ring.reach = (0.9 * wr * (k + 1)) / BODY_RINGS
        ring.inset = 0
        ring.height = height
        ring.lean = 0
        ring.alpha = k === BODY_RINGS - 1 ? 0 : a
        ring.shade = 1
      }
      this.writeFan(this.inner, centre, n, t1, t2, lift + 0.0007, this.tint, height, ground)
    }
    this.triangles = this.ring * (this.outer.rings.length * 2 - 1 + (showInner ? this.inner.rings.length * 2 - 1 : 0))
    this.group.visible = true
  }

  private writeFan(
    fan: Fan,
    center: Vec3,
    n: Vec3,
    t1: Vec3,
    t2: Vec3,
    lift: number,
    tint: THREE_NS.Color,
    height: number,
    groundAt?: (x: number, z: number) => number,
  ): void {
    const place = (index: number, c: number, s: number, up: number): void => {
      const x = center[0] + t1[0] * c + t2[0] * s + n[0] * up
      const z = center[2] + t1[2] * c + t2[2] * s + n[2] * up
      fan.position[index * 3] = x
      fan.position[index * 3 + 1] = groundAt ? groundAt(x, z) + up : center[1] + t1[1] * c + t2[1] * s + n[1] * up
      fan.position[index * 3 + 2] = z
    }
    const paint = (index: number, alpha: number, shade: number): void => {
      fan.color[index * 4] = tint.r * shade
      fan.color[index * 4 + 1] = tint.g * shade
      fan.color[index * 4 + 2] = tint.b * shade
      fan.color[index * 4 + 3] = alpha
    }
    place(0, 0, 0, lift + height)
    fan.normal.set(n, 0)
    // the middle of a pool is where it is deepest, and reads a little darker
    paint(0, fan.rings[0]!.alpha, 0.85)
    // the smoothed outline runs between the samples the world keeps off rising ground: no vertex of it climbs above the pool either
    const top = groundAt ? Math.max(center[1], groundAt(center[0], center[2])) + height + 1e-3 : 0
    const reachable = (cos: number, sin: number, wanted: number): number => {
      if (!groundAt) return wanted
      let radius = wanted
      while (radius > 0 && groundAt(center[0] + (t1[0] * cos + t2[0] * sin) * radius, center[2] + (t1[2] * cos + t2[2] * sin) * radius) > top) radius = Math.max(0, radius - CLIMB_STEP)
      return radius
    }
    for (let k = 0; k < fan.rings.length; k++) {
      const ring = fan.rings[k]!
      const flat = Math.cos(ring.lean)
      const out = Math.sin(ring.lean)
      for (let i = 0; i < this.ring; i++) {
        const a = (i / this.ring) * Math.PI * 2
        const cos = Math.cos(a)
        const sin = Math.sin(a)
        const radius = reachable(cos, sin, Math.max(0, this.radii[i]! * ring.reach - ring.inset))
        const index = 1 + k * this.ring + i
        place(index, cos * radius, sin * radius, lift + ring.height)
        for (let axis = 0; axis < 3; axis++) fan.normal[index * 3 + axis] = n[axis]! * flat + (t1[axis]! * cos + t2[axis]! * sin) * out
        paint(index, ring.alpha, ring.shade)
      }
    }
    const geometry = fan.mesh.geometry
    ;(geometry.getAttribute('position') as THREE_NS.BufferAttribute).needsUpdate = true
    ;(geometry.getAttribute('normal') as THREE_NS.BufferAttribute).needsUpdate = true
    ;(geometry.getAttribute('color') as THREE_NS.BufferAttribute).needsUpdate = true
  }

  dispose(): void {
    for (const fan of [this.outer, this.inner]) fan.mesh.geometry.dispose()
  }
}
