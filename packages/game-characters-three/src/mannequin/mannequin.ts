import { skeleton as pure } from '@adatechnology/game-characters'
import { discardObject3D } from '@adatechnology/game-shapes-three'

import type { THREE_NS, Three } from '../three'
import { chestZone, quarterOutline, shapeChest } from './chest'
import { createFace } from './head'
import type { HairAnchor } from './head'
import { MANNEQUIN_COLORS, createKit } from './kit'
import type { MannequinColors, V3 } from './kit'
import { LAYER_COLORS, NO_LAYERS, createReadingLayers } from './layers'
import type { ReadingLayers, ReadingLayersHandle } from './layers'
import { RING_SEGMENTS, monotone, naturalSpline, samplesBetween, smooth } from './loft'
import type { Ring } from './loft'
import { lowerTrunk } from './pelvis'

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
const TOE_BREADTHS = [0.3, 0.2, 0.17, 0.15, 0.13] as const
const TOE_LENGTHS = [1, 0.93, 0.86, 0.78, 0.68] as const
const SUB = 3
/**
 * The fold of the lower trunk's skinning (see skinLower): the margin of the rigid sector beyond the crotch ring and the width of the sectors either side of it, radians (the
 * compressed one widens with the swing so it keeps at least `FOLD_KEEP` of its angle), and how far the compressed wedge is pushed out from the axis per share of angle lost.
 */
const RIGID_MARGIN = 0.05
const FOLD_SECTOR = 1.8
const FOLD_KEEP = 0.2
const FOLD_BULGE = 0.2
/** Vertices around a thigh ring of the lower trunk (whose trunk rings have one and a half times as many). */
const THIGH_SEGMENTS = 48
/**
 * The inner thighs meet at the midplane and never cross it: after the skinning a thigh vertex is held at least this far on its own side (pelvis frame), so the two thighs touch and
 * press together there in a stride and never pass through each other.
 */
const THIGH_CONTACT = 0.0001
/** The lumbar joint takes the skin over the lumbosacral joint across this many spine gaps either side of it (the waist bends with the lumbar spine, smoothly). */
const LUMBAR_BLEND_GAPS = 3
/** Between the lumbosacral joint and the top of the lower trunk's piece, where (a share of the way up) the hip's fold has died out and the skin is the lumbar joint's alone. */
const FOLD_RELEASE_FROM = 0.3
/**
 * The nape: the back of the neck leaves the cervical line at C7 and sweeps back to the skull's own back (this share inside it), taken at this share of the head's height below the head
 * joint (the occiput's lower round, where the skull's back is already out), reached this share of the head's height below the head joint. The share inside the skull is
 * a millimetre's worth, so the neck's back meets the skull's lower round almost on it (3 % inside, the back contour turned a corner of 48 to 50 degrees there on the thinnest and
 * fullest men).
 */
const NAPE_INSIDE_SKULL = 0.99
const NAPE_AT = 0.22
const NAPE_ENDS = 0.17
/** The trapezius: three rings above the neck base, rising this share of the neck's length to a section this share of the neck's. */
const TRAPEZIUS_STEPS = 3
const TRAPEZIUS_OF_NECK = 0.5
const TRAPEZIUS_INSIDE = 0.92
/**
 * The trunk's front stays this far behind the neck's front above the sternal notch, so the neck is the surface a viewer from the front meets: the 2 mm of CLAUDE.md §13 (at half a
 * millimetre the depth buffer could not tell them apart from a few metres and the front of the neck showed a jagged pale strip down to the notch).
 */
const NECK_FRONT_CLEARANCE = 0.002
/** A measured torso level keeps its section's depth (the section guard holds it to half a millimetre) and moving it back further turns the nape past its limit, so its front stays
 * only this far behind the neck's front: the throat strip still shows there. */
const STATION_FRONT_CLEARANCE = 0.0005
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
   * line from the first to the last station and the swelling in between goes behind it (a shank: the calf is behind the shin). A section's `medial` moves its centre towards the
   * midline. With `junction` the limb starts at its first station (a thigh's rings from the crotch down, for the lower trunk).
   */
  const limbRings = (i: number, part: pure.SectionPart, sections: Readonly<Record<pure.LimbStationId, pure.LimbSection>>, name: string, length: number, fromGap: number, toGap: number, calf = false, junction = false): Ring[] => {
    const lean = -end(i)[0] / end(i)[1]
    const toMidline = -Math.sign(reference[i * 3]!)
    const stations: Station[] = (['proximal', 'mid', 'distal'] as const).map((id) => ({ d: sections[id].at * length, breadth: sections[id].breadth, depth: sections[id].depth, shape: sections[id].shape, id: `${name}.${id}` }))
    const from = junction ? stations[0]!.d : Math.min(fromGap, stations[0]!.d * 0.9)
    const to = length - Math.min(toGap, (length - stations[2]!.d) * 0.9)
    const ds = stations.map((s) => s.d)
    const extents = stations.map((s) => extentsOf(part, s))
    const fx = monotone(ds, extents.map((e) => e.x))
    const fz = monotone(ds, extents.map((e) => e.z))
    const fs = monotone(ds, stations.map((st) => st.shape))
    const fm = monotone(ds, (['proximal', 'mid', 'distal'] as const).map((id) => sections[id].medial ?? 0))
    const frontAt = (d: number): number => {
      const [a, , b] = extents
      const t = Math.min(1, Math.max(0, (d - ds[0]!) / (ds[2]! - ds[0]!)))
      return (a!.z + (b!.z - a!.z) * t) / 2
    }
    return samplesBetween(from, to, ds, SUB).map((d) => ({ y: -d, breadth: fx(d), depth: fz(d), shape: fs(d), cx: lean * d + toMidline * fm(d), cz: calf ? frontAt(d) - fz(d) / 2 : 0, station: stations.find((s) => Math.abs(s.d - d) < 1e-9)?.id }))
  }
  const limb = (node: THREE_NS.Object3D, i: number, part: pure.SectionPart, sections: Readonly<Record<pure.LimbStationId, pure.LimbSection>>, name: string, length: number, fromGap: number, toGap: number, calf = false): void => {
    kit.skin(node, limbRings(i, part, sections, name, length, fromGap, toGap, calf), 'body', { name: `skin:${name}` })
  }
  const thighGaps = (): [number, number] => [gapOf(sized('hip', S.thigh.proximal)), gapOf(sized('knee', S.thigh.distal, S.shank.proximal))]
  /** The lower trunk (pelvis.ts): its rest positions and bone weights, skinned to the pelvis, both hips and the lumbar joint in `apply`. */
  let lower:
    | {
        readonly mesh: THREE_NS.Mesh
        readonly rest: Float32Array
        readonly share: Float32Array
        readonly crotchRings: readonly (readonly number[])[]
        /** Per vertex: its thigh's side on a thigh ring below the split (+1 left, -1 right, 0 elsewhere), and 1 where the thigh turns rigidly with its hip (the crotch ring and below). */
        readonly thighSide: Int8Array
        readonly columns: readonly (readonly number[])[]
        readonly copies: readonly number[]
        readonly rigid: Uint8Array
        /** The hip joints' height and their drop to the crotch, pelvis frame. */
        readonly hipY: number
        readonly drop: number
        /** The lumbosacral joint's height (pelvis frame) and the half height of the band over which the lumbar joint takes the skin over. */
        readonly lumbarY: number
        readonly lumbarBand: number
        /** The piece's top (pelvis frame), under the lowest ribs. */
        readonly top: number
        /** The vertices of the top ring (the first of the mesh): the seam shared with the thoracic piece. */
        readonly seam: number
      }
    | undefined

  /** The lower trunk's top ring (x, z of each vertex): the thoracic piece's bottom ring is these same vertices, so the seam between the two pieces is one set of vertices. */
  let lowerTop: readonly (readonly [number, number])[] | undefined
  /** The lower trunk's rows as built, from its top ring down (pelvis frame): what the core of the thoracic joint is sized against (`spineDisc`). */
  let lowerRows: readonly Ring[] | undefined
  /** The thoracic piece, whose bottom ring is the lower trunk's top ring: the two pieces share the seam's normals (see `shareSeamNormals`). */
  let thoracicSkin: THREE_NS.Mesh | undefined
  // ---- torso: one loft through the levels, cut into the pieces the spine joints need
  const levels = Object.entries(S.torso)
    .map(([id, level]) => ({ id: `torso.${id}`, ...level }))
    .sort((a, b) => a.height - b.height)
  const torsoBreadth = monotone(levels.map((l) => l.height), levels.map((l) => l.breadth))
  const torsoDepth = monotone(levels.map((l) => l.height), levels.map((l) => l.depth))
  const torsoShape = monotone(levels.map((l) => l.height), levels.map((l) => l.shape))
  /** The breadth of the bone under the skin: the calliper breadth where a level has one apart from its skin's (the iliac crest, `caliperBreadth`), else the skin's. */
  const torsoBone = monotone(levels.map((l) => l.height), levels.map((l) => l.caliperBreadth ?? l.breadth))
  const spineGap = SPINE_GAP * S.torso.waist.depth
  /**
   * Where the surface of the trunk is in front of and behind the spine line (z = 0, the spine joints): each level has a depth in front (`front`: chest, bust, belly) and a depth
   * behind (`back`: shoulder blades, the lumbar curve going in, the buttocks going out), so the ring's centre is half their difference and the back is no straight line from the
   * scapula to the thigh. The extent of every ring is still its section's depth.
   */
  const trunkCentre = monotone(levels.map((l) => l.height), levels.map((l) => (l.front - l.back) / 2))
  /**
   * The chest wall (chest.ts): the same loft through the levels with the nipple line's front taken back by the projection of the chest front, since the measured depth there reaches
   * the apex of the breast or the pectoral (the calliper's front touches it). Every other level is the same in both, so the wall and the section agree at the fold and above the mound.
   */
  const wallLevels = levels.map((l) => (l.id === 'torso.chest' ? { ...l, depth: l.depth - S.chestFront.projection, front: l.front - S.chestFront.projection } : l))
  const wallDepth = monotone(wallLevels.map((l) => l.height), wallLevels.map((l) => l.depth))
  const wallCentre = monotone(wallLevels.map((l) => l.height), wallLevels.map((l) => (l.front - l.back) / 2))
  /**
   * The lower trunk's front (in front of the spine line) from the hips up to the second level above them (the waist): the monotone curves above hold a peak of the data flat and then
   * drop, and the iliac crest of a woman is where her front is furthest forward (the belly over the hips), so the surface held still above the crest and turned 17 to 25 degrees in the
   * centimetre across it. Here the front is the C2 spline through the levels, which rounds the peak; it goes back over to the monotone curve by the waist, so the rings above (the thoracic
   * piece's) are the same as ever.
   */
  const trunkFront = (() => {
    const heights = levels.map((l) => l.height)
    const rounded = naturalSpline(heights, levels.map((l) => l.front))
    const [, crest, waist] = heights.slice(heights.indexOf(S.torso.hips.height))
    return (h: number): number => {
      const flat = trunkCentre(h) + torsoDepth(h) / 2
      return flat + (rounded(h) - flat) * (1 - smooth((h - crest!) / (waist! - crest!)))
    }
  })()
  /**
   * The neck base is inclined: C7 behind (`neckBase.height`), the sternal notch in front (`neckBase.frontHeight`). The neck piece goes down to the notch with its front edge on the
   * trunk's front surface there, leaning back to its own axis at C7; above the notch the trunk's front never passes the neck's front, so the neck is what the front shows.
   */
  const neckDrop = S.torso.neckBase.height - S.torso.neckBase.frontHeight!
  const notchFront = trunkCentre(S.torso.neckBase.frontHeight!) + torsoDepth(S.torso.neckBase.frontHeight!) / 2
  const neckLowCentre = notchFront - S.neck.depth / 2
  /** The z of the neck's centre at global height `h` (0 from C7 up, leaning back down to the notch). */
  const neckCentre = (h: number): number => (h >= S.torso.neckBase.height ? 0 : (neckLowCentre * (S.torso.neckBase.height - h)) / neckDrop)
  /** The rings of a torso piece from global height `lo` to `hi` (node-local y), every level in between a ring; across `zone` (ascending global heights) the rings are those heights. */
  const torsoRings = (base: number, lo: number, hi: number, zone: readonly number[] = []): Ring[] => {
    const inside = levels.filter((l) => l.height > lo + 1e-9 && l.height < hi - 1e-9)
    const notch = S.torso.neckBase.frontHeight!
    const [zoneLo, zoneHi] = zone.length ? [zone[0]!, zone[zone.length - 1]!] : [Infinity, -Infinity]
    const ends = zone.length ? [zoneLo, zoneHi].filter((h) => h > lo + 1e-9 && h < hi - 1e-9) : []
    const marks = [...inside.map((l) => l.height), ...(notch > lo + 1e-9 && notch < hi - 1e-9 ? [notch] : []), ...ends].sort((a, b) => a - b)
    const regular = samplesBetween(lo, hi, marks, 2).filter((h) => h <= zoneLo + 1e-9 || h >= zoneHi - 1e-9)
    const zoned = zone.filter((h) => h > zoneLo + 1e-9 && h < zoneHi - 1e-9 && h > lo + 1e-9 && h < hi - 1e-9)
    // a level inside the zone is a ring at its own height in place of the zone's nearest (the nipple line is one of the zone's heights already): beside it, a ring a fraction
    // of a millimetre away made slivers whose normals turned the light across the trunk
    const within = inside.map((l) => l.height).filter((h) => h > zoneLo && h < zoneHi)
    const nearest = new Set(within.map((l) => zoned.reduce((best, h) => (Math.abs(h - l) < Math.abs(best - l) ? h : best), Infinity)))
    const heights = [...regular, ...zoned.filter((h) => !nearest.has(h)), ...within].sort((a, b) => a - b).filter((h, i, all) => i === 0 || h - all[i - 1]! > 1e-9)
    return heights.map((h) => {
      // above the notch the front of the trunk stays behind the neck's front: the ring keeps its depth and moves back (the inclined neck base), and the clearance comes off its
      // front only, so the back of the shoulders and the nape stay where the move puts them; a measured level keeps its depth and moves back by the least clearance instead
      const station = levels.find((l) => Math.abs(l.height - h) < 1e-9)?.id
      const gap = h > notch - 1e-9 ? trunkCentre(h) + torsoDepth(h) / 2 - (neckCentre(h) + S.neck.depth / 2) : -Infinity
      const over = Math.max(0, station ? gap + STATION_FRONT_CLEARANCE : gap)
      const trim = station ? 0 : Math.min(NECK_FRONT_CLEARANCE, Math.max(0, gap + NECK_FRONT_CLEARANCE))
      return {
        y: h - base,
        breadth: torsoBreadth(h),
        depth: torsoDepth(h) - trim,
        shape: torsoShape(h),
        cz: trunkCentre(h) - over - trim / 2,
        station,
      }
    })
  }
  const ballOf = (id: string, diameter: number): void => {
    kit.ball(at(id), diameter, `joint:${id}`)
  }
  /**
   * The core of a spine joint: a dark disc 4% inside the trunk's skin (and never wider than the waist's) at the joint's height (breadth, depth, shape and centre), tall enough to sit well inside
   * both pieces, so a bend shows a seam and never a hole, and no part of it reaches the skin. Inside the skin AS BUILT: the part of it below the joint is the lower trunk's own outline
   * at that height (its rows, interpolated) taken in by 4%, not the measured section's: the subdivided surface falls 3 to 4 mm inside the section at the diagonals of the waist, which left
   * the formula's disc 0.5 mm under the skin there (black specks at the waist of the thin and average bodies, the disc through the skin of the child).
   */
  const spineDisc = (node: THREE_NS.Object3D, id: string, base: number, above: readonly Ring[]): void => {
    // the trunk's centre moves from one ring to the next (the spine line is not at the middle of the section): the disc gives up that much depth so the two rings together stay inside the waist's depth
    const drift = Math.abs(trunkCentre(base + spineGap * SPINE_CORE_OVERLAP) - trunkCentre(base - spineGap * SPINE_CORE_OVERLAP))
    const ring = (y: number): Ring => ({ y, breadth: Math.min(torsoBreadth(base + y) * 0.96, S.torso.waist.breadth * 0.97), depth: Math.min(torsoDepth(base + y) * 0.96, S.torso.waist.depth * 0.97) - drift, shape: torsoShape(base + y), cz: trunkCentre(base + y) })
    const below = -spineGap * SPINE_CORE_OVERLAP
    /** The skin's outline at `at` between two of `rows` (each with an outline, in the order of height either way), taken in 4% and never wider than the formula's disc. */
    const skinned = (y: number, rows: readonly Ring[] | undefined, at: number): Ring => {
      const here = ring(y)
      if (!rows || rows.length < 2) return here
      const down = rows[0]!.y > rows[1]!.y
      let i = 0
      while (i < rows.length - 2 && (down ? rows[i + 1]!.y > at : rows[i + 1]!.y < at)) i++
      const a = rows[i]!
      const b = rows[i + 1]!
      const u = Math.min(1, Math.max(0, (at - a.y) / (b.y - a.y)))
      const outline = a.outline!.map(([x, z], k): [number, number] => [x + (b.outline![k]![0] - x) * u, z + (b.outline![k]![1] - z) * u])
      const xs = outline.map((p) => p[0])
      const zs = outline.map((p) => p[1])
      const cx = (Math.max(...xs) + Math.min(...xs)) / 2
      const cz = (Math.max(...zs) + Math.min(...zs)) / 2
      const width = Math.max(...xs) - Math.min(...xs)
      const depth = Math.max(...zs) - Math.min(...zs)
      // 4% inside the skin, and never wider than the formula's disc (which is held inside the waist's section)
      const sx = Math.min(0.96, here.breadth / width)
      const sz = Math.min(0.96, here.depth / depth)
      return { y, breadth: width * sx, depth: depth * sz, outline: outline.map(([x, z]): [number, number] => [cx + (x - cx) * sx, cz + (z - cz) * sz]) }
    }
    // under the joint the lower trunk's rows (from the seam down, its frame), over it the thoracic piece's rings as built (the seam's rounding fades out through them)
    const seam = lowerRows?.[0]?.y
    kit.skin(node, [skinned(below, seam === undefined ? undefined : lowerRows, (seam ?? 0) + below), skinned(-below, lowerTop ? above : undefined, -below)], 'dark', { name: `joint:${id}`, segments: lowerTop?.length })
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
  /** How far a foot section of this breadth lies lateral of the ankle: its medial edge reaches in to the medial malleolus at most (`foot.medialReach`), the rest is lateral. */
  const lateralOf = (breadth: number): number => Math.max(0, breadth / 2 - S.foot.medialReach)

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
        // the trunk from the lowest ribs (the thoracic joint) down, the pelvis and both thighs to the knees: one closed branching surface (pelvis.ts)
        const base = node.position.y
        const hipI = index.get('hipL')!
        const thoracicY = reference[index.get('thoracic')! * 3 + 1]! - base
        const top = thoracicY
        const thighRings = limbRings(hipI, 'thigh', S.thigh, 'thigh', m.thigh, ...thighGaps(), false, true)
        const built = lowerTrunk({
          top,
          lumbarY: to[1],
          hip: [reference[hipI * 3]! - reference[i * 3]!, reference[hipI * 3 + 1]! - base, reference[hipI * 3 + 2]! - reference[i * 3 + 2]!],
          hipsY: S.torso.hips.height - base,
          trunkAt: (y) => ({ breadth: torsoBreadth(base + y), bone: torsoBone(base + y), front: trunkFront(base + y), back: torsoDepth(base + y) / 2 - trunkCentre(base + y), shape: torsoShape(base + y) }),
          levels: levels.map((l) => ({ y: l.height - base, id: l.id })).filter((l) => l.y < top),
          thighRings,
          segments: THIGH_SEGMENTS,
          foldBelowCrotch: m.crotchHeight - m.glutealFoldHeight,
        })
        lowerTop = built.rings[0]!.outline
        lowerRows = built.rings
        const geometry = new THREE.BufferGeometry()
        geometry.setAttribute('position', new THREE.BufferAttribute(built.positions.slice(), 3))
        geometry.setIndex([...built.indices])
        geometry.addGroup(0, built.capStart, 0)
        geometry.addGroup(built.capStart, built.indices.length - built.capStart, 1)
        geometry.computeVertexNormals()
        const mesh = new THREE.Mesh(geometry, [kit.material('body'), kit.material('dark')])
        mesh.name = 'skin:pelvis'
        mesh.userData.rings = built.rings
        mesh.userData.stations = built.stations
        mesh.userData.thighRings = thighRings
        mesh.userData.lowerTrunk = { cage: built.cage, cageRows: built.cageRows, splitY: built.splitY, crotchY: built.crotchY, share: built.share, thighSide: built.thighSide, crotchRings: built.crotchRings, columns: built.columns }
        node.add(mesh)
        const hipY = reference[hipI * 3 + 1]! - base
        const rigid = new Uint8Array(built.thighSide.length)
        for (let v = 0; v < rigid.length; v++) if (built.thighSide[v] !== 0 && built.positions[v * 3 + 1]! <= built.crotchY + 1e-9) rigid[v] = 1
        lower = { mesh, rest: built.positions, share: built.share, crotchRings: [built.crotchRings.L, built.crotchRings.R], thighSide: built.thighSide, columns: built.columns, copies: built.copies, rigid, hipY, drop: hipY - built.crotchY, lumbarY: to[1], lumbarBand: LUMBAR_BLEND_GAPS * spineGap, top, seam: built.rings[0]!.outline!.length }
        break
      }
      case 'lumbar':
        // the waist's skin is the lower trunk's, one surface across this joint (skinned to it above the lumbosacral one): there is no seam here and no core, which a flexed hip's fold
        // would uncover as a black patch on the skin
        break
      case 'thoracic': {
        const base = node.position.y
        // above the neck base the trapezius slopes up into the neck: three more rings from the trunk's top section to a little inside the neck's, so the trunk has no flat top beside it
        // the front of the chest (chest.ts): across the mound the rings are spaced about as far apart as the vertices around them
        const segments = lowerTop?.length ?? RING_SEGMENTS
        const nippleHeight = S.torso.chest.height
        const zone = S.chestFront.form === 'flat' ? [] : chestZone(S.chestFront, nippleHeight, S.torso.chest.girth / segments)
        const rings = torsoRings(base, base, base + to[1], zone)
        // its bottom ring is the lower trunk's top ring, vertex for vertex: the two pieces share the seam's vertices (and the lower trunk's top follows this joint, see skinLower)
        const section = rings[0]!
        if (lowerTop) rings[0] = { ...section, outline: lowerTop }
        const last = rings[rings.length - 1]!
        // the neck's length (neck-base joint to skull-base joint), not the thoracic piece's: rising by a share of the thoracic length put the top rings inside the head, a loose
        // wedge in front of the neck when the head is hidden
        const neckLength = reference[index.get('head')! * 3 + 1]! - reference[index.get('neck')! * 3 + 1]!
        for (let k = 1; k <= TRAPEZIUS_STEPS; k++) {
          const u = k / TRAPEZIUS_STEPS
          const w = smooth(u)
          const lerp = (a: number, b: number): number => a + (b - a) * w
          const up = TRAPEZIUS_OF_NECK * neckLength * u
          rings.push({ y: last.y + up, breadth: lerp(last.breadth, TRAPEZIUS_INSIDE * S.neck.breadth), depth: lerp(last.depth, TRAPEZIUS_INSIDE * S.neck.depth), shape: lerp(last.shape ?? 2, S.neck.shape), cz: lerp(last.cz ?? 0, neckCentre(m.cervicaleHeight + up)) })
        }
        // the chest wall under the mound lies behind the section's front by what the wall loft leaves (none at the seam with the lower trunk, growing to all of it at the fold)
        const fold = nippleHeight - S.chestFront.below
        const recess = (y: number): number => {
          const h = base + y
          return Math.max(0, trunkCentre(h) + torsoDepth(h) / 2 - wallCentre(h) - wallDepth(h) / 2) * smooth(y / (fold - base))
        }
        const shaped = shapeChest(rings, segments, { front: S.chestFront, nippleY: nippleHeight - base, recess })
        // the lower trunk's surface rounds the corners of its sections (between the axes it lies up to half a centimetre inside them): its top ring differs from the section
        // there, and the ring above, the section itself, stepped out in a few millimetres of height, a ledge around the trunk that read as a dark line under the chest. Every ring
        // here is an outline at equal steps of length (as the seam's), and the seam's difference from its section fades out smoothly by the nipple line
        const seam = lowerTop
        const offset = seam && quarterOutline(section, segments).map(([x, z], k): [number, number] => [seam[k]![0] - x, seam[k]![1] - z])
        const fadeTo = nippleHeight - base
        const joined = shaped.map((ring, r): Ring => {
          if (r === 0 || !offset) return ring
          const keep = 1 - smooth(Math.min(1, ring.y / fadeTo))
          const outline = ring.outline ?? quarterOutline(ring, segments)
          return { ...ring, outline: outline.map(([x, z], k): [number, number] => [x + offset[k]![0] * keep, z + offset[k]![1] * keep]) }
        })
        thoracicSkin = kit.skin(node, joined, 'body', { start: 'dark', name: 'skin:thoracic', segments: lowerTop?.length })
        spineDisc(node, def.id, base, joined)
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
        // the thigh's skin is the lower trunk's, down to the knee
        ballOf(def.id, diameter)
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
        const rings = samplesBetween(heelZ, zEnd, [zs[1]!, instepZ, 0], 3).map((z) => zRing(z, breadthAt(z), heightAt(z), floor + heightAt(z) / 2, side * lateralOf(breadthAt(z)), z === zEnd ? 'foot' : undefined))
        const made = kit.skin(node, rings, 'body', { name: 'skin:foot' })
        made.rotation.x = Math.PI / 2
        break
      }
      case 'toes': {
        kit.barrel(node, hinge(i), toeBarrel, 0.9 * footWidth, `joint:${def.id}`, [side * lateralOf(footWidth), 0, 0])
        const top = 2 * ballH * 0.95
        let cum = 0
        TOE_BREADTHS.forEach((share, k) => {
          const width = share * footWidth
          const x = side * lateralOf(footWidth) - side * (footWidth / 2 - cum - width / 2)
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

  /**
   * Skinning of the lower trunk, on the CPU (spec 027, the fold at the groin). Each hip's motion relative to the pelvis, M_pelvis^-1 * M_hip * M_hip,rest^-1 * M_pelvis,rest (the
   * nodes rest at their reference positions, unrotated), is split into its twist about the thigh's rest axis and its swing about an axis across it. The twist turns each vertex by its
   * share, fading from none at the hip joint's height to all of it at the crotch ring. The swing does not blend positions: about the swing axis through the hip joint every vertex keeps
   * its distance from the axis and its place along it and only its angle changes, by a map that never reverses the order of angles (no two vertices can pass each other):
   * - the sector around the thigh's axis that holds the whole crotch ring turns rigidly, all of the swing (the thigh piece starts on that ring at every pose);
   * - on the side the thigh turns towards (the groin in flexion, the flank in abduction, the buttock in extension) the next sector is compressed: its angles slide towards the fold
   *   line, the trunk's edge of the sector pinned, the thigh's edge turned with the thigh, so the flesh there is pressed into a thin wedge between the thigh and the trunk, laid against
   *   both and never through either; the wedge is pushed out from the axis by the share it lost (the volume it would lose);
   * - on the other side the sector stretches (the buttock over a flexed thigh), and beyond both sectors the trunk does not move.
   * Each hip moves the vertex by its share of the swing angle (half each on the midline, all of its own on a crotch ring); the crotch ring and the thigh below it turn rigidly with
   * their hip. Then the waist above the lumbosacral joint goes over to the lumbar joint's motion (a smooth blend across its band), and last each thigh vertex is held on its own
   * side of the midplane (the inner thighs press together there, never through each other).
   */
  const relative = [new THREE.Matrix4(), new THREE.Matrix4()]
  const scratch = new THREE.Matrix4()
  const restOf = (id: string): THREE_NS.Matrix4 => {
    const k = index.get(id)!
    return new THREE.Matrix4().makeTranslation(reference[k * 3]!, reference[k * 3 + 1]!, reference[k * 3 + 2]!)
  }
  const pelvisRest = restOf('pelvis')
  const hipRestInverse = [restOf('hipL').invert(), restOf('hipR').invert()]
  const lumbarRestInverse = restOf('lumbar').invert()
  const lumbarRelative = new THREE.Matrix4()
  const thoracicRestInverse = restOf('thoracic').invert()
  const thoracicRelative = new THREE.Matrix4()
  /** The hip joints in the pelvis node's rest frame, and the thigh's rest axis (towards the knee). */
  const hipCentres = (['hipL', 'hipR'] as const).map((id) => {
    const k = index.get(id)!
    const p = index.get('pelvis')!
    return new THREE.Vector3(reference[k * 3]! - reference[p * 3]!, reference[k * 3 + 1]! - reference[p * 3 + 1]!, reference[k * 3 + 2]! - reference[p * 3 + 2]!)
  })
  const thighAxes = (['hipL', 'hipR'] as const).map((id) => new THREE.Vector3(...end(index.get(id)!)).normalize())
  const turn = new THREE.Quaternion()
  const twist = new THREE.Quaternion()
  const swing = new THREE.Quaternion()
  const partial = new THREE.Quaternion()
  const unturned = new THREE.Quaternion()
  const swingAxis = new THREE.Vector3()
  const across = new THREE.Vector3()
  const moved = new THREE.Vector3()
  const point = new THREE.Vector3()
  const residuals = [new THREE.Quaternion(), new THREE.Quaternion()]
  /** The fold of one angle `a` (radians, positive towards where the turn `theta` >= 0 goes): [its new angle, how far it is pushed out from the axis]. */
  const folded = (a: number, theta: number, rigidTowards: number, rigidAway: number, towards: number, away: number): readonly [number, number] => {
    if (a >= -rigidAway && a <= rigidTowards) return [a + theta, 1]
    if (a > rigidTowards && a < rigidTowards + towards) {
      const u = (a - rigidTowards) / towards
      return [rigidTowards + theta + (a - rigidTowards) * (1 - theta / towards), 1 + FOLD_BULGE * (theta / towards) * Math.sin(Math.PI * u)]
    }
    if (a < -rigidAway && a > -rigidAway - away) return [-rigidAway - away + (a + rigidAway + away) * (1 + theta / away), 1]
    return [a, 1]
  }
  const skinLower = (piece: NonNullable<typeof lower>): void => {
    const pelvis = at('pelvis')
    pelvis.updateMatrix()
    const pelvisInverse = scratch.copy(pelvis.matrix).invert()
    ;(['hipL', 'hipR'] as const).forEach((id, h) => {
      const hip = at(id)
      hip.updateMatrix()
      relative[h]!.copy(pelvisInverse).multiply(hip.matrix).multiply(hipRestInverse[h]!).multiply(pelvisRest)
    })
    const attribute = piece.mesh.geometry.getAttribute('position') as THREE_NS.BufferAttribute
    const out = attribute.array as Float32Array
    const { rest, share, rigid, thighSide, hipY, drop } = piece
    out.set(rest)
    const count = rest.length / 3
    // 1. flexion: each hip's twist about the pelvis's side axis, a line through both hip joints, so both hips fold the trunk about one line; a vertex turns by its shares of
    // the two hips' angles, and the sectors are its shares of each hip's (with both hips at one angle every vertex takes one map: nothing can pass through anything)
    const line = hipCentres[0]!
    const flexes = relative.map((matrix, h) => {
      turn.setFromRotationMatrix(matrix)
      twist.set(turn.x, 0, 0, turn.w)
      if (twist.lengthSq() < 1e-12) twist.identity()
      else twist.normalize()
      residuals[h]!.copy(turn).multiply(twist.clone().invert())
      return 2 * Math.atan2(twist.x, twist.w)
    })
    // the angle about the side axis, from straight down (0) towards the back (where a positive turn carries it)
    const sideAngle = (v: number): number => Math.atan2(-(out[v * 3 + 2]! - line.z), -(out[v * 3 + 1]! - line.y))
    const rings = piece.crotchRings.map((ring) => {
      let low = 0
      let high = 0
      for (const v of ring) {
        const a = sideAngle(v)
        low = Math.min(low, a)
        high = Math.max(high, a)
      }
      return [low - RIGID_MARGIN, high + RIGID_MARGIN] as const
    })
    for (let v = 0; v < count; v++) {
      const sL = share[v * 2]!
      const sR = share[v * 2 + 1]!
      const theta = sL * flexes[0]! + sR * flexes[1]!
      if (Math.abs(theta) < 1e-9) continue
      const sign = Math.sign(theta)
      const [lowL, highL] = rings[0]!
      const [lowR, highR] = rings[1]!
      // the sector is the one of the hip(s) the vertex follows (the pelvis's share, which does not turn, has none)
      const followed = sL + sR
      const rigidTowards = (sign > 0 ? sL * highL + sR * highR : -(sL * lowL + sR * lowR)) / followed
      const rigidAway = (sign > 0 ? -(sL * lowL + sR * lowR) : sL * highL + sR * highR) / followed
      const towards = Math.min(Math.PI - rigidTowards, Math.max(FOLD_SECTOR, Math.abs(theta) / (1 - FOLD_KEEP)))
      const away = Math.min(Math.PI - rigidAway, FOLD_SECTOR)
      const dy = -(out[v * 3 + 1]! - line.y)
      const dz = -(out[v * 3 + 2]! - line.z)
      const radius = Math.hypot(dy, dz)
      const [b, bulge] = rigid[v] ? [sign * Math.atan2(dz, dy) + Math.abs(theta), 1] : folded(sign * Math.atan2(dz, dy), Math.abs(theta), rigidTowards, rigidAway, towards, away)
      out[v * 3 + 1] = line.y - radius * bulge * Math.cos(sign * b)
      out[v * 3 + 2] = line.z - radius * bulge * Math.sin(sign * b)
    }
    // 1b. where the two hips turn by different angles (the walk) the vertices of one column take different folds, and a thigh's vertex could pass the trunk's above it: up
    // each column from the crotch ring, a vertex keeps at least FOLD_KEEP of its rest angle's gap from the one below (the trunk is pushed ahead of the thigh, as skin is)
    const restAngle = (v: number): number => Math.atan2(-(rest[v * 3 + 2]! - line.z), -(rest[v * 3 + 1]! - line.y))
    const wrapped = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a))
    for (const column of piece.columns) {
      for (let i = 1; i < column.length; i++) {
        const below = column[i - 1]!
        const v = column[i]!
        const gap = wrapped(restAngle(v) - restAngle(below))
        const need = FOLD_KEEP * Math.abs(gap)
        const posed = sideAngle(below) + wrapped(sideAngle(v) - sideAngle(below))
        if (need < 1e-9 || (posed - sideAngle(below)) * Math.sign(gap) >= need) continue
        const b = sideAngle(below) + Math.sign(gap) * need
        const radius = Math.hypot(out[v * 3 + 1]! - line.y, out[v * 3 + 2]! - line.z)
        out[v * 3 + 1] = line.y - radius * Math.cos(b)
        out[v * 3 + 2] = line.z - radius * Math.sin(b)
      }
    }
    // 2. the rest of each turn (abduction, the thigh's roll), hip by hip about its own joint
    relative.forEach((matrix, h) => {
      const centre = hipCentres[h]!
      const axis = thighAxes[h]!
      turn.copy(residuals[h]!)
      moved.copy(centre).applyMatrix4(matrix).sub(centre)
      // swing-twist: the twist is the turn's part about the thigh's axis, the swing the rest (its axis across the thigh)
      const along = turn.x * axis.x + turn.y * axis.y + turn.z * axis.z
      twist.set(axis.x * along, axis.y * along, axis.z * along, turn.w)
      if (twist.lengthSq() < 1e-12) twist.identity()
      else twist.normalize()
      swing.copy(turn).multiply(twist.clone().invert())
      if (swing.w < 0) swing.set(-swing.x, -swing.y, -swing.z, -swing.w)
      const sine = Math.hypot(swing.x, swing.y, swing.z)
      const angle = 2 * Math.atan2(sine, swing.w)
      if (sine > 1e-9) swingAxis.set(swing.x / sine, swing.y / sine, swing.z / sine)
      else swingAxis.set(1, 0, 0).addScaledVector(axis, -axis.x).normalize()
      // the angle about the swing axis is read from the thigh's axis (0) towards where the swing carries it (positive)
      across.crossVectors(swingAxis, axis).normalize()
      const angleOf = (p: THREE_NS.Vector3): number => Math.atan2(p.dot(across), p.dot(axis))
      const twisted = (v: number, s: number): THREE_NS.Vector3 => {
        point.set(out[v * 3]! - centre.x, out[v * 3 + 1]! - centre.y, out[v * 3 + 2]! - centre.z)
        const t = s * smooth((hipY - rest[v * 3 + 1]!) / drop)
        if (t > 0) point.applyQuaternion(partial.copy(unturned).slerp(twist, t))
        return point
      }
      // the rigid sector: every vertex of the crotch ring, twisted (a ring vertex takes all of its hip), with a margin
      let near = 0
      let far = 0
      for (const v of piece.crotchRings[h]!) {
        const a = angleOf(twisted(v, 1))
        far = Math.max(far, a)
        near = Math.min(near, a)
      }
      const rigidTowards = far + RIGID_MARGIN
      const rigidAway = -near + RIGID_MARGIN
      const towards = Math.min(Math.PI - rigidTowards, Math.max(FOLD_SECTOR, angle / (1 - FOLD_KEEP)))
      const away = Math.min(Math.PI - rigidAway, FOLD_SECTOR)
      for (let v = 0; v < count; v++) {
        const s = share[v * 2 + h]!
        if (s === 0) continue
        const p = twisted(v, s)
        const axial = p.dot(swingAxis)
        const x = p.dot(axis)
        const y = p.dot(across)
        const radius = Math.hypot(x, y)
        const [b, bulge] = rigid[v] ? [Math.atan2(y, x) + s * angle, 1] : folded(Math.atan2(y, x), s * angle, rigidTowards, rigidAway, towards, away)
        p.copy(swingAxis).multiplyScalar(axial)
          .addScaledVector(axis, radius * bulge * Math.cos(b))
          .addScaledVector(across, radius * bulge * Math.sin(b))
        out[v * 3] = centre.x + p.x + moved.x * s
        out[v * 3 + 1] = centre.y + p.y + moved.y * s
        out[v * 3 + 2] = centre.z + p.z + moved.z * s
      }
    })
    // 3. the waist: above the lumbosacral joint the skin goes over to the lumbar joint's motion, blended across the band either side of it
    const lumbar = at('lumbar')
    lumbar.updateMatrix()
    lumbarRelative.copy(pelvisInverse).multiply(lumbar.matrix).multiply(lumbarRestInverse).multiply(pelvisRest)
    const thoracic = at('thoracic')
    thoracic.updateMatrix()
    thoracicRelative.copy(pelvisInverse).multiply(thoracic.matrix).multiply(thoracicRestInverse).multiply(pelvisRest)
    for (let v = 0; v < count; v++) {
      const w = smooth((rest[v * 3 + 1]! - (piece.lumbarY - piece.lumbarBand)) / (2 * piece.lumbarBand))
      if (w === 0) continue
      point.set(out[v * 3]!, out[v * 3 + 1]!, out[v * 3 + 2]!).applyMatrix4(lumbarRelative)
      out[v * 3] = out[v * 3]! + (point.x - out[v * 3]!) * w
      out[v * 3 + 1] = out[v * 3 + 1]! + (point.y - out[v * 3 + 1]!) * w
      out[v * 3 + 2] = out[v * 3 + 2]! + (point.z - out[v * 3 + 2]!) * w
      // the hip's fold dies out towards the top of the piece, which meets the ribs, and the skin there goes over to the thoracic joint's motion: the piece's top ring is the thoracic
      // piece's bottom ring (the same vertices), so it follows the same joint and the seam never opens when thorax and lumbar turn differently
      const release = smooth((rest[v * 3 + 1]! - (piece.lumbarY + FOLD_RELEASE_FROM * (piece.top - piece.lumbarY))) / ((1 - FOLD_RELEASE_FROM) * (piece.top - piece.lumbarY)))
      if (release === 0) continue
      point.set(rest[v * 3]!, rest[v * 3 + 1]!, rest[v * 3 + 2]!).applyMatrix4(thoracicRelative)
      out[v * 3] = out[v * 3]! + (point.x - out[v * 3]!) * release
      out[v * 3 + 1] = out[v * 3 + 1]! + (point.y - out[v * 3 + 1]!) * release
      out[v * 3 + 2] = out[v * 3 + 2]! + (point.z - out[v * 3 + 2]!) * release
    }
    // 4. the contact plane: a thigh vertex never crosses the midplane (the two inner thighs meet there and press, in every frame)
    for (let v = 0; v < count; v++) {
      const side = thighSide[v]!
      if (side !== 0 && side * out[v * 3]! < THIGH_CONTACT) out[v * 3] = side * THIGH_CONTACT
    }
    // 5. a cap's copy of its ring's vertex goes where the ring's vertex went
    for (let k = 0; k < piece.copies.length; k += 2) {
      const copy = piece.copies[k]!
      const source = piece.copies[k + 1]!
      out[copy * 3] = out[source * 3]!
      out[copy * 3 + 1] = out[source * 3 + 1]!
      out[copy * 3 + 2] = out[source * 3 + 2]!
    }
    attribute.needsUpdate = true
    piece.mesh.geometry.computeVertexNormals()
    piece.mesh.geometry.computeBoundingSphere()
    piece.mesh.geometry.computeBoundingBox()
  }

  /**
   * The seam between the lower trunk and the thoracic piece is one ring of vertices (the lower trunk's top ring is the thoracic piece's bottom ring), and each piece smooths its normals
   * over its own triangles only: each saw one side of the surface at the ring, the two normals differed and the waist read as a line. Both pieces take the one normal of the joined surface
   * there, the mean of the two one-sided ones, in the world of the frame (the two nodes turn differently when the trunk bends). The caps are separate vertices and add nothing to it.
   */
  const seamRest: Float32Array | undefined = thoracicSkin && lower ? Float32Array.from((thoracicSkin.geometry.getAttribute('normal') as THREE_NS.BufferAttribute).array.slice(0, lower.seam * 3)) : undefined
  const shareSeamNormals = (): void => {
    if (!lower || !thoracicSkin || !seamRest) return
    const lowerNormals = lower.mesh.geometry.getAttribute('normal') as THREE_NS.BufferAttribute
    const upperNormals = thoracicSkin.geometry.getAttribute('normal') as THREE_NS.BufferAttribute
    const lowerTurn = at('pelvis').quaternion
    const upperTurn = at('thoracic').quaternion
    const lowerBack = lowerTurn.clone().invert()
    const upperBack = upperTurn.clone().invert()
    const a = new THREE.Vector3()
    const b = new THREE.Vector3()
    for (let v = 0; v < lower.seam; v++) {
      a.fromBufferAttribute(lowerNormals, v).applyQuaternion(lowerTurn)
      b.set(seamRest[v * 3]!, seamRest[v * 3 + 1]!, seamRest[v * 3 + 2]!).applyQuaternion(upperTurn)
      a.add(b).normalize()
      b.copy(a).applyQuaternion(upperBack)
      upperNormals.setXYZ(v, b.x, b.y, b.z)
      a.applyQuaternion(lowerBack)
      lowerNormals.setXYZ(v, a.x, a.y, a.z)
    }
    lowerNormals.needsUpdate = true
    upperNormals.needsUpdate = true
  }
  shareSeamNormals()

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
      if (lower) {
        skinLower(lower)
        shareSeamNormals()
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
