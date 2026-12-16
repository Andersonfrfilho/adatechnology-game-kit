import type { skeleton as pure } from '@adatechnology/game-characters'

import type { THREE_NS, Three } from '../three'

/** The reading layers of the mannequin, each switchable. */
export type ReadingLayers = {
  /** Per joint the axes and the arc of the limit: green inside, red at the limit. */
  readonly axes: boolean
  /** The centre of mass (from the measures' segment masses) and its projection on the floor. */
  readonly centreOfMass: boolean
  /** The convex hull of the foot points near the floor, green while the centre of mass projects inside it, red outside. */
  readonly support: boolean
  /** The path of the hands and the feet. */
  readonly trails: boolean
}
export const NO_LAYERS: ReadingLayers = { axes: false, centreOfMass: false, support: false, trails: false }

export type LayerColors = { readonly inside: number; readonly limit: number; readonly axis: number; readonly mass: number; readonly trail: number }
export const LAYER_COLORS: LayerColors = { inside: 0x2ecc71, limit: 0xe74c3c, axis: 0x3b82f6, mass: 0xf1c40f, trail: 0xff7f50 }

/** Fractions of the body's own lengths that size the drawn layers (they carry no anatomy). */
const ARC_OF_SEGMENT = 0.35
const ARC_STEPS = 16
const LIMIT_BAND = 0.03
const CONTACT_OF_ANKLE = 0.25
const MARK_OF_BALL = 0.6

export type ReadingLayersHandle = {
  readonly group: THREE_NS.Group
  set(flags: Partial<ReadingLayers>): void
  readonly flags: ReadingLayers
  update(posed: pure.PosedSkeleton): void
  /** Where the centre of mass is, after the last `update` (x, y, z in the skeleton frame). */
  readonly centreOfMass: Float64Array
  /** The support polygon points (x, z pairs) after the last `update`, empty when no foot is near the floor. */
  readonly support: readonly number[]
}

type V3 = [number, number, number]

const rotate = (q: Float64Array, o: number, x: number, y: number, z: number, out: V3): V3 => {
  const qx = q[o]!, qy = q[o + 1]!, qz = q[o + 2]!, qw = q[o + 3]!
  const tx = 2 * (qy * z - qz * y)
  const ty = 2 * (qz * x - qx * z)
  const tz = 2 * (qx * y - qy * x)
  out[0] = x + qw * tx + qy * tz - qz * ty
  out[1] = y + qw * ty + qz * tx - qx * tz
  out[2] = z + qw * tz + qx * ty - qy * tx
  return out
}

/** Convex hull of the (x, z) points, counter-clockwise (monotone chain). */
const hullOf = (points: readonly (readonly [number, number])[]): [number, number][] => {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  if (sorted.length < 3) return sorted.map((p) => [p[0], p[1]])
  const cross = (o: readonly [number, number], a: readonly [number, number], b: readonly [number, number]): number => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const half = (list: readonly (readonly [number, number])[]): [number, number][] => {
    const out: [number, number][] = []
    for (const p of list) {
      while (out.length >= 2 && cross(out[out.length - 2]!, out[out.length - 1]!, p) <= 0) out.pop()
      out.push([p[0], p[1]])
    }
    out.pop()
    return out
  }
  return [...half(sorted), ...half([...sorted].reverse())]
}

const insideHull = (hull: readonly (readonly [number, number])[], x: number, z: number): boolean => {
  if (hull.length < 3) return false
  for (let i = 0; i < hull.length; i++) {
    const a = hull[i]!
    const b = hull[(i + 1) % hull.length]!
    if ((b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0]) < 0) return false
  }
  return true
}

/** Builds the layers as one group (a child of the mannequin root, so it moves with it). Everything allocated here is geometry and materials of the group: `discardObject3D` frees it. */
export const createReadingLayers = (THREE: Three, skeleton: pure.Skeleton, footWidth: number, colors: LayerColors = LAYER_COLORS, trailLength = 90): ReadingLayersHandle => {
  const { defs, count, index, measures: m } = skeleton
  const group = new THREE.Group()
  group.name = 'reading-layers'
  const flags: { -readonly [K in keyof ReadingLayers]: ReadingLayers[K] } = { ...NO_LAYERS }
  const lineMaterial = new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false, transparent: true })
  const plain = (color: number): THREE_NS.LineBasicMaterial => new THREE.LineBasicMaterial({ color, depthTest: false, transparent: true })
  const rgb = (hex: number): [number, number, number] => [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255]

  // ---- axes and limit arcs: one group per joint, at the joint, turned like its parent (the axes are given in the parent's frame)
  type Arc = { readonly slot: number; readonly min: number; readonly max: number; readonly line: THREE_NS.LineSegments; readonly u: V3; readonly a: V3; readonly radius: number }
  const axesGroup = new THREE.Group()
  const joints: { readonly i: number; readonly group: THREE_NS.Group; readonly arcs: Arc[] }[] = []
  for (let i = 1; i < count; i++) {
    const def = defs[i]!
    const jointGroup = new THREE.Group()
    const arcs: Arc[] = []
    const end = new THREE.Vector3(skeleton.endOffset[i * 3]!, skeleton.endOffset[i * 3 + 1]!, skeleton.endOffset[i * 3 + 2]!)
    const radius = Math.max(end.length() * ARC_OF_SEGMENT, 1e-4)
    def.axes.forEach((axis, k) => {
      // the axis as the skeleton turns it (the elbow's and the forearm's follow the arm's rest abduction), not the table's
      const a = new THREE.Vector3(skeleton.axis[i * 9 + k * 3]!, skeleton.axis[i * 9 + k * 3 + 1]!, skeleton.axis[i * 9 + k * 3 + 2]!)
      const along = end.clone().sub(a.clone().multiplyScalar(end.dot(a)))
      const u = along.lengthSq() > 1e-12 ? along.normalize() : Math.abs(a.y) < 0.9 ? new THREE.Vector3(0, 1, 0).cross(a).normalize() : new THREE.Vector3(1, 0, 0).cross(a).normalize()
      const v = a.clone().cross(u)
      const min = axis.min.deg
      const max = axis.max.deg
      const positions: number[] = []
      const colorsOf: number[] = []
      for (let s = 0; s < ARC_STEPS; s++) {
        for (const t of [s, s + 1]) {
          const angle = ((min + ((max - min) * t) / ARC_STEPS) * Math.PI) / 180
          positions.push(...u.clone().multiplyScalar(Math.cos(angle) * radius).add(v.clone().multiplyScalar(Math.sin(angle) * radius)).toArray())
          colorsOf.push(...rgb(s === 0 || s === ARC_STEPS - 1 ? colors.limit : colors.inside))
        }
      }
      positions.push(0, 0, 0, ...a.clone().multiplyScalar(radius * 1.2).toArray()) // the axis
      colorsOf.push(...rgb(colors.axis), ...rgb(colors.axis))
      positions.push(0, 0, 0, ...u.clone().multiplyScalar(radius).toArray()) // the needle, rewritten by update()
      colorsOf.push(...rgb(colors.inside), ...rgb(colors.inside))
      const geometry = new THREE.BufferGeometry()
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(colorsOf, 3))
      const line = new THREE.LineSegments(geometry, lineMaterial)
      line.renderOrder = 20
      line.frustumCulled = false
      jointGroup.add(line)
      arcs.push({ slot: skeleton.slot[i]! + k, min, max, line, u: u.toArray() as V3, a: a.toArray() as V3, radius })
    })
    axesGroup.add(jointGroup)
    joints.push({ i, group: jointGroup, arcs })
  }
  axesGroup.visible = false
  group.add(axesGroup)

  // ---- centre of mass and its floor projection
  const markRadius = m.girths.upperArm / (2 * Math.PI) * MARK_OF_BALL
  const comMesh = new THREE.Mesh(new THREE.SphereGeometry(markRadius, 16, 10), new THREE.MeshBasicMaterial({ color: colors.mass, depthTest: false, transparent: true }))
  comMesh.renderOrder = 21
  const dropGeometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(6, 3))
  const drop = new THREE.Line(dropGeometry, plain(colors.mass))
  drop.frustumCulled = false
  drop.renderOrder = 21
  const floorMark = new THREE.Mesh(new THREE.RingGeometry(markRadius * 0.6, markRadius, 20), new THREE.MeshBasicMaterial({ color: colors.mass, side: THREE.DoubleSide, depthTest: false, transparent: true }))
  floorMark.rotation.x = -Math.PI / 2
  floorMark.renderOrder = 21
  const comGroup = new THREE.Group()
  comGroup.add(comMesh, drop, floorMark)
  comGroup.visible = false
  group.add(comGroup)

  // ---- support polygon
  const supportMaterial = new THREE.LineBasicMaterial({ color: colors.inside, depthTest: false, transparent: true })
  const supportGeometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(36), 3))
  const supportLine = new THREE.LineLoop(supportGeometry, supportMaterial)
  supportLine.frustumCulled = false
  supportLine.renderOrder = 21
  supportLine.visible = false
  group.add(supportLine)

  // ---- trails: hands (the end of the wrist) and feet (the toes joint)
  const trailJoints = [
    { id: 'wristL', at: 'end' },
    { id: 'wristR', at: 'end' },
    { id: 'toesL', at: 'position' },
    { id: 'toesR', at: 'position' },
  ] as const
  const trailMaterial = plain(colors.trail)
  const trails = trailJoints.map(() => {
    const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(trailLength * 3), 3))
    const line = new THREE.Line(geometry, trailMaterial)
    line.frustumCulled = false
    line.renderOrder = 21
    line.visible = false
    group.add(line)
    return { line, fresh: true }
  })

  // ---- the body measures the layers need
  const toes = index.get('toesL')!
  const heel: V3 = [0, -m.ankleHeight, -(m.footLength - (skeleton.endOffset[toes * 3 + 2]! + skeleton.offset[toes * 3 + 2]!))]
  const ball = -skeleton.reference[toes * 3 + 1]!
  const contact = m.ankleHeight * CONTACT_OF_ANKLE
  const masses = m.segments
  const handTip = (side: 'L' | 'R'): number => index.get(`middleDIP${side}`)!
  const scratch: V3 = [0, 0, 0]
  const com = new Float64Array(3)
  const supportPoints: number[] = []
  const ix = (name: string): number => index.get(name)!

  const centreOfMassOf = (posed: pure.PosedSkeleton): void => {
    let x = 0, y = 0, z = 0, total = 0
    const add = (mass: number, fraction: number, from: V3, to: V3): void => {
      x += mass * (from[0] + fraction * (to[0] - from[0]))
      y += mass * (from[1] + fraction * (to[1] - from[1]))
      z += mass * (from[2] + fraction * (to[2] - from[2]))
      total += mass
    }
    const p = (name: string): V3 => {
      const i = ix(name)
      return [posed.position[i * 3]!, posed.position[i * 3 + 1]!, posed.position[i * 3 + 2]!]
    }
    const e = (name: string): V3 => {
      const i = ix(name)
      return [posed.end[i * 3]!, posed.end[i * 3 + 1]!, posed.end[i * 3 + 2]!]
    }
    add(masses.head.mass, masses.head.comFraction, e('head'), p('neck'))
    add(masses.trunk.mass, masses.trunk.comFraction, p('neck'), p('pelvis'))
    for (const s of ['L', 'R'] as const) {
      add(masses.upperArm.mass, masses.upperArm.comFraction, p(`shoulder${s}`), p(`elbow${s}`))
      add(masses.forearm.mass, masses.forearm.comFraction, p(`elbow${s}`), p(`wrist${s}`))
      const tip = handTip(s)
      add(masses.hand.mass, masses.hand.comFraction, p(`wrist${s}`), [posed.end[tip * 3]!, posed.end[tip * 3 + 1]!, posed.end[tip * 3 + 2]!])
      add(masses.thigh.mass, masses.thigh.comFraction, p(`hip${s}`), p(`knee${s}`))
      add(masses.shank.mass, masses.shank.comFraction, p(`knee${s}`), p(`ankle${s}`))
      const a = ix(`ankle${s}`)
      const heelWorld = rotate(posed.orientation, a * 4, heel[0], heel[1], heel[2], scratch)
      add(masses.foot.mass, masses.foot.comFraction, [heelWorld[0] + posed.position[a * 3]!, heelWorld[1] + posed.position[a * 3 + 1]!, heelWorld[2] + posed.position[a * 3 + 2]!], e(`toes${s}`))
    }
    com[0] = x / total
    com[1] = y / total
    com[2] = z / total
  }

  const supportOf = (posed: pure.PosedSkeleton): [number, number][] => {
    const candidates: [number, number][] = []
    const half = footWidth / 2
    for (const s of ['L', 'R'] as const) {
      const a = ix(`ankle${s}`)
      const t = ix(`toes${s}`)
      const points: [number, number, number][] = []
      for (const side of [-half, half]) {
        const h = rotate(posed.orientation, a * 4, side, heel[1], heel[2], scratch)
        points.push([h[0] + posed.position[a * 3]!, h[1] + posed.position[a * 3 + 1]!, h[2] + posed.position[a * 3 + 2]!])
        const b = rotate(posed.orientation, t * 4, side, ball, 0, scratch)
        points.push([b[0] + posed.position[t * 3]!, b[1] + posed.position[t * 3 + 1]!, b[2] + posed.position[t * 3 + 2]!])
        const k = rotate(posed.orientation, t * 4, side, skeleton.endOffset[t * 3 + 1]!, skeleton.endOffset[t * 3 + 2]!, scratch)
        points.push([k[0] + posed.position[t * 3]!, k[1] + posed.position[t * 3 + 1]!, k[2] + posed.position[t * 3 + 2]!])
      }
      for (const point of points) if (point[1] <= contact) candidates.push([point[0], point[2]])
    }
    return hullOf(candidates)
  }

  const update = (posed: pure.PosedSkeleton): void => {
    if (flags.axes) {
      for (const joint of joints) {
        const parent = skeleton.parent[joint.i]!
        const base = joint.group
        base.position.set(posed.position[joint.i * 3]!, posed.position[joint.i * 3 + 1]!, posed.position[joint.i * 3 + 2]!)
        if (parent >= 0) base.quaternion.set(posed.orientation[parent * 4]!, posed.orientation[parent * 4 + 1]!, posed.orientation[parent * 4 + 2]!, posed.orientation[parent * 4 + 3]!)
        else base.quaternion.identity()
        for (const arc of joint.arcs) {
          const angle = posed.angles[arc.slot]!
          const tol = (arc.max - arc.min) * LIMIT_BAND
          const atLimit = posed.clamped[arc.slot] === 1 || angle <= arc.min + tol || angle >= arc.max - tol
          const radians = (angle * Math.PI) / 180
          // needle: u turned by `angle` about the axis (u is perpendicular to it)
          const [ux, uy, uz] = arc.u
          const [ax, ay, az] = arc.a
          const vx = ay * uz - az * uy, vy = az * ux - ax * uz, vz = ax * uy - ay * ux
          const c = Math.cos(radians) * arc.radius
          const s = Math.sin(radians) * arc.radius
          const position = arc.line.geometry.getAttribute('position') as THREE_NS.BufferAttribute
          const color = arc.line.geometry.getAttribute('color') as THREE_NS.BufferAttribute
          const n = position.count - 1
          position.setXYZ(n, ux * c + vx * s, uy * c + vy * s, uz * c + vz * s)
          const [r, g, b] = rgb(atLimit ? colors.limit : colors.inside)
          color.setXYZ(n - 1, r, g, b)
          color.setXYZ(n, r, g, b)
          position.needsUpdate = true
          color.needsUpdate = true
        }
      }
    }
    if (flags.centreOfMass || flags.support) centreOfMassOf(posed)
    if (flags.centreOfMass) {
      comMesh.position.set(com[0]!, com[1]!, com[2]!)
      floorMark.position.set(com[0]!, 0.002, com[2]!)
      const attribute = dropGeometry.getAttribute('position') as THREE_NS.BufferAttribute
      attribute.setXYZ(0, com[0]!, com[1]!, com[2]!)
      attribute.setXYZ(1, com[0]!, 0.002, com[2]!)
      attribute.needsUpdate = true
    }
    if (flags.support) {
      const hull = supportOf(posed)
      supportPoints.length = 0
      const attribute = supportGeometry.getAttribute('position') as THREE_NS.BufferAttribute
      hull.slice(0, 12).forEach((point, k) => {
        attribute.setXYZ(k, point[0], 0.003, point[1])
        supportPoints.push(point[0], point[1])
      })
      attribute.needsUpdate = true
      supportGeometry.setDrawRange(0, Math.min(hull.length, 12))
      supportLine.visible = hull.length >= 3
      supportMaterial.color.setHex(insideHull(hull, com[0]!, com[2]!) ? colors.inside : colors.limit)
    }
    if (flags.trails) {
      trailJoints.forEach((target, k) => {
        const i = ix(target.id)
        const source = target.at === 'end' ? posed.end : posed.position
        const trail = trails[k]!
        const attribute = trail.line.geometry.getAttribute('position') as THREE_NS.BufferAttribute
        const array = attribute.array as Float32Array
        if (trail.fresh) {
          for (let n = 0; n < trailLength; n++) array.set([source[i * 3]!, source[i * 3 + 1]!, source[i * 3 + 2]!], n * 3)
          trail.fresh = false
        } else {
          array.copyWithin(0, 3)
          array.set([source[i * 3]!, source[i * 3 + 1]!, source[i * 3 + 2]!], (trailLength - 1) * 3)
        }
        attribute.needsUpdate = true
        trail.line.visible = true
      })
    }
  }

  return {
    group,
    flags,
    centreOfMass: com,
    get support() {
      return supportPoints
    },
    set(next) {
      Object.assign(flags, next)
      axesGroup.visible = flags.axes
      comGroup.visible = flags.centreOfMass
      if (!flags.support) supportLine.visible = false
      if (!flags.trails) for (const trail of trails) { trail.line.visible = false; trail.fresh = true }
    },
    update,
  }
}
