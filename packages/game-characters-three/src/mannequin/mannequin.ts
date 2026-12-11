import type { skeleton as pure } from '@adatechnology/game-characters'
import { discardObject3D } from '@adatechnology/game-shapes-three'

import type { THREE_NS, Three } from '../three'
import { LAYER_COLORS, NO_LAYERS, createReadingLayers } from './layers'
import type { ReadingLayers, ReadingLayersHandle } from './layers'

export type HairStyle = 'none' | 'short' | 'medium' | 'long' | 'tied'
export const HAIR_STYLES: readonly HairStyle[] = ['none', 'short', 'medium', 'long', 'tied']

export type MannequinColors = {
  readonly body: number
  readonly joint: number
  readonly ribs: number
  readonly face: number
  readonly lid: number
  readonly hair: number
  readonly dark: number
  readonly eye: number
  readonly pupil: number
}
/** Neutral wood and grey, the joints in a contrasting tone. */
export const MANNEQUIN_COLORS: MannequinColors = { body: 0xb8afa2, joint: 0x2d6e8e, ribs: 0xd6cdbd, face: 0xb8afa2, lid: 0xa59c8f, hair: 0x5b4632, dark: 0x1c1c1c, eye: 0xf2f2f2, pupil: 0x101010 }

export type MannequinOptions = {
  /** The three.js namespace (the package never imports three itself). */
  readonly THREE: Three
  readonly colors?: Partial<MannequinColors>
  readonly hair?: HairStyle
  readonly layers?: Partial<ReadingLayers>
  /** Points kept by each hand and foot trail (default 90). */
  readonly trailLength?: number
}

/** Where a hair strand roots on the head, in the head joint's frame: the simulated chain of the hair comes later and hangs from these. */
export type HairAnchor = { readonly id: string; readonly position: readonly [number, number, number]; readonly normal: readonly [number, number, number] }

export type Mannequin = {
  readonly root: THREE_NS.Group
  /** One node per joint of the skeleton, by joint id: the node IS the joint (same name, same position). */
  readonly nodes: ReadonlyMap<string, THREE_NS.Object3D>
  readonly hairAnchors: readonly HairAnchor[]
  readonly layers: ReadingLayersHandle
  /** Copies the joint transforms of the posed skeleton into the nodes (the only thing that writes them) and refreshes the layers that are on. */
  apply(posed: pure.PosedSkeleton): void
  /** Eyelids, 0 open to 1 closed. */
  setEyelids(closed: number): void
  setHair(style: HairStyle): void
  setLayers(flags: Partial<ReadingLayers>): void
  /** The foot width the body was drawn with, metres (derived from the calf). */
  readonly footWidth: number
  dispose(): void
}

/**
 * Ratios of the drawing, not anatomy: how much a joint ball overhangs the piece that leaves it, how a limb tapers to its far end, how thick a hair strand is.
 * Everything else (lengths, widths, girths, positions, axes) comes from the skeleton and its measures.
 */
const BALL = 1.2
const TAPER = 0.75
const STRAND_OF_HEAD = 0.04
const STRANDS_RINGS = 3
const STRANDS_AROUND = 10
const PROUD = 0.002

type V3 = readonly [number, number, number]
const TAU = Math.PI * 2

/**
 * The anatomical mannequin (spec 027 T1.3b): an articulated artist's mannequin generated only from the pure skeleton and its measures. One rigid piece per segment, the
 * joints in view, a simple face and test hair. Each scene node is a joint of the skeleton; `apply(posed)` copies the joint transforms and nothing else writes them.
 */
export const createMannequin = (skeleton: pure.Skeleton, options: MannequinOptions): Mannequin => {
  const { THREE } = options
  const colors = { ...MANNEQUIN_COLORS, ...options.colors }
  const { defs, count, index, measures: m, reference, endOffset } = skeleton
  const root = new THREE.Group()
  root.name = 'mannequin'
  const materials = new Map<keyof MannequinColors, THREE_NS.MeshStandardMaterial>()
  const material = (key: keyof MannequinColors): THREE_NS.MeshStandardMaterial => {
    let found = materials.get(key)
    if (!found) {
      found = new THREE.MeshStandardMaterial({ color: colors[key], roughness: 0.7, metalness: 0 })
      materials.set(key, found)
    }
    return found
  }
  const nodes = new Map<string, THREE_NS.Object3D>()
  defs.forEach((def, i) => {
    const node = new THREE.Object3D()
    node.name = def.id
    node.position.set(reference[i * 3]!, reference[i * 3 + 1]!, reference[i * 3 + 2]!)
    root.add(node)
    nodes.set(def.id, node)
  })
  const at = (id: string): THREE_NS.Object3D => nodes.get(id)!
  const e = (i: number): V3 => [endOffset[i * 3]!, endOffset[i * 3 + 1]!, endOffset[i * 3 + 2]!]
  const len = (v: V3): number => Math.hypot(v[0], v[1], v[2])
  const Y = new THREE.Vector3(0, 1, 0)
  const Z = new THREE.Vector3(0, 0, 1)

  const mesh = (parent: THREE_NS.Object3D, geometry: THREE_NS.BufferGeometry, key: keyof MannequinColors, position: V3): THREE_NS.Mesh => {
    const made = new THREE.Mesh(geometry, material(key))
    made.position.set(...position)
    parent.add(made)
    return made
  }
  const ball = (parent: THREE_NS.Object3D, radius: number, key: keyof MannequinColors = 'joint', position: V3 = [0, 0, 0]): void => {
    mesh(parent, new THREE.SphereGeometry(radius, 16, 12), key, position)
  }
  const ellipsoid = (parent: THREE_NS.Object3D, center: V3, semi: V3, key: keyof MannequinColors): THREE_NS.Mesh => {
    const made = mesh(parent, new THREE.SphereGeometry(1, 20, 14), key, center)
    made.scale.set(...semi)
    return made
  }
  /** A tube from `a` to `b` (joint-local), the radius `ra` at `a` and `rb` at `b`, its z squeezed by `squash`. */
  const tube = (parent: THREE_NS.Object3D, a: V3, b: V3, ra: number, rb: number, key: keyof MannequinColors = 'body', squash = 1, caps: 'both' | 'a' | 'b' | 'none' = 'none'): void => {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    const length = d.length()
    if (length < 1e-6) return
    const geometry = new THREE.CylinderGeometry(rb, ra, length, 16, 1)
    // the end that sits inside a ball or a barrel has no cap: two caps of the same height facing the same way (both thighs) would z-fight with each other
    const keep = [0, ...(caps === 'both' || caps === 'b' ? [1] : []), ...(caps === 'both' || caps === 'a' ? [2] : [])]
    const index = geometry.getIndex()!
    const kept: number[] = []
    for (const group of geometry.groups) if (keep.includes(group.materialIndex ?? 0)) for (let n = group.start; n < group.start + group.count; n++) kept.push(index.getX(n))
    geometry.setIndex(kept)
    geometry.clearGroups()
    const made = mesh(parent, geometry, key, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2])
    made.quaternion.setFromUnitVectors(Y, d.normalize())
    made.scale.z = squash
  }
  const along = (a: V3, b: V3, from: number, to: number): [V3, V3] => {
    const l = len([b[0] - a[0], b[1] - a[1], b[2] - a[2]])
    const f = (t: number): V3 => [a[0] + ((b[0] - a[0]) * t) / l, a[1] + ((b[1] - a[1]) * t) / l, a[2] + ((b[2] - a[2]) * t) / l]
    return [f(from), f(to)]
  }
  /** A cylinder across the joint, along the hinge axis of the joint definition. */
  const barrel = (parent: THREE_NS.Object3D, i: number, radius: number, half: number): void => {
    const made = mesh(parent, new THREE.CylinderGeometry(radius, radius, half * 2, 16, 1), 'joint', [0, 0, 0])
    made.quaternion.setFromUnitVectors(Y, new THREE.Vector3(skeleton.axis[i * 9]!, skeleton.axis[i * 9 + 1]!, skeleton.axis[i * 9 + 2]!).normalize())
  }
  /** An elliptic depth for a width and a girth (perimeter of an ellipse ~ pi (a + b)). */
  const depthOf = (width: number, girth: number): number => Math.max(width * 0.5, (2 * girth) / Math.PI - width)

  const g = m.girths
  const radius = (girth: number): number => girth / TAU
  const rUpperArm = radius(g.upperArm)
  const rForearm = radius(g.forearm)
  const rThigh = radius(g.thigh)
  const rCalf = radius(g.calf)
  const rNeck = radius(g.neck)
  const chestW = m.biacromial
  const chestD = depthOf(chestW, g.chest)
  const waistW = (m.biacromial * g.waist) / g.chest
  const waistD = depthOf(waistW, g.waist)
  const hipW = m.bitrochanteric
  const hipD = depthOf(hipW, g.hip)
  const rWrist = rForearm * TAPER
  const rAnkle = rCalf * TAPER
  const spine = Math.min(waistW, waistD) * 0.25
  // fingers: radius from the closest two knuckles
  const mcpZ = (['index', 'middle', 'ring', 'little'] as const).map((f) => reference[index.get(`${f}MCPL`)! * 3 + 2]!).sort((a, b) => a - b)
  const gaps = mcpZ.slice(1).map((z, k) => z - mcpZ[k]!)
  const rFinger = (Math.min(...gaps) / 2) * 0.9
  // foot
  const toesI = index.get('toesL')!
  const ankleI = index.get('ankleL')!
  const ballH = reference[toesI * 3 + 1]!
  const ballZ = reference[toesI * 3 + 2]! - reference[ankleI * 3 + 2]!
  const toeLen = endOffset[toesI * 3 + 2]!
  const heelDist = Math.max(m.footLength - ballZ - toeLen, rAnkle)
  const footWidth = rCalf * 2 * 0.9

  const pieceOf = (i: number): void => {
    const def = defs[i]!
    const node = at(def.id)
    const end = e(i)
    const l = len(end)
    const zero: V3 = [0, 0, 0]
    switch (def.base) {
      case 'pelvis':
        tube(node, [0, -rThigh * 0.5, 0], [0, end[1] - spine, 0], hipW / 2, waistW / 2, 'body', hipD / hipW, 'both')
        break
      case 'lumbar':
        ball(node, spine)
        tube(node, [0, spine, 0], [0, l - spine, 0], waistW / 2, waistW / 2, 'body', waistD / waistW, 'both')
        break
      case 'thoracic':
        ball(node, spine)
        ellipsoid(node, [0, l / 2, 0], [chestW / 2, l / 2, chestD / 2], 'ribs')
        break
      case 'neck':
        ball(node, rNeck * BALL)
        tube(node, [0, -rNeck * 0.5, 0], [end[0], end[1] + rNeck * 0.5, end[2]], rNeck, rNeck, 'body')
        break
      case 'head': {
        const cy = m.headAboveJoint - m.headHeight / 2
        const semi: V3 = [m.headBreadth / 2, m.headHeight / 2, m.headDepth / 2]
        const eyeI = index.get('eyeL')!
        const eyeY = reference[eyeI * 3 + 1]! - reference[i * 3 + 1]!
        const eyeZ = reference[eyeI * 3 + 2]! - reference[i * 3 + 2]!
        const eyeR = endOffset[eyeI * 3 + 2]!
        const surface = (y: number): number => semi[2] * Math.sqrt(Math.max(0, 1 - ((y - cy) / semi[1]) ** 2))
        // the head sits so that its surface at eye height is half an eyeball behind the front of the eyeball: the eyes show
        const cz = eyeZ + eyeR * 0.5 - surface(eyeY)
        const front = (y: number): number => cz + surface(y)
        ellipsoid(node, [0, cy, cz], semi, 'face')
        const eyeBox = eyeR * 2
        // nose, mouth, brows, ears: in front of the surface by a visible amount, never on it
        const chinY = endOffset[index.get('jaw')! * 3 + 1]!
        const noseY = (eyeY + chinY) / 2
        const noseL = eyeBox * 1.2
        const nose = mesh(node, new THREE.ConeGeometry(eyeBox * 0.7, noseL, 4), 'face', [0, noseY, front(noseY) + noseL * 0.35 - PROUD])
        nose.rotation.x = Math.PI / 2
        const mouthY = chinY + (eyeY - chinY) * 0.28
        mesh(node, new THREE.BoxGeometry(eyeBox * 3, eyeBox * 0.5, PROUD * 2), 'dark', [0, mouthY, front(mouthY) + PROUD])
        mesh(node, new THREE.BoxGeometry(eyeBox * 3.2, eyeBox * 0.35, eyeBox * 0.35), 'lid', [0, mouthY + eyeBox * 0.45, front(mouthY + eyeBox * 0.45) + PROUD])
        for (const side of [1, -1]) {
          const eyeX = reference[eyeI * 3]! * side
          const browY = eyeY + eyeBox * 1.5
          mesh(node, new THREE.BoxGeometry(eyeBox * 2.2, eyeBox * 0.35, eyeBox * 0.4), 'hair', [eyeX, browY, front(browY) + PROUD * 2])
          ellipsoid(node, [semi[0] * side, cy, cz], [eyeBox * 0.3, eyeBox * 1.8, eyeBox * 1.2], 'face')
          // the eyelid: a front hemisphere over the eyeball, turned up and back when open (see setEyelids)
          const lid = new THREE.Group()
          lid.name = `lid${side > 0 ? 'L' : 'R'}`
          lid.position.set(eyeX, eyeY, eyeZ)
          const shell = new THREE.Mesh(new THREE.SphereGeometry(eyeR * 1.12, 14, 10, 0, TAU, 0, Math.PI / 2), material('lid'))
          shell.rotation.x = Math.PI / 2
          lid.add(shell)
          node.add(lid)
          lids.push(lid)
        }
        anchors.length = 0
        for (let ring = 0; ring < STRANDS_RINGS; ring++) {
          const theta = ((ring + 1) / (STRANDS_RINGS + 1)) * (Math.PI / 2)
          for (let k = 0; k < STRANDS_AROUND; k++) {
            const phi = (k / STRANDS_AROUND) * TAU
            const n: V3 = [Math.sin(theta) * Math.sin(phi) / semi[0], Math.cos(theta) / semi[1], Math.sin(theta) * Math.cos(phi) / semi[2]]
            const nl = len(n)
            anchors.push({ id: `hair${ring}-${k}`, position: [semi[0] * Math.sin(theta) * Math.sin(phi), cy + semi[1] * Math.cos(theta), cz + semi[2] * Math.sin(theta) * Math.cos(phi)], normal: [n[0] / nl, n[1] / nl, n[2] / nl] })
          }
        }
        head = { cy, cz, semi }
        break
      }
      case 'jaw': {
        const chin = end
        ellipsoid(node, [0, chin[1] * 0.75, chin[2] * 0.5], [m.headBreadth * 0.25, Math.abs(chin[1]) * 0.28, chin[2] * 0.5], 'face')
        const lipW = endOffset[index.get('eyeL')! * 3 + 2]! * 6
        mesh(node, new THREE.BoxGeometry(lipW, lipW * 0.12, lipW * 0.12), 'lid', [0, chin[1] * 0.55, chin[2] * 0.9])
        break
      }
      case 'eye': {
        const r = end[2]
        ball(node, r, 'eye')
        const pupil = mesh(node, new THREE.SphereGeometry(r * 0.45, 10, 8), 'pupil', [0, 0, r * 0.75])
        pupil.name = 'pupil'
        break
      }
      case 'clavicle':
        tube(node, zero, end, rUpperArm * 0.4, rUpperArm * 0.4, 'body', 1, 'a')
        break
      case 'shoulder': {
        ball(node, rUpperArm * BALL)
        const [a, b] = along(zero, end, rUpperArm * BALL * 0.5, l - rForearm * BALL * 0.8)
        tube(node, a, b, rUpperArm, rForearm)
        break
      }
      case 'elbow':
        barrel(node, i, rForearm * BALL, rForearm * 0.9)
        break
      case 'forearm': {
        const [a, b] = along(zero, end, rForearm * BALL * 0.8, l - rWrist * BALL * 0.5)
        tube(node, a, b, rForearm, rWrist)
        break
      }
      case 'wrist': {
        ball(node, rWrist * BALL)
        const zs = (['index', 'middle', 'ring', 'little'] as const).map((f) => reference[index.get(`${f}MCP${def.side}`)! * 3 + 2]! - reference[i * 3 + 2]!)
        const zMin = Math.min(...zs)
        const zMax = Math.max(...zs)
        const top = rWrist * BALL * 0.5
        const bottom = end[1] + rFinger
        mesh(node, new THREE.BoxGeometry(rFinger * 2.4, top - bottom, zMax - zMin + rFinger * 2), 'body', [0, (top + bottom) / 2, (zMin + zMax) / 2])
        break
      }
      case 'thumbCMC':
      case 'indexMCP':
      case 'middleMCP':
      case 'ringMCP':
      case 'littleMCP':
        ball(node, rFinger * 1.15)
        tube(node, zero, end, rFinger, rFinger)
        break
      case 'thumbMCP':
      case 'thumbIP':
      case 'indexPIP':
      case 'indexDIP':
      case 'middlePIP':
      case 'middleDIP':
      case 'ringPIP':
      case 'ringDIP':
      case 'littlePIP':
      case 'littleDIP':
        barrel(node, i, rFinger * 1.1, rFinger * 0.95)
        tube(node, zero, end, rFinger, rFinger * 0.9, 'body', 1, def.base.endsWith('DIP') || def.base === 'thumbIP' ? 'b' : 'none')
        break
      case 'hip': {
        ball(node, rThigh * BALL)
        const [a, b] = along(zero, end, rThigh * BALL * 0.5, l - rCalf * BALL * 0.8)
        tube(node, a, b, rThigh, rCalf * 1.1)
        break
      }
      case 'knee': {
        barrel(node, i, rCalf * BALL, rCalf * 1.1)
        const [a, b] = along(zero, end, rCalf * BALL * 0.8, l - rAnkle * BALL * 0.5)
        tube(node, a, b, rCalf, rAnkle)
        break
      }
      case 'ankle': {
        ball(node, rAnkle * BALL)
        const footH = ballH * 2
        const midLength = ballZ - rCalf * 0.4
        mesh(node, new THREE.BoxGeometry(footWidth, footH, midLength), 'body', [0, -m.ankleHeight + footH / 2, midLength / 2])
        ellipsoid(node, [0, -m.ankleHeight + ballH, -heelDist / 2], [footWidth / 2, ballH, heelDist / 2], 'body')
        break
      }
      case 'toes': {
        barrel(node, i, ballH * 0.5, footWidth / 2)
        const toe = mesh(node, new THREE.BoxGeometry(footWidth * 0.95, ballH * 0.9, l), 'body', [end[0] / 2, end[1] / 2, end[2] / 2])
        toe.quaternion.setFromUnitVectors(Z, new THREE.Vector3(...end).normalize())
        break
      }
      default:
        break
    }
  }

  const lids: THREE_NS.Group[] = []
  const anchors: HairAnchor[] = []
  let head = { cy: 0, cz: 0, semi: [0, 0, 0] as V3 }
  // the head first: it fills `anchors`, `lids` and `headSemi` that the rest read
  for (let i = 0; i < count; i++) pieceOf(i)

  // ---- hair: rigid strands from the anchors (the simulated chain comes later, from the same anchors)
  const hairGroup = new THREE.Group()
  hairGroup.name = 'hair'
  at('head').add(hairGroup)
  const setHair = (next: HairStyle): void => {
    for (const child of [...hairGroup.children]) {
      hairGroup.remove(child)
      discardObject3D(child, { keep: root })
    }
    if (next === 'none') return
    const strand = m.headHeight * STRAND_OF_HEAD
    const hangs = { short: 0.12, medium: 0.6, long: 1.6, tied: 0.9 }[next] * m.headHeight
    const hairMaterial = material('hair')
    let strands = 0
    const add = (from: V3, to: V3, r: number): void => {
      const d = new THREE.Vector3(to[0] - from[0], to[1] - from[1], to[2] - from[2])
      const made = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 6, 1), hairMaterial)
      made.position.set((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2)
      made.quaternion.setFromUnitVectors(Y, d.normalize())
      // each strand rolled by its own angle: strands that share a plane never share a facet
      made.rotateY(0.61 * (strands += 1))
      hairGroup.add(made)
    }
    const knot: V3 = [0, head.cy, head.cz - head.semi[2] - strand]
    for (const anchor of anchors) {
      const p = anchor.position
      const n = anchor.normal
      const root0: V3 = [p[0] + n[0] * strand * 0.5, p[1] + n[1] * strand * 0.5, p[2] + n[2] * strand * 0.5]
      if (next === 'tied') add(root0, [root0[0] + (knot[0] - root0[0]) * 0.8, root0[1] + (knot[1] - root0[1]) * 0.8, root0[2] + (knot[2] - root0[2]) * 0.8], strand * 0.5)
      else if (next === 'short') add(root0, [p[0] + n[0] * hangs, p[1] + n[1] * hangs, p[2] + n[2] * hangs], strand * 0.5)
      else {
        const outer: V3 = [p[0] + n[0] * strand * 2, p[1] + n[1] * strand * 2, p[2] + n[2] * strand * 2]
        add(root0, outer, strand * 0.5)
        add(outer, [outer[0], outer[1] - hangs, outer[2]], strand * 0.5)
      }
    }
    if (next === 'tied') add(knot, [knot[0], knot[1] - hangs, knot[2] - strand], strand * 1.5)
  }
  setHair(options.hair ?? 'none')

  // ---- layers
  const layers = createReadingLayers(THREE, skeleton, footWidth, LAYER_COLORS, options.trailLength)
  root.add(layers.group)
  layers.set({ ...NO_LAYERS, ...options.layers })

  const setEyelids = (closed: number): void => {
    const c = Math.min(1, Math.max(0, closed))
    for (const lid of lids) lid.rotation.x = -Math.PI * (1 - c)
  }
  setEyelids(0)

  return {
    root,
    nodes,
    layers,
    footWidth,
    get hairAnchors() {
      return anchors
    },
    apply(posed) {
      for (let i = 0; i < count; i++) {
        const node = nodes.get(defs[i]!.id)!
        node.position.set(posed.position[i * 3]!, posed.position[i * 3 + 1]!, posed.position[i * 3 + 2]!)
        node.quaternion.set(posed.orientation[i * 4]!, posed.orientation[i * 4 + 1]!, posed.orientation[i * 4 + 2]!, posed.orientation[i * 4 + 3]!)
      }
      layers.update(posed)
    },
    setEyelids,
    setHair,
    setLayers: (flags) => layers.set(flags),
    dispose() {
      root.parent?.remove(root)
      discardObject3D(root)
      materials.clear()
    },
  }
}
