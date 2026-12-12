import { skeleton as pure } from '@adatechnology/game-characters'
import { discardObject3D } from '@adatechnology/game-shapes-three'

import type { THREE_NS, Three } from '../three'
import { createFace } from './head'
import type { HairAnchor } from './head'
import { MANNEQUIN_COLORS, createKit } from './kit'
import type { MannequinColors, V3 } from './kit'
import { LAYER_COLORS, NO_LAYERS, createReadingLayers } from './layers'
import type { ReadingLayers, ReadingLayersHandle } from './layers'
import { monotone, samplesBetween, smooth } from './loft'
import type { Ring } from './loft'
import { pelvisRings } from './pelvis'

export { MANNEQUIN_COLORS }
export type { HairAnchor, MannequinColors }

export type HairStyle = 'none' | 'short' | 'medium' | 'long' | 'tied'
export const HAIR_STYLES: readonly HairStyle[] = ['none', 'short', 'medium', 'long', 'tied']

export type MannequinOptions = {
  /** The three.js namespace (the package never imports three itself). */
  readonly THREE: Three
  readonly colors?: Partial<MannequinColors>
  readonly hair?: HairStyle
  readonly layers?: Partial<ReadingLayers>
  /** Points kept by each hand and foot trail (default 90). */
  readonly trailLength?: number
}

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
  /** The foot breadth the body was drawn with, metres (the foot measure). */
  readonly footWidth: number
  dispose(): void
}

/**
 * Ratios of the drawing, not anatomy: how far a joint ball stands off the piece that leaves it (as a fraction of its radius), how big the core of a spine joint is and how
 * wide the gap that lets it bend, how thick a hair strand is, how finger and toe widths share the hand and the foot. Everything else (lengths, widths, sections, positions,
 * axes) comes from the skeleton and its measures.
 */
const GAP = 0.5
const SPINE_GAP = 0.02
const SPINE_CORE_OVERLAP = 3
const STRAND_OF_HEAD = 0.04
const FINGER_OF_BREADTH = 0.95
const THUMB_OF_BREADTH = 0.96
/** How far below the hip joints the pelvis reaches (the gluteal fold and the crotch), a share of the thigh length: the measures have no crotch height. */
const GLUTE_FOLD_OF_THIGH = 0.3
const TOE_BREADTHS = [0.3, 0.2, 0.17, 0.15, 0.13] as const
const TOE_LENGTHS = [1, 0.93, 0.86, 0.78, 0.68] as const
const SUB = 3
const PELVIS_SEGMENTS = 48
/** The thigh's dome around the hip joint: two rings, each this share of the way back from the thigh's first ring to the joint. */
const DOME_STEP = 0.33
/**
 * The nape: the back of the neck leaves the cervical line at C7 and sweeps back to the skull's own back (this share inside it), taken at this share of the head's height below the head
 * joint (the occiput's lower round, where the skull's back is already out), reached this share of the head's height below the head joint.
 */
const NAPE_INSIDE_SKULL = 0.97
const NAPE_AT = 0.22
const NAPE_ENDS = 0.17
/** The trapezius: three rings above the neck base, rising this share of the neck's length to a section this share of the neck's. */
const TRAPEZIUS_STEPS = 3
const TRAPEZIUS_OF_NECK = 0.5
const TRAPEZIUS_INSIDE = 0.92
/** The trunk's front stays this far behind the neck's front above the sternal notch, so the neck is the surface a viewer from the front meets. */
const NECK_FRONT_CLEARANCE = 0.0005
const { extentsOf } = pure

type Station = { readonly d: number; readonly breadth: number; readonly depth: number; readonly shape: number; readonly id: string }

/**
 * The anatomical mannequin (spec 027 T1.3b): an articulated artist's mannequin generated only from the pure skeleton and its measures. The skin is lofted through the body's
 * cross-sections (`measures.sections`), one rigid piece per segment with the joints in view in the gaps between them (sized by `sections.joints`, never wider than the limb
 * section beside them), a face with a jaw that hinges and test hair. Each scene node is a joint of the skeleton; `apply(posed)` copies the joint transforms and nothing
 * else writes them.
 */
export const createMannequin = (skeleton: pure.Skeleton, options: MannequinOptions): Mannequin => {
  const { THREE } = options
  const colors = { ...MANNEQUIN_COLORS, ...options.colors }
  const { defs, count, index, measures: m, reference, endOffset, axis } = skeleton
  const S = m.sections
  const kit = createKit(THREE, colors)
  const root = new THREE.Group()
  root.name = 'mannequin'
  const nodes = new Map<string, THREE_NS.Object3D>()
  defs.forEach((def, i) => {
    const node = new THREE.Object3D()
    node.name = def.id
    node.position.set(reference[i * 3]!, reference[i * 3 + 1]!, reference[i * 3 + 2]!)
    root.add(node)
    nodes.set(def.id, node)
  })
  const at = (id: string): THREE_NS.Object3D => nodes.get(id)!
  const end = (i: number): V3 => [endOffset[i * 3]!, endOffset[i * 3 + 1]!, endOffset[i * 3 + 2]!]
  const hinge = (i: number): V3 => [axis[i * 9]!, axis[i * 9 + 1]!, axis[i * 9 + 2]!]
  const smallest = (...sections: readonly { readonly breadth: number; readonly depth: number }[]): number => Math.min(...sections.flatMap((s) => [s.breadth, s.depth]))
  /** A joint ball or barrel never wider than the limb section beside it. */
  const sized = (joint: pure.JointSizeId, ...limbs: readonly { readonly breadth: number; readonly depth: number }[]): number => Math.min(S.joints[joint], smallest(...limbs))
  const gapOf = (diameter: number): number => GAP * (diameter / 2)

  /**
   * A limb: rings through its stations (joint to joint, hanging along the joint's end offset: the ring centres lean with it, so an arm at rest abduction ends on its elbow), from
   * `fromGap` to `length - toGap`. Each section is read in the part's own frame (`extentsOf`): x across the body, z front-back. With `calf` the front of the limb stays a straight
   * line from the first to the last station and the swelling in between goes behind it (a shank: the calf is behind the shin).
   */
  const limb = (node: THREE_NS.Object3D, i: number, part: pure.SectionPart, sections: Readonly<Record<pure.LimbStationId, pure.LimbSection>>, name: string, length: number, fromGap: number, toGap: number, calf = false, dome = false): void => {
    const lean = -end(i)[0] / end(i)[1]
    const stations: Station[] = (['proximal', 'mid', 'distal'] as const).map((id) => ({ d: sections[id].at * length, breadth: sections[id].breadth, depth: sections[id].depth, shape: sections[id].shape, id: `${name}.${id}` }))
    const from = Math.min(fromGap, stations[0]!.d * 0.9)
    const to = length - Math.min(toGap, (length - stations[2]!.d) * 0.9)
    const ds = stations.map((s) => s.d)
    const extents = stations.map((s) => extentsOf(part, s))
    const fx = monotone(ds, extents.map((e) => e.x))
    const fz = monotone(ds, extents.map((e) => e.z))
    const fs = monotone(ds, stations.map((st) => st.shape))
    const frontAt = (d: number): number => {
      const [a, , b] = extents
      const t = Math.min(1, Math.max(0, (d - ds[0]!) / (ds[2]! - ds[0]!)))
      return (a!.z + (b!.z - a!.z) * t) / 2
    }
    const rings: Ring[] = samplesBetween(from, to, ds, SUB).map((d) => ({ y: -d, breadth: fx(d), depth: fz(d), shape: fs(d), cx: lean * d, cz: calf ? frontAt(d) - fz(d) / 2 : 0, station: stations.find((s) => Math.abs(s.d - d) < 1e-9)?.id }))
    // a thigh starts as a dome around the hip joint, inside the pelvis: there is no flat top for the hips to leave showing
    if (dome) {
      for (const share of [DOME_STEP, 2 * DOME_STEP]) {
        const d = from * (1 - share)
        const round = Math.sqrt(1 - share * share)
        rings.unshift({ y: -d, breadth: fx(from) * round, depth: fz(from) * round, shape: fs(from), cx: lean * d, cz: 0 })
      }
    }
    kit.skin(node, rings, 'body', { name: `skin:${name}` })
  }

  // ---- torso: one loft through the levels, cut into the pieces the spine joints need
  const levels = Object.entries(S.torso)
    .map(([id, level]) => ({ id: `torso.${id}`, ...level }))
    .sort((a, b) => a.height - b.height)
  const torsoBreadth = monotone(levels.map((l) => l.height), levels.map((l) => l.breadth))
  const torsoDepth = monotone(levels.map((l) => l.height), levels.map((l) => l.depth))
  const torsoShape = monotone(levels.map((l) => l.height), levels.map((l) => l.shape))
  const spineGap = SPINE_GAP * S.torso.waist.depth
  /**
   * Where the surface of the trunk is in front of and behind the spine line (z = 0, the spine joints): each level has a depth in front (`front`: chest, bust, belly) and a depth
   * behind (`back`: shoulder blades, the lumbar curve going in, the buttocks going out), so the ring's centre is half their difference and the back is no straight line from the
   * scapula to the thigh. The extent of every ring is still its section's depth.
   */
  const trunkCentre = monotone(levels.map((l) => l.height), levels.map((l) => (l.front - l.back) / 2))
  /**
   * The neck base is inclined: C7 behind (`neckBase.height`), the sternal notch in front (`neckBase.frontHeight`). The neck piece goes down to the notch with its front edge on the
   * trunk's front surface there, leaning back to its own axis at C7; above the notch the trunk's front never passes the neck's front, so the neck is what the front shows.
   */
  const neckDrop = S.torso.neckBase.height - S.torso.neckBase.frontHeight!
  const notchFront = trunkCentre(S.torso.neckBase.frontHeight!) + torsoDepth(S.torso.neckBase.frontHeight!) / 2
  const neckLowCentre = notchFront - S.neck.depth / 2
  /** The z of the neck's centre at global height `h` (0 from C7 up, leaning back down to the notch). */
  const neckCentre = (h: number): number => (h >= S.torso.neckBase.height ? 0 : (neckLowCentre * (S.torso.neckBase.height - h)) / neckDrop)
  /** The rings of a torso piece from global height `lo` to `hi` (node-local y), every level in between a ring. */
  const torsoRings = (base: number, lo: number, hi: number): Ring[] => {
    const inside = levels.filter((l) => l.height > lo + 1e-9 && l.height < hi - 1e-9)
    const notch = S.torso.neckBase.frontHeight!
    const marks = [...inside.map((l) => l.height), ...(notch > lo + 1e-9 && notch < hi - 1e-9 ? [notch] : [])].sort((a, b) => a - b)
    return samplesBetween(lo, hi, marks, 2).map((h) => {
      // above the notch the front of the trunk stays behind the neck's front (the ring keeps its depth and moves back): the inclined neck base
      const over = h > notch - 1e-9 ? Math.max(0, trunkCentre(h) + torsoDepth(h) / 2 - (neckCentre(h) + S.neck.depth / 2) + NECK_FRONT_CLEARANCE) : 0
      return {
        y: h - base,
        breadth: torsoBreadth(h),
        depth: torsoDepth(h),
        shape: torsoShape(h),
        cz: trunkCentre(h) - over,
        station: levels.find((l) => Math.abs(l.height - h) < 1e-9)?.id,
      }
    })
  }
  const ballOf = (id: string, diameter: number): void => {
    kit.ball(at(id), diameter, `joint:${id}`)
  }
  /** The core of a spine joint: a dark disc 4% inside the trunk's own section (and never wider than the waist's) at the joint's height (breadth, depth, shape and centre), tall enough to sit well inside both pieces, so a bend shows a seam and never a hole, and no part of it reaches the skin. */
  const spineDisc = (node: THREE_NS.Object3D, id: string, base: number): void => {
    // the trunk's centre moves from one ring to the next (the spine line is not at the middle of the section): the disc gives up that much depth so the two rings together stay inside the waist's depth
    const drift = Math.abs(trunkCentre(base + spineGap * SPINE_CORE_OVERLAP) - trunkCentre(base - spineGap * SPINE_CORE_OVERLAP))
    const ring = (y: number): Ring => ({ y, breadth: Math.min(torsoBreadth(base + y) * 0.96, S.torso.waist.breadth * 0.97), depth: Math.min(torsoDepth(base + y) * 0.96, S.torso.waist.depth * 0.97) - drift, shape: torsoShape(base + y), cz: trunkCentre(base + y) })
    kit.skin(node, [ring(-spineGap * SPINE_CORE_OVERLAP), ring(spineGap * SPINE_CORE_OVERLAP)], 'dark', { name: `joint:${id}` })
  }

  // ---- the piece of each joint
  const eyeI = index.get('eyeL')!
  const headI = index.get('head')!
  const face = createFace({
    measures: m,
    eye: { x: reference[eyeI * 3]!, y: reference[eyeI * 3 + 1]! - reference[headI * 3 + 1]!, z: reference[eyeI * 3 + 2]! - reference[headI * 3 + 2]!, radius: endOffset[eyeI * 3 + 2]! },
    chin: end(index.get('jaw')!),
  })
  const lids: THREE_NS.Group[] = []
  const anchors: HairAnchor[] = face.hairAnchors

  // fingers: the finger breadth of the measures (the thumb its own), the palm centred on the four finger roots
  const knuckleZ = (['index', 'middle', 'ring', 'little'] as const).map((f) => reference[index.get(`${f}MCPL`)! * 3 + 2]! - reference[index.get('wristL')! * 3 + 2]!)
  const palmCentre = (Math.min(...knuckleZ) + Math.max(...knuckleZ)) / 2
  const finger = FINGER_OF_BREADTH * S.hand.fingerBreadth
  const thumbWidth = THUMB_OF_BREADTH * S.hand.thumbBreadth
  const knuckle = S.joints.knuckle
  // foot
  const toesI = index.get('toesL')!
  const ankleI = index.get('ankleL')!
  const ballH = reference[toesI * 3 + 1]!
  const ballZ = reference[toesI * 3 + 2]! - reference[ankleI * 3 + 2]!
  const toeLength = endOffset[toesI * 3 + 2]!
  const heelZ = ballZ + toeLength - S.foot.length
  const toeBarrel = 0.9 * 2 * ballH
  const toeGap = gapOf(toeBarrel)
  const footWidth = S.foot.breadth

  /** A piece lying along the local z (a foot, a toe): the loft is made along y and turned, so a ring of `z`, breadth, `height` centred `centre` above the node's y=0. */
  const zRing = (z: number, breadth: number, height: number, centre: number, cx = 0, station?: string): Ring => ({ y: z, breadth, depth: height, cx, cz: -centre, station })

  const pieceOf = (i: number): void => {
    const def = defs[i]!
    const node = at(def.id)
    const to = end(i)
    const l = Math.hypot(...to)
    const side = def.side === 'R' ? -1 : 1
    const finger3 = /^(thumb|index|middle|ring|little)(CMC|MCP|PIP|DIP|IP)$/.exec(def.base)
    if (finger3) {
      const width = finger3[1] === 'thumb' ? thumbWidth : finger
      const diameter = finger3[1] === 'thumb' ? width : Math.min(S.joints.knuckle, 1.15 * width)
      const isBall = finger3[2] === 'CMC' || (finger3[2] === 'MCP' && finger3[1] !== 'thumb')
      if (isBall) kit.ball(node, diameter, `joint:${def.id}`)
      else kit.barrel(node, hinge(i), diameter, 0.98 * width, `joint:${def.id}`)
      const tip = finger3[2] === 'DIP' || finger3[2] === 'IP'
      const g = gapOf(diameter)
      const lean = -to[0] / to[1]
      const round = (d: number, scale: number): Ring => ({ y: -d, breadth: width * scale, depth: width * scale, cx: lean * d })
      const rings: Ring[] = [round(g, 1), round(g + (l - g) * 0.5, 0.94), round(tip ? l - 0.3 * width : l - g, 0.86)]
      if (tip) rings.push(round(l, 0.55))
      kit.skin(node, rings, 'body', { name: `skin:${def.id}` })
      return
    }
    switch (def.base) {
      case 'pelvis': {
        // the pelvis: one lofted piece from the gluteal fold and the crotch up to the lumbosacral joint (pelvis.ts), the thighs growing out of it
        const base = node.position.y
        const hipI = index.get('hipL')!
        const lean = -end(hipI)[0] / end(hipI)[1]
        const thighDs = (['proximal', 'mid', 'distal'] as const).map((id) => S.thigh[id].at * m.thigh)
        const thighX = monotone(thighDs, (['proximal', 'mid', 'distal'] as const).map((id) => extentsOf('thigh', S.thigh[id]).x))
        const thighZ = monotone(thighDs, (['proximal', 'mid', 'distal'] as const).map((id) => extentsOf('thigh', S.thigh[id]).z))
        const rings = pelvisRings({
          top: to[1] - spineGap / 2,
          trunkAt: (up) => ({ breadth: torsoBreadth(base + up), front: trunkCentre(base + up) + torsoDepth(base + up) / 2, back: torsoDepth(base + up) / 2 - trunkCentre(base + up), shape: torsoShape(base + up) }),
          fold: GLUTE_FOLD_OF_THIGH * m.thigh,
          thighStart: Math.min(gapOf(sized('hip', S.thigh.proximal)), thighDs[0]! * 0.9),
          thighAt: (down) => ({ cx: reference[hipI * 3]! + lean * down, rx: thighX(down) / 2, rz: thighZ(down) / 2 }),
          segments: PELVIS_SEGMENTS,
        })
        kit.skin(node, rings, 'body', { end: 'dark', name: 'skin:pelvis', segments: PELVIS_SEGMENTS })
        break
      }
      case 'lumbar': {
        const base = node.position.y
        spineDisc(node, def.id, base)
        kit.skin(node, torsoRings(base, base + spineGap / 2, base + to[1] - spineGap / 2), 'body', { start: 'dark', end: 'dark', name: 'skin:lumbar' })
        break
      }
      case 'thoracic': {
        const base = node.position.y
        spineDisc(node, def.id, base)
        // above the neck base the trapezius slopes up into the neck: three more rings from the trunk's top section to a little inside the neck's, so the trunk has no flat top beside it
        const rings = torsoRings(base, base + spineGap / 2, base + to[1])
        const last = rings[rings.length - 1]!
        for (let k = 1; k <= TRAPEZIUS_STEPS; k++) {
          const u = k / TRAPEZIUS_STEPS
          const w = smooth(u)
          const lerp = (a: number, b: number): number => a + (b - a) * w
          const up = TRAPEZIUS_OF_NECK * to[1] * u
          rings.push({ y: last.y + up, breadth: lerp(last.breadth, TRAPEZIUS_INSIDE * S.neck.breadth), depth: lerp(last.depth, TRAPEZIUS_INSIDE * S.neck.depth), shape: lerp(last.shape ?? 2, S.neck.shape), cz: lerp(last.cz ?? 0, neckCentre(m.cervicaleHeight + up)) })
        }
        kit.skin(node, rings, 'ribs', { start: 'dark', name: 'skin:thoracic' })
        break
      }
      case 'neck': {
        // the neck piece: the whole way from the neck-base joint to the skull-base joint, its top inside the head; the joint ball is hidden in it, never wider than the section.
        // The neck base is inclined (C7 behind, the sternal notch in front, `frontHeight`): the piece goes down to the notch, its front edge on the trunk's front surface there and leaning back to the neck's own axis at C7.
        // Above C7 the back of the neck is the nape: it leaves the cervical line and sweeps back to the skull's own surface at the head joint (the curve of the neck into the occiput), the front stays the neck's
        const top = to[1]
        const nape = (y: number): number => {
          const skull = Math.max(S.neck.back, -face.back(Math.max(y - top, -NAPE_AT * m.headHeight)) * NAPE_INSIDE_SKULL)
          return (skull - S.neck.back) * smooth(y / (top - NAPE_ENDS * m.headHeight))
        }
        const ring = (y: number, station?: string): Ring => ({ y, breadth: S.neck.breadth, depth: S.neck.depth + nape(y), shape: S.neck.shape, cz: neckCentre(m.cervicaleHeight + y) - nape(y) / 2, station })
        ballOf(def.id, 0.6 * smallest(S.neck))
        const ys = [-neckDrop, -neckDrop / 2, 0, ...[0.15, 0.3, 0.45, 0.6, 0.75, 0.88, 1].map((f) => f * top)]
        kit.skin(node, ys.map((y) => ring(y, y === 0 ? 'neck' : undefined)), 'body', { start: false, name: 'skin:neck' })
        break
      }
      case 'head':
        lids.push(...face.drawHead(THREE, kit, node, [{ x: reference[eyeI * 3]!, name: 'L' }, { x: -reference[eyeI * 3]!, name: 'R' }]))
        break
      case 'jaw':
        face.drawJaw(THREE, kit, node)
        break
      case 'eye': {
        const r = to[2]
        kit.ball(node, r * 2, `eyeball:${def.id}`).material = kit.material('eye')
        kit.ellipsoid(node, [0, 0, r * 0.75], [r * 0.45, r * 0.45, r * 0.45], 'pupil', 'pupil')
        break
      }
      case 'shoulder': {
        const diameter = sized('shoulder', S.upperArm.proximal)
        ballOf(def.id, diameter)
        limb(node, i, 'upperArm', S.upperArm, 'upperArm', m.upperArm, gapOf(diameter), gapOf(sized('elbow', S.upperArm.distal, S.forearm.proximal)))
        break
      }
      case 'elbow': {
        const diameter = sized('elbow', S.upperArm.distal, S.forearm.proximal)
        kit.barrel(node, hinge(i), diameter, 0.92 * Math.min(S.upperArm.distal.breadth, S.forearm.proximal.breadth), `joint:${def.id}`)
        break
      }
      case 'forearm':
        limb(node, i, 'forearm', S.forearm, 'forearm', m.forearm, gapOf(sized('elbow', S.upperArm.distal, S.forearm.proximal)), gapOf(sized('wrist', S.forearm.distal)))
        break
      case 'wrist': {
        const diameter = sized('wrist', S.forearm.distal)
        ballOf(def.id, diameter)
        const g = gapOf(diameter)
        const gKnuckle = gapOf(knuckle)
        const h = S.hand
        // the palm: the hand's breadth runs front-back in the reference pose (extentsOf), its thickness across; centred on the finger roots, leaning with the hand
        const lean = -to[0] / to[1]
        const palm = (d: number, breadth: number, thickness: number, centre: number, station?: string): Ring => {
          const e = extentsOf('hand', { breadth, depth: thickness })
          return { y: -d, breadth: e.x, depth: e.z, cx: lean * d, cz: centre, station }
        }
        // the palm ends at the surface of the finger-root ball, not before it: a finger bent at its root swings its first ring through the space in front of the ball
        const dEnd = l - 2 * gKnuckle
        kit.skin(node, [palm(g, h.breadth * 0.75, h.thickness * 1.1, 0), palm(g + (dEnd - g) * 0.5, h.breadth * 0.92, h.thickness, palmCentre * 0.5), palm(dEnd, h.breadth, h.thickness, palmCentre, 'hand')], 'body', { name: 'skin:palm' })
        break
      }
      case 'hip': {
        const diameter = sized('hip', S.thigh.proximal)
        ballOf(def.id, diameter)
        limb(node, i, 'thigh', S.thigh, 'thigh', m.thigh, gapOf(diameter), gapOf(sized('knee', S.thigh.distal, S.shank.proximal)), false, true)
        break
      }
      case 'knee': {
        const diameter = sized('knee', S.thigh.distal, S.shank.proximal)
        kit.barrel(node, hinge(i), diameter, 0.92 * Math.min(S.thigh.distal.breadth, S.shank.proximal.breadth), `joint:${def.id}`)
        limb(node, i, 'shank', S.shank, 'shank', m.shank, gapOf(diameter), gapOf(sized('ankle', S.shank.distal)), true)
        break
      }
      case 'ankle': {
        const diameter = sized('ankle', S.shank.distal)
        ballOf(def.id, diameter)
        const f = S.foot
        const floor = -m.ankleHeight
        const zEnd = ballZ - toeGap
        const instepZ = heelZ + 0.42 * f.length
        const zs = [heelZ, heelZ + 0.06 * f.length, instepZ, zEnd]
        const heightAt = monotone(zs, [0.6 * f.heelHeight, f.heelHeight, f.instepHeight, 2 * ballH])
        const breadthAt = monotone(zs, [0.5 * f.breadth, 0.62 * f.breadth, 0.8 * f.breadth, f.breadth])
        const rings = samplesBetween(heelZ, zEnd, [zs[1]!, instepZ, 0], 3).map((z) => zRing(z, breadthAt(z), heightAt(z), floor + heightAt(z) / 2, 0, z === zEnd ? 'foot' : undefined))
        const made = kit.skin(node, rings, 'body', { name: 'skin:foot' })
        made.rotation.x = Math.PI / 2
        break
      }
      case 'toes': {
        kit.barrel(node, hinge(i), toeBarrel, 0.9 * footWidth, `joint:${def.id}`)
        const top = 2 * ballH * 0.95
        let cum = 0
        TOE_BREADTHS.forEach((share, k) => {
          const width = share * footWidth
          const x = -side * (footWidth / 2 - cum - width / 2)
          cum += width
          const length = toeLength * TOE_LENGTHS[k]!
          const heightAt = (z: number): number => top * (1 - 0.35 * ((z - toeGap) / (length - toeGap)))
          const zs = [toeGap, toeGap + (length - toeGap) * 0.5, length - 0.25 * width, length]
          const rings = zs.map((z, n) => {
            const shrink = n === 3 ? 0.5 : n === 2 ? 0.88 : 1
            const h = heightAt(z) * shrink
            return zRing(z, width * 0.92 * shrink, h, -ballH + h / 2, x, k === 0 && n === 3 ? 'toe' : undefined)
          })
          kit.skin(node, rings, 'body', { name: `skin:toe${k}` }).rotation.x = Math.PI / 2
        })
        break
      }
      default:
        break
    }
  }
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
    const hairMaterial = kit.material('hair')
    const Y = new THREE.Vector3(0, 1, 0)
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
    const knot: V3 = [0, face.cy, face.cz - face.semi[2] - strand]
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
      kit.materials.clear()
    },
  }
}
