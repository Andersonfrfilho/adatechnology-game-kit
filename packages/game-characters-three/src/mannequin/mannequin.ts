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
const GAP = pure.JOINT_GAP_OF_RADIUS
const SPINE_GAP = 0.02
const SPINE_CORE_OVERLAP = 3
const STRAND_OF_HEAD = 0.04
const FINGER_OF_BREADTH = 0.95
const THUMB_OF_BREADTH = 0.96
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
/** Margin on the lower trunk's bounds from the skeleton (metres): the blend of the waist between two joints' motions is not a rotation about either. */
const BOUND_MARGIN = 0.05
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
  /** A joint ball or hinge pin never wider than the limb section beside it. */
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
        readonly chains: readonly (readonly number[])[]
        readonly thighRings: readonly Ring[]
        /** PR 0b experiment: the trunk's rings (ascending y), the split and crotch heights. */
        readonly trunkRings: readonly Ring[]
        readonly splitY: number
        readonly crotchY: number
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
      else kit.hingePin(node, hinge(i), diameter, 0.98 * width, `joint:${def.id}`)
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
        // one group, all skin: the top is open onto the thoracic piece, which shares its ring (no dark cap between two skins, tests/mannequin-seam-caps.test.ts)
        geometry.addGroup(0, built.indices.length, 0)
        geometry.computeVertexNormals()
        const mesh = new THREE.Mesh(geometry, kit.material('body'))
        mesh.name = 'skin:pelvis'
        mesh.userData.rings = built.rings
        mesh.userData.stations = built.stations
        mesh.userData.thighRings = thighRings
        mesh.userData.lowerTrunk = { cage: built.cage, cageRows: built.cageRows, splitY: built.splitY, crotchY: built.crotchY, share: built.share, thighSide: built.thighSide, crotchRings: built.crotchRings, columns: built.columns }
        node.add(mesh)
        const hipY = reference[hipI * 3 + 1]! - base
        const rigid = new Uint8Array(built.thighSide.length)
        for (let v = 0; v < rigid.length; v++) if (built.thighSide[v] !== 0 && built.positions[v * 3 + 1]! <= built.crotchY + 1e-9) rigid[v] = 1
        lower = { mesh, rest: built.positions, share: built.share, crotchRings: [built.crotchRings.L, built.crotchRings.R], thighSide: built.thighSide, columns: built.columns, chains: built.chains, thighRings: [...thighRings].sort((a, b) => a.y - b.y), trunkRings: [...built.rings].sort((a, b) => a.y - b.y), splitY: built.splitY, crotchY: built.crotchY, copies: built.copies, rigid, hipY, drop: hipY - built.crotchY, lumbarY: to[1], lumbarBand: LUMBAR_BLEND_GAPS * spineGap, top, seam: built.rings[0]!.outline!.length }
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
        // open at the bottom: the lower trunk carries the skin on from the shared ring, and no cap lies between the two skins (tests/mannequin-seam-caps.test.ts)
        thoracicSkin = kit.skin(node, joined, 'body', { start: false, name: 'skin:thoracic', segments: lowerTop?.length })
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
        kit.hingePin(node, hinge(i), diameter, 0.92 * Math.min(S.upperArm.distal.breadth, S.forearm.proximal.breadth), `joint:${def.id}`)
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
        kit.hingePin(node, hinge(i), diameter, 0.92 * Math.min(S.thigh.distal.breadth, S.shank.proximal.breadth), `joint:${def.id}`)
        limb(node, i, 'shank', S.shank, 'shank', m.shank, gapOf(diameter), gapOf(sized('ankle', S.shank.distal)), true)
        break
      }
      case 'ankle': {
        const diameter = sized('ankle', S.shank.distal)
        ballOf(def.id, diameter)
        // the sole of the skeleton (pure `sole.ts`): the same rings the body stands on in `poseSkeleton`
        const rings = skeleton.sole.foot.map((r) => zRing(r.z, r.breadth, r.height, r.cy, side * r.cx, r.station))
        const made = kit.skin(node, rings, 'body', { name: 'skin:foot' })
        made.rotation.x = Math.PI / 2
        break
      }
      case 'toes': {
        kit.hingePin(node, hinge(i), skeleton.sole.pin.diameter, skeleton.sole.pin.length, `joint:${def.id}`, [side * skeleton.sole.pin.cx, 0, 0])
        skeleton.sole.toes.forEach((toe, k) => {
          const rings = toe.map((r) => zRing(r.z, r.breadth, r.height, r.cy, side * r.cx, r.station))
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
  const HIPS = ['hipL', 'hipR'] as const
  const PR0 = ((globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.PR0 === '1' || (globalThis as { __PR0?: boolean }).__PR0 === true)
  const hipFrames = [new THREE.Matrix4(), new THREE.Matrix4()]
  const toHips = [new THREE.Matrix4(), new THREE.Matrix4()]
  const thighPress = pure.limbContactPressOf(skeleton.measures, 'thigh', 'thigh')
  const CONTACT_EPSILON = 1e-5
  /** PR 0c diagnosis: the fold of step 1b over HEAD's columns (crotch ring up) in place of the chains (knee up). */
  const PR0C_HALF = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.PR0C_HALF === '1' || (globalThis as { __PR0C_HALF?: boolean }).__PR0C_HALF === true
  const PR0_COLUMNS = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.PR0_COLUMNS === '1' || (globalThis as { __PR0_COLUMNS?: boolean }).__PR0_COLUMNS === true
  /** The contact's rings, ascending y, five numbers each (y, breadth, depth, cx, cz), and the two hips' frames (toHip, hipFrame) a frame writes: made once. */
  const contactRingCount = lower ? lower.thighRings.length : 0
  const contactRings = new Float64Array(contactRingCount * 5)
  if (lower) lower.thighRings.forEach((r, k) => contactRings.set([r.y, r.breadth, r.depth, r.cx ?? 0, r.cz ?? 0], k * 5))
  const contactFrames = new Float64Array(64)
  const NOCONTACT = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.PR0_NOCONTACT === '1' || (globalThis as { __PR0_NOCONTACT?: boolean }).__PR0_NOCONTACT === true
  // every buffer and transform the skinning writes each frame is made here, once (CLAUDE.md §15: no allocation per frame; tests/mannequin-alloc.test.ts)
  const turn = new THREE.Quaternion()
  const twist = new THREE.Quaternion()
  const inverse = new THREE.Quaternion()
  const swing = new THREE.Quaternion()
  const unturned = new THREE.Quaternion()
  const swingAxis = new THREE.Vector3()
  const across = new THREE.Vector3()
  const moved = new THREE.Vector3()
  const point = new THREE.Vector3()
  const residuals = [new THREE.Quaternion(), new THREE.Quaternion()]
  /** Each hip's flexion angle this frame, and the sector of each crotch ring about the side axis (low, high; left then right). */
  const flexes = new Float64Array(2)
  const crotchSectors = new Float64Array(4)
  /**
   * The numbers the helpers of the per-vertex loops take and give go through typed arrays, never as arguments or results: a call the optimiser does not inline boxes each number it
   * passes (a heap number per argument per vertex per frame), and whether it inlines depends on the size of the caller. `foldArgs` is what `fold` reads: [the angle `a` (radians,
   * positive towards where the turn goes), the turn `theta` >= 0, rigidTowards, rigidAway, towards, away]; `folded` what it writes: [the new angle, how far the vertex is pushed out
   * from the axis]; `twistShare` is [the share of the twist `twistInto` turns by, the turn `turnPoint` takes].
   */
  const foldArgs = new Float64Array(6)
  const folded = new Float64Array(2)
  const twistShare = new Float64Array(2)
  /** The fold of one angle (`foldArgs`), into `folded`. */
  const fold = (): void => {
    const a = foldArgs[0]!
    const theta = foldArgs[1]!
    const rigidTowards = foldArgs[2]!
    const rigidAway = foldArgs[3]!
    const towards = foldArgs[4]!
    const away = foldArgs[5]!
    folded[1] = 1
    if (a >= -rigidAway && a <= rigidTowards) folded[0] = a + theta
    else if (a > rigidTowards && a < rigidTowards + towards) {
      const u = (a - rigidTowards) / towards
      folded[0] = rigidTowards + theta + (a - rigidTowards) * (1 - theta / towards)
      folded[1] = 1 + FOLD_BULGE * (theta / towards) * Math.sin(Math.PI * u)
    } else if (a < -rigidAway && a > -rigidAway - away) folded[0] = -rigidAway - away + (a + rigidAway + away) * (1 + theta / away)
    else folded[0] = a
  }
  /** The side axis: a line through both hip joints. The angle about it of a vertex of `positions`, from straight down (0) towards the back (where a positive turn carries it). */
  const line = hipCentres[0]!
  const sideAngle = (positions: Float32Array, v: number): number => Math.atan2(-(positions[v * 3 + 2]! - line.z), -(positions[v * 3 + 1]! - line.y))
  const wrapped = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a))
  /** Vertex `v` about the hip `centre`, turned by its share (`twistShare`) of the twist (fading in from the hip joint's height to the crotch ring), into `point`. */
  const twistInto = (piece: NonNullable<typeof lower>, out: Float32Array, v: number, centre: THREE_NS.Vector3): void => {
    point.x = out[v * 3]! - centre.x
    point.y = out[v * 3 + 1]! - centre.y
    point.z = out[v * 3 + 2]! - centre.z
    const t = twistShare[0]! * smooth((piece.hipY - piece.rest[v * 3 + 1]!) / piece.drop)
    if (t > 0) {
      twistShare[1] = t
      turnPoint()
    }
  }
  /**
   * `point` turned by the share `t` (`twistShare[1]`) of `twist` from no turn: Quaternion.slerp from the identity and Vector3.applyQuaternion, written out (the same arithmetic in the same order). The
   * calls boxed `t` and the four components on every vertex.
   */
  const turnPoint = (): void => {
    const t = twistShare[1]!
    const x = unturned.x
    const y = unturned.y
    const z = unturned.z
    const w = unturned.w
    let qx = twist.x
    let qy = twist.y
    let qz = twist.z
    let qw = twist.w
    if (t !== 1) {
      let cosHalfTheta = w * qw + x * qx + y * qy + z * qz
      if (cosHalfTheta < 0) {
        qw = -qw
        qx = -qx
        qy = -qy
        qz = -qz
        cosHalfTheta = -cosHalfTheta
      }
      if (cosHalfTheta >= 1.0) {
        qw = w
        qx = x
        qy = y
        qz = z
      } else {
        const sqrSinHalfTheta = 1.0 - cosHalfTheta * cosHalfTheta
        if (sqrSinHalfTheta <= Number.EPSILON) {
          const a = 1 - t
          qw = a * w + t * qw
          qx = a * x + t * qx
          qy = a * y + t * qy
          qz = a * z + t * qz
          let l = Math.sqrt(qx * qx + qy * qy + qz * qz + qw * qw)
          if (l === 0) {
            qx = 0
            qy = 0
            qz = 0
            qw = 1
          } else {
            l = 1 / l
            qx = qx * l
            qy = qy * l
            qz = qz * l
            qw = qw * l
          }
        } else {
          const sinHalfTheta = Math.sqrt(sqrSinHalfTheta)
          const halfTheta = Math.atan2(sinHalfTheta, cosHalfTheta)
          const ratioA = Math.sin((1 - t) * halfTheta) / sinHalfTheta
          const ratioB = Math.sin(t * halfTheta) / sinHalfTheta
          qw = w * ratioA + qw * ratioB
          qx = x * ratioA + qx * ratioB
          qy = y * ratioA + qy * ratioB
          qz = z * ratioA + qz * ratioB
        }
      }
    }
    const vx = point.x
    const vy = point.y
    const vz = point.z
    const tx = 2 * (qy * vz - qz * vy)
    const ty = 2 * (qz * vx - qx * vz)
    const tz = 2 * (qx * vy - qy * vx)
    point.x = vx + qw * tx + qy * tz - qz * ty
    point.y = vy + qw * ty + qz * tx - qx * tz
    point.z = vz + qw * tz + qx * ty - qy * tx
  }
  /**
   * Math.hypot of two numbers, the same bits: V8's builtin (max of the absolute values, Kahan sum of the squares of each over the max, square root times the max), written out so the
   * optimiser inlines it. The builtin is a call that boxes its arguments and its result, three heap numbers per vertex per frame.
   */
  const hypot2 = (a: number, b: number): number => {
    const x = Math.abs(a)
    const y = Math.abs(b)
    if (Number.isNaN(x) || Number.isNaN(y)) return x === Infinity || y === Infinity ? Infinity : NaN
    const max = x > y ? x : y
    if (max === Infinity) return Infinity
    if (max === 0) return 0
    let sum = 0
    let compensation = 0
    const nx = x / max
    let summand = nx * nx - compensation
    let preliminary = sum + summand
    compensation = preliminary - sum - summand
    sum = preliminary
    const ny = y / max
    summand = ny * ny - compensation
    preliminary = sum + summand
    sum = preliminary
    return Math.sqrt(sum) * max
  }
  // The stages of the skinning are functions of their own: one function of all of them was past what the optimiser inlines into, and every call it kept (an angle, a share, a
  // hypotenuse) boxed its numbers, megabytes a frame.
  /** 1. flexion: each hip's twist about the pelvis's side axis, a line through both hip joints, so both hips fold the trunk about one line. */
  const flexStage = (piece: NonNullable<typeof lower>, out: Float32Array): void => {
    const { share, rigid } = piece
    const count = out.length / 3
    for (let h = 0; h < 2; h++) {
      turn.setFromRotationMatrix(relative[h]!)
      twist.set(turn.x, 0, 0, turn.w)
      if (twist.lengthSq() < 1e-12) twist.identity()
      else twist.normalize()
      residuals[h]!.copy(turn).multiply(inverse.copy(twist).invert())
      flexes[h] = 2 * Math.atan2(twist.x, twist.w)
    }
    for (let h = 0; h < 2; h++) {
      const ring = piece.crotchRings[h]!
      let low = 0
      let high = 0
      for (let k = 0; k < ring.length; k++) {
        const a = sideAngle(out, ring[k]!)
        low = Math.min(low, a)
        high = Math.max(high, a)
      }
      crotchSectors[h * 2] = low - RIGID_MARGIN
      crotchSectors[h * 2 + 1] = high + RIGID_MARGIN
    }
    const lowL = crotchSectors[0]!
    const highL = crotchSectors[1]!
    const lowR = crotchSectors[2]!
    const highR = crotchSectors[3]!
    // a vertex turns by its shares of the two hips' angles, and the sectors are its shares of each hip's (with both hips at one angle every vertex takes one map: nothing can pass
    // through anything)
    for (let v = 0; v < count; v++) {
      const sL = share[v * 2]!
      const sR = share[v * 2 + 1]!
      const theta = sL * flexes[0]! + sR * flexes[1]!
      if (Math.abs(theta) < 1e-9) continue
      const sign = Math.sign(theta)
      // the sector is the one of the hip(s) the vertex follows (the pelvis's share, which does not turn, has none)
      const followed = sL + sR
      const rigidTowards = (sign > 0 ? sL * highL + sR * highR : -(sL * lowL + sR * lowR)) / followed
      const rigidAway = (sign > 0 ? -(sL * lowL + sR * lowR) : sL * highL + sR * highR) / followed
      const towards = Math.min(Math.PI - rigidTowards, Math.max(FOLD_SECTOR, Math.abs(theta) / (1 - FOLD_KEEP)))
      const away = Math.min(Math.PI - rigidAway, FOLD_SECTOR)
      const dy = -(out[v * 3 + 1]! - line.y)
      const dz = -(out[v * 3 + 2]! - line.z)
      const radius = hypot2(dy, dz)
      if (rigid[v]) {
        folded[0] = sign * Math.atan2(dz, dy) + Math.abs(theta)
        folded[1] = 1
      } else {
        foldArgs[0] = sign * Math.atan2(dz, dy)
        foldArgs[1] = Math.abs(theta)
        foldArgs[2] = rigidTowards
        foldArgs[3] = rigidAway
        foldArgs[4] = towards
        foldArgs[5] = away
        fold()
      }
      out[v * 3 + 1] = line.y - radius * folded[1]! * Math.cos(sign * folded[0]!)
      out[v * 3 + 2] = line.z - radius * folded[1]! * Math.sin(sign * folded[0]!)
    }
  }
  /**
   * PR 0 experiment, step 4: contact against the other thigh's posed ring stack (the harness's volume), in place of the fixed midplane. A thigh vertex inside the other thigh's
   * rings deeper than the light-touch press goes out to that depth, along the ring's elliptic radius. Written out over the buffers (CLAUDE.md §15, as `shareSeamNormals` in
   * #875): the rings are a Float64Array made once, the two hip frames are read once a frame into `contactFrames`, and no call per vertex passes a number (`Math.hypot` is a
   * builtin the optimiser never inlines: it boxed its two arguments and its result for every thigh vertex in the rings' height, ~100 kB a frame).
   */
  const thighContact = (piece: NonNullable<typeof lower>, out: Float32Array): void => {
    const thighSide = piece.thighSide
    const rings = contactRings
    const last = contactRingCount - 1
    const e = contactFrames
    for (let v = 0; v < thighSide.length; v++) {
      const side = thighSide[v]!
      if (side === 0) continue
      // the other hip's frame: toHip at 0, hipFrame at 16 of each hip's 32
      const m = side > 0 ? 32 : 0
      const mirror = side > 0 ? -1 : 1
      const ox = out[v * 3]!
      const oy = out[v * 3 + 1]!
      const oz = out[v * 3 + 2]!
      const w0 = 1 / (e[m + 3]! * ox + e[m + 7]! * oy + e[m + 11]! * oz + e[m + 15]!)
      const px = (e[m]! * ox + e[m + 4]! * oy + e[m + 8]! * oz + e[m + 12]!) * w0
      const py = (e[m + 1]! * ox + e[m + 5]! * oy + e[m + 9]! * oz + e[m + 13]!) * w0
      const pz = (e[m + 2]! * ox + e[m + 6]! * oy + e[m + 10]! * oz + e[m + 14]!) * w0
      if (py < rings[0]! || py > rings[last * 5]!) continue
      let k = 0
      while (k < last - 1 && py > rings[(k + 1) * 5]!) k++
      const a = k * 5
      const b = a + 5
      const ay = rings[a]!
      const by = rings[b]!
      const t = by > ay ? (py - ay) / (by - ay) : 0
      const breadth = rings[a + 1]! + (rings[b + 1]! - rings[a + 1]!) * t
      const depth = rings[a + 2]! + (rings[b + 2]! - rings[a + 2]!) * t
      const cx = mirror * (rings[a + 3]! + (rings[b + 3]! - rings[a + 3]!) * t)
      const cz = rings[a + 4]! + (rings[b + 4]! - rings[a + 4]!) * t
      const dx = px - cx
      const dz = pz - cz
      const ux = dx / (breadth / 2)
      const uz = dz / (depth / 2)
      const u = Math.sqrt(ux * ux + uz * uz)
      const semi = (breadth < depth ? breadth : depth) / 2
      const deep = (1 - u) * semi
      if (u >= 1 || u < 1e-9) continue
      // 10 micrometres inside the press: the float32 position must not round past it. PR 0c (PR0C_HALF): the two thighs give way alike, each to half the overlap at most, so the
      // two pressed faces meet and never pass each other (a vertex left at the press depth inside the other thigh crossed the other's face, which is there too)
      const keep = PR0C_HALF ? Math.min(thighPress - CONTACT_EPSILON, deep / 2) : thighPress - CONTACT_EPSILON
      if (PR0C_HALF ? deep <= keep : deep <= thighPress) continue
      const scale = (1 - keep / semi) / u
      const qx = cx + dx * scale
      const qz = cz + dz * scale
      const n = m + 16
      const w1 = 1 / (e[n + 3]! * qx + e[n + 7]! * py + e[n + 11]! * qz + e[n + 15]!)
      out[v * 3] = (e[n]! * qx + e[n + 4]! * py + e[n + 8]! * qz + e[n + 12]!) * w1
      out[v * 3 + 1] = (e[n + 1]! * qx + e[n + 5]! * py + e[n + 9]! * qz + e[n + 13]!) * w1
      out[v * 3 + 2] = (e[n + 2]! * qx + e[n + 6]! * py + e[n + 10]! * qz + e[n + 14]!) * w1
    }
  }

  /**
   * 1b. where the two hips turn by different angles (the walk) the vertices of one column take different folds, and a thigh's vertex could pass the trunk's above it: up each column
   * from the crotch ring, a vertex keeps at least FOLD_KEEP of its rest angle's gap from the one below (the trunk is pushed ahead of the thigh, as skin is).
   */
  const columnStage = (piece: NonNullable<typeof lower>, out: Float32Array): void => {
    const rest = piece.rest
    const list = PR0 && !PR0_COLUMNS ? piece.chains : piece.columns
    for (let c = 0; c < list.length; c++) {
      const column = list[c]!
      for (let i = 1; i < column.length; i++) {
        const below = column[i - 1]!
        const v = column[i]!
        const gap = wrapped(sideAngle(rest, v) - sideAngle(rest, below))
        const need = FOLD_KEEP * Math.abs(gap)
        const posed = sideAngle(out, below) + wrapped(sideAngle(out, v) - sideAngle(out, below))
        if (need < 1e-9 || (posed - sideAngle(out, below)) * Math.sign(gap) >= need) continue
        const b = sideAngle(out, below) + Math.sign(gap) * need
        const radius = hypot2(out[v * 3 + 1]! - line.y, out[v * 3 + 2]! - line.z)
        out[v * 3 + 1] = line.y - radius * Math.cos(b)
        out[v * 3 + 2] = line.z - radius * Math.sin(b)
      }
    }
  }
  /** 2. the rest of hip `h`'s turn (abduction, the thigh's roll), about its own joint. */
  const hipStage = (piece: NonNullable<typeof lower>, out: Float32Array, h: number): void => {
    const { share, rigid } = piece
    const count = out.length / 3
    const matrix = relative[h]!
    const centre = hipCentres[h]!
    const axis = thighAxes[h]!
    turn.copy(residuals[h]!)
    moved.copy(centre).applyMatrix4(matrix).sub(centre)
    // swing-twist: the twist is the turn's part about the thigh's axis, the swing the rest (its axis across the thigh)
    const along = turn.x * axis.x + turn.y * axis.y + turn.z * axis.z
    twist.set(axis.x * along, axis.y * along, axis.z * along, turn.w)
    if (twist.lengthSq() < 1e-12) twist.identity()
    else twist.normalize()
    swing.copy(turn).multiply(inverse.copy(twist).invert())
    if (swing.w < 0) swing.set(-swing.x, -swing.y, -swing.z, -swing.w)
    const sine = Math.hypot(swing.x, swing.y, swing.z)
    const angle = 2 * Math.atan2(sine, swing.w)
    if (sine > 1e-9) swingAxis.set(swing.x / sine, swing.y / sine, swing.z / sine)
    else swingAxis.set(1, 0, 0).addScaledVector(axis, -axis.x).normalize()
    across.crossVectors(swingAxis, axis).normalize()
    // the rigid sector: every vertex of the crotch ring, twisted (a ring vertex takes all of its hip), with a margin
    let near = 0
    let far = 0
    const ring = piece.crotchRings[h]!
    for (let k = 0; k < ring.length; k++) {
      twistShare[0] = 1
      twistInto(piece, out, ring[k]!, centre)
      const a = Math.atan2(point.dot(across), point.dot(axis))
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
      twistShare[0] = s
      twistInto(piece, out, v, centre)
      const p = point
      const axial = p.dot(swingAxis)
      const x = p.dot(axis)
      const y = p.dot(across)
      const radius = hypot2(x, y)
      if (rigid[v]) {
        folded[0] = Math.atan2(y, x) + s * angle
        folded[1] = 1
      } else {
        foldArgs[0] = Math.atan2(y, x)
        foldArgs[1] = s * angle
        foldArgs[2] = rigidTowards
        foldArgs[3] = rigidAway
        foldArgs[4] = towards
        foldArgs[5] = away
        fold()
      }
      // the swing axis's part times its share, then the axis's and the across's (Vector3 multiplyScalar and addScaledVector, written out: the same sums in the same order)
      const onAxis = radius * folded[1]! * Math.cos(folded[0]!)
      const onAcross = radius * folded[1]! * Math.sin(folded[0]!)
      out[v * 3] = centre.x + (swingAxis.x * axial + axis.x * onAxis + across.x * onAcross) + moved.x * s
      out[v * 3 + 1] = centre.y + (swingAxis.y * axial + axis.y * onAxis + across.y * onAcross) + moved.y * s
      out[v * 3 + 2] = centre.z + (swingAxis.z * axial + axis.z * onAxis + across.z * onAcross) + moved.z * s
    }
  }
  /** 3. the waist: above the lumbosacral joint the skin goes over to the lumbar joint's motion, blended across the band either side of it. */
  const waistStage = (piece: NonNullable<typeof lower>, out: Float32Array, pelvisInverse: THREE_NS.Matrix4): void => {
    const rest = piece.rest
    const count = out.length / 3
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
  }
  const skinLower = (piece: NonNullable<typeof lower>): void => {
    const pelvis = at('pelvis')
    pelvis.updateMatrix()
    const pelvisInverse = scratch.copy(pelvis.matrix).invert()
    for (let h = 0; h < 2; h++) {
      const hip = at(HIPS[h]!)
      hip.updateMatrix()
      relative[h]!.copy(pelvisInverse).multiply(hip.matrix).multiply(hipRestInverse[h]!).multiply(pelvisRest)
    }
    const attribute = piece.mesh.geometry.getAttribute('position') as THREE_NS.BufferAttribute
    const out = attribute.array as Float32Array
    out.set(piece.rest)
    flexStage(piece, out)
    columnStage(piece, out)
    hipStage(piece, out, 0)
    hipStage(piece, out, 1)
    waistStage(piece, out, pelvisInverse)
    // 4. the contact plane: a thigh vertex never crosses the midplane (the two inner thighs meet there and press, in every frame)
    const thighSide = piece.thighSide
    if (PR0 && NOCONTACT) {
      // diagnosis only: neither the midplane nor the contact
    } else if (PR0) {
      // PR 0 experiment: contact against the other thigh's posed ring stack (the harness's volume), in place of the fixed midplane: a thigh vertex inside the other thigh's rings
      // deeper than the light-touch press goes out to that depth, along the ring's elliptic radius
      for (let h = 0; h < 2; h++) {
        hipFrames[h]!.copy(pelvisInverse).multiply(at(HIPS[h]!).matrix)
        toHips[h]!.copy(hipFrames[h]!).invert()
        contactFrames.set(toHips[h]!.elements, h * 32)
        contactFrames.set(hipFrames[h]!.elements, h * 32 + 16)
      }
      thighContact(piece, out)
    } else
    for (let v = 0; v < thighSide.length; v++) {
      const side = thighSide[v]!
      if (side !== 0 && side * out[v * 3]! < THIGH_CONTACT) out[v * 3] = side * THIGH_CONTACT
    }
    saddleStage(piece, out)
    // 5. a cap's copy of its ring's vertex goes where the ring's vertex went
    for (let k = 0; k < piece.copies.length; k += 2) {
      const copy = piece.copies[k]!
      const source = piece.copies[k + 1]!
      out[copy * 3] = out[source * 3]!
      out[copy * 3 + 1] = out[source * 3 + 1]!
      out[copy * 3 + 2] = out[source * 3 + 2]!
    }
    attribute.needsUpdate = true
    posedNormals(piece)
    posedBounds(piece, pelvisInverse)
  }

  // ---- PR 0b experiment (virilha-pr0b): treatments of the saddle strip on top of PR 0, each behind its own switch (PR0B=A|B|C|D, combinable, e.g. CA; PR0B_ITERS for C and D).
  // The strip: the vertices at the midline (|x| < SADDLE_WIDTH_OF_HIP x the hip's x) from the crotch up SADDLE_HEIGHT_OF_DROP hips-to-crotch drops, the rigid thigh left out.
  const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env
  const PR0B = PR0 ? (env?.PR0B ?? (globalThis as { __PR0B?: string }).__PR0B ?? '') : ''
  const PR0B_ITERS = Number(env?.PR0B_ITERS ?? (globalThis as { __PR0B_ITERS?: number }).__PR0B_ITERS ?? 4)
  const SADDLE_WIDTH_OF_HIP = Number(env?.PR0B_W ?? (globalThis as { __PR0B_W?: number }).__PR0B_W ?? 0.5)
  const PR0C_HB = Number(env?.PR0C_HB ?? (globalThis as { __PR0C_HB?: number }).__PR0C_HB ?? 0)
  const SADDLE_HEIGHT_OF_DROP = Number(env?.PR0B_H ?? (globalThis as { __PR0B_H?: number }).__PR0B_H ?? 0.6)
  const B_KEEP = 0.5
  const D_SIGMA = 0.35
  const D_STOP_COS = Math.cos((55 * Math.PI) / 180)
  const D_STEP = 5e-4
  const saddle = ((): { strip: Uint32Array; ringStart: Uint32Array; ring: Uint32Array; phi: Float64Array; triStart: Uint32Array; tris: Uint32Array; anchor: Int32Array; anchorNormal: Float64Array; anchorRest: Float64Array; iso: Float64Array } | undefined => {
    if (!lower || PR0B === '') return undefined
    const piece = lower
    const { rest, thighSide, rigid } = piece
    const count = rest.length / 3
    const W = SADDLE_WIDTH_OF_HIP * Math.abs(hipCentres[0]!.x)
    const H = SADDLE_HEIGHT_OF_DROP * piece.drop
    const inStrip = new Uint8Array(count)
    const strip: number[] = []
    // the caps' copies stay out (they follow their ring vertex)
    const isCopy = new Uint8Array(count)
    for (let k = 0; k < piece.copies.length; k += 2) isCopy[piece.copies[k]!] = 1
    for (let v = 0; v < count; v++) {
      const x = rest[v * 3]!
      const y = rest[v * 3 + 1]!
      if (rigid[v] || isCopy[v] || Math.abs(x) >= W || y < piece.crotchY - 1e-9 || y > piece.crotchY + H) continue
      inStrip[v] = 1
      strip.push(v)
    }
    // A: the strip follows both hips, blended by the signed distance to the midline (the pelvis's hold fades out towards the strip's bottom middle)
    if (PR0B.includes('A')) {
      const share = piece.share
      // PR 0c: with PR0C_HB > 0 the blend also reaches down the rigid thigh's inner side, fading out HB drops under the crotch ring, so the two crotch rings' inner vertices
      // (a few millimetres apart at the midline, each rigid with its own hip) no longer shear the strip's first rows across the hips' whole difference
      const HB = PR0C_HB * piece.drop
      const blended: number[] = []
      if (HB > 0) {
        for (let v = 0; v < count; v++) {
          const x = rest[v * 3]!
          const y = rest[v * 3 + 1]!
          if (isCopy[v] || Math.abs(x) >= W || y > piece.crotchY + H || y < piece.crotchY - HB) continue
          if (!inStrip[v] && !(rigid[v] && thighSide[v] !== 0)) continue
          blended.push(v)
        }
      } else blended.push(...strip)
      for (const v of blended) {
        const x = rest[v * 3]!
        const y = rest[v * 3 + 1]!
        const g = (1 - smooth(Math.abs(x) / W)) * (1 - smooth(y >= piece.crotchY ? (y - piece.crotchY) / H : (piece.crotchY - y) / HB))
        const left = smooth((x / W + 1) / 2)
        share[v * 2] = (1 - g) * share[v * 2]! + g * left
        share[v * 2 + 1] = (1 - g) * share[v * 2 + 1]! + g * (1 - left)
      }
    }
    // one-ring neighbours and incident triangles of the strip's vertices, and the mean value coordinates of each in its rest tangent plane (Hormann and Floater 2006, as Vaillant 2013 eq. 5)
    const index = piece.mesh.geometry.getIndex()!
    const trisOf = new Map<number, number[]>()
    for (let t = 0; t < index.count; t += 3) for (let k = 0; k < 3; k++) {
      const v = index.getX(t + k)
      if (inStrip[v]) {
        const list = trisOf.get(v) ?? []
        list.push(index.getX(t), index.getX(t + 1), index.getX(t + 2))
        trisOf.set(v, list)
      }
    }
    const P = (v: number): THREE_NS.Vector3 => new THREE.Vector3(rest[v * 3]!, rest[v * 3 + 1]!, rest[v * 3 + 2]!)
    const ringStart: number[] = [0]
    const ring: number[] = []
    const phi: number[] = []
    const triStart: number[] = [0]
    const tris: number[] = []
    for (const v of strip) {
      const list = trisOf.get(v) ?? []
      const c = P(v)
      const n = new THREE.Vector3()
      for (let i = 0; i < list.length; i += 3) n.add(P(list[i + 1]!).sub(P(list[i]!)).cross(P(list[i + 2]!).sub(P(list[i]!))))
      n.normalize()
      const proj = (p: THREE_NS.Vector3): THREE_NS.Vector3 => p.sub(c).projectOnPlane(n)
      const weight = new Map<number, number>()
      for (let i = 0; i < list.length; i += 3) {
        const k = [list[i]!, list[i + 1]!, list[i + 2]!].indexOf(v)
        const p = list[i + ((k + 1) % 3)]!
        const q = list[i + ((k + 2) % 3)]!
        const a = proj(P(p))
        const b = proj(P(q))
        const alpha = a.angleTo(b)
        const tanHalf = Math.tan(alpha / 2)
        weight.set(p, (weight.get(p) ?? 0) + tanHalf / Math.max(a.length(), 1e-9))
        weight.set(q, (weight.get(q) ?? 0) + tanHalf / Math.max(b.length(), 1e-9))
        tris.push(list[i]!, list[i + 1]!, list[i + 2]!)
      }
      const sum = [...weight.values()].reduce((s, w) => s + w, 0)
      for (const [p, w] of weight) {
        ring.push(p)
        phi.push(sum > 0 ? w / sum : 0)
      }
      ringStart.push(ring.length)
      triStart.push(tris.length)
    }
    // B: each junction vertex of the strip keeps on the outer side of the plane through its nearest saddle vertex (midline, no thigh side), along that vertex's rest normal
    const normals = piece.mesh.geometry.getAttribute('normal')
    const saddleVs = strip.filter((v) => thighSide[v] === 0)
    const anchor = new Int32Array(strip.length).fill(-1)
    const anchorNormal = new Float64Array(strip.length * 3)
    const anchorRest = new Float64Array(strip.length)
    strip.forEach((v, i) => {
      if (thighSide[v] === 0 || saddleVs.length === 0) return
      let best = -1
      let bestD = Infinity
      for (const s of saddleVs) {
        const d = P(s).distanceTo(P(v))
        if (d < bestD) {
          bestD = d
          best = s
        }
      }
      const n = new THREE.Vector3(normals.getX(best), normals.getY(best), normals.getZ(best)).normalize()
      const d0 = n.dot(P(v).sub(P(best)))
      if (d0 <= 1e-6) return
      anchor[i] = best
      anchorNormal.set([n.x, n.y, n.z], i * 3)
      anchorRest[i] = d0
    })
    return { strip: Uint32Array.from(strip), ringStart: Uint32Array.from(ringStart), ring: Uint32Array.from(ring), phi: Float64Array.from(phi), triStart: Uint32Array.from(triStart), tris: Uint32Array.from(tris), anchor, anchorNormal, anchorRest, iso: new Float64Array(strip.length) }
  })()
  /** The current normal of strip vertex `i` (the sum of its triangles' unnormalised normals), into `stripNormal`. */
  const stripNormal = new Float64Array(3)
  const normalOfStrip = (s: NonNullable<typeof saddle>, out: Float32Array, i: number): void => {
    let nx = 0
    let ny = 0
    let nz = 0
    for (let t = s.triStart[i]!; t < s.triStart[i + 1]!; t += 3) {
      const a = s.tris[t]! * 3
      const b = s.tris[t + 1]! * 3
      const c = s.tris[t + 2]! * 3
      const ux = out[b]! - out[a]!
      const uy = out[b + 1]! - out[a + 1]!
      const uz = out[b + 2]! - out[a + 2]!
      const wx = out[c]! - out[a]!
      const wy = out[c + 1]! - out[a + 1]!
      const wz = out[c + 2]! - out[a + 2]!
      nx += uy * wz - uz * wy
      ny += uz * wx - ux * wz
      nz += ux * wy - uy * wx
    }
    const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1
    stripNormal[0] = nx / l
    stripNormal[1] = ny / l
    stripNormal[2] = nz / l
  }
  /** C: one Gauss-Seidel sweep of tangential relaxation (Vaillant 2013 eq. 5, mu = `mu`, or each vertex's own `muOf` when given): each strip vertex to the mean value combination of its one ring projected on its tangent plane. */
  const relaxSweep = (s: NonNullable<typeof saddle>, out: Float32Array, mu: number, muOf: Float64Array | undefined): void => {
    for (let i = 0; i < s.strip.length; i++) {
      const v = s.strip[i]! * 3
      normalOfStrip(s, out, i)
      const nx = stripNormal[0]!
      const ny = stripNormal[1]!
      const nz = stripNormal[2]!
      let cx = 0
      let cy = 0
      let cz = 0
      for (let j = s.ringStart[i]!; j < s.ringStart[i + 1]!; j++) {
        const p = s.ring[j]! * 3
        const w = s.phi[j]!
        const dx = out[p]! - out[v]!
        const dy = out[p + 1]! - out[v + 1]!
        const dz = out[p + 2]! - out[v + 2]!
        const along = dx * nx + dy * ny + dz * nz
        cx += w * (dx - along * nx)
        cy += w * (dy - along * ny)
        cz += w * (dz - along * nz)
      }
      const m = muOf ? muOf[i]! : mu
      out[v] = out[v]! + m * cx
      out[v + 1] = out[v + 1]! + m * cy
      out[v + 2] = out[v + 2]! + m * cz
    }
  }
  /** B: the junction's strip vertices out of the saddle's half-space, along the saddle vertex's normal, to B_KEEP of their rest offset. */
  const saddleContact = (s: NonNullable<typeof saddle>, out: Float32Array): void => {
    for (let i = 0; i < s.strip.length; i++) {
      const a = s.anchor[i]!
      if (a < 0) continue
      const v = s.strip[i]! * 3
      const nx = s.anchorNormal[i * 3]!
      const ny = s.anchorNormal[i * 3 + 1]!
      const nz = s.anchorNormal[i * 3 + 2]!
      const d = (out[v]! - out[a * 3]!) * nx + (out[v + 1]! - out[a * 3 + 1]!) * ny + (out[v + 2]! - out[a * 3 + 2]!) * nz
      const need = B_KEEP * s.anchorRest[i]!
      if (d >= need) continue
      out[v] = out[v]! + (need - d) * nx
      out[v + 1] = out[v + 1]! + (need - d) * ny
      out[v + 2] = out[v + 2]! + (need - d) * nz
    }
  }
  // D: the composed field (Vaillant 2013 §4): per bone a signed distance to its ring stack (the elliptic radius, as the contact's), capped at its open ends, remapped by t_r (eq. 2, r
  // the farthest semi-axis) to [0, 1] with 0.5 on the surface, composed by union (max). Bones: the pelvis (trunk rings, open below the split) and each thigh (its rings in its hip's frame).
  const fieldOut = new Float64Array(1)
  const fieldPoint = new Float64Array(3)
  const pelvisR = lower ? Math.max(...lower.trunkRings.map((r) => Math.max(r.breadth, r.depth) / 2)) : 1
  const thighR = lower ? Math.max(...lower.thighRings.map((r) => Math.max(r.breadth, r.depth) / 2)) : 1
  const remap = (d: number, r: number): number => {
    if (d <= -r) return 1
    if (d >= r) return 0
    const t = d / r
    return (-3 / 16) * t ** 5 + (5 / 8) * t ** 3 - (15 / 16) * t + 0.5
  }
  /** Signed distance to ring stack `rings` at (x, y, z) (centres mirrored by `mirror`), capped below `low` and above `high`, into fieldOut. */
  const ringDistance = (rings: readonly Ring[], mirror: number, x: number, y: number, z: number, low: number, high: number): void => {
    const yy = Math.min(Math.max(y, rings[0]!.y), rings[rings.length - 1]!.y)
    let k = 0
    while (k < rings.length - 2 && yy > rings[k + 1]!.y) k++
    const a = rings[k]!
    const b = rings[k + 1]!
    const t = b.y > a.y ? (yy - a.y) / (b.y - a.y) : 0
    const half = (a.breadth + (b.breadth - a.breadth) * t) / 2
    const deep = (a.depth + (b.depth - a.depth) * t) / 2
    const cx = mirror * ((a.cx ?? 0) + ((b.cx ?? 0) - (a.cx ?? 0)) * t)
    const cz = (a.cz ?? 0) + ((b.cz ?? 0) - (a.cz ?? 0)) * t
    const u = Math.sqrt(((x - cx) / half) ** 2 + ((z - cz) / deep) ** 2)
    fieldOut[0] = Math.max((u - 1) * Math.min(half, deep), low - y, y - high)
  }
  const fieldAt = (piece: NonNullable<typeof lower>): number => {
    const x = fieldPoint[0]!
    const y = fieldPoint[1]!
    const z = fieldPoint[2]!
    const tr = piece.trunkRings
    ringDistance(tr, 1, x, y, z, piece.splitY, tr[tr.length - 1]!.y)
    let f = remap(fieldOut[0]!, pelvisR)
    const rings = piece.thighRings
    for (let h = 0; h < 2; h++) {
      const e = toHips[h]!.elements
      const hx = e[0]! * x + e[4]! * y + e[8]! * z + e[12]!
      const hy = e[1]! * x + e[5]! * y + e[9]! * z + e[13]!
      const hz = e[2]! * x + e[6]! * y + e[10]! * z + e[14]!
      ringDistance(rings, h === 0 ? 1 : -1, hx, hy, hz, rings[0]!.y, rings[rings.length - 1]!.y)
      f = Math.max(f, remap(fieldOut[0]!, thighR))
    }
    return f
  }
  const gradient = new Float64Array(4)
  /** The field and its gradient (central differences) at (x, y, z), into `gradient` (gx, gy, gz, f). */
  const fieldGradient = (piece: NonNullable<typeof lower>, x: number, y: number, z: number): void => {
    fieldPoint[0] = x
    fieldPoint[1] = y
    fieldPoint[2] = z
    gradient[3] = fieldAt(piece)
    for (let k = 0; k < 3; k++) {
      fieldPoint[k] = (k === 0 ? x : k === 1 ? y : z) + D_STEP
      const up = fieldAt(piece)
      fieldPoint[k] = (k === 0 ? x : k === 1 ? y : z) - D_STEP
      const down = fieldAt(piece)
      fieldPoint[k] = k === 0 ? x : k === 1 ? y : z
      gradient[k] = (up - down) / (2 * D_STEP)
    }
  }
  const stopped = saddle ? new Uint8Array(saddle.strip.length) : new Uint8Array(0)
  const muOf = saddle ? new Float64Array(saddle.strip.length) : new Float64Array(0)
  const lastGradient = saddle ? new Float64Array(saddle.strip.length * 3) : new Float64Array(0)
  /** D: one Newton step of each strip vertex towards its rest field value (eq. 4, sigma 0.35), stopping a vertex for the frame where the gradient turns by more than 55 degrees (contact). */
  const projectStep = (piece: NonNullable<typeof lower>, s: NonNullable<typeof saddle>, out: Float32Array, first: boolean): void => {
    for (let i = 0; i < s.strip.length; i++) {
      if (stopped[i]) continue
      const v = s.strip[i]! * 3
      fieldGradient(piece, out[v]!, out[v + 1]!, out[v + 2]!)
      const gx = gradient[0]!
      const gy = gradient[1]!
      const gz = gradient[2]!
      const g2 = gx * gx + gy * gy + gz * gz
      if (g2 < 1e-12) continue
      if (!first) {
        const lx = lastGradient[i * 3]!
        const ly = lastGradient[i * 3 + 1]!
        const lz = lastGradient[i * 3 + 2]!
        const cos = (gx * lx + gy * ly + gz * lz) / Math.sqrt(g2 * (lx * lx + ly * ly + lz * lz) || 1)
        if (cos < D_STOP_COS) {
          stopped[i] = 1
          continue
        }
      }
      lastGradient[i * 3] = gx
      lastGradient[i * 3 + 1] = gy
      lastGradient[i * 3 + 2] = gz
      const step = (D_SIGMA * (s.iso[i]! - gradient[3]!)) / g2
      out[v] = out[v]! + step * gx
      out[v + 1] = out[v + 1]! + step * gy
      out[v + 2] = out[v + 2]! + step * gz
      // the relaxation's mu (eq. 6), from how far the vertex still is from its value
      const off = Math.abs(gradient[3]! - s.iso[i]!)
      muOf[i] = Math.max(0, 1 - (off - 1) ** 4)
    }
  }
  if (saddle && lower && PR0B.includes('D')) {
    // the rest field values: the rest pose's hips (the hip node's rest frame, relative to the pelvis's)
    for (let h = 0; h < 2; h++) toHips[h]!.copy(pelvisRest).invert().multiply(restOf(HIPS[h]!)).invert()
    for (let i = 0; i < saddle.strip.length; i++) {
      const v = saddle.strip[i]!
      fieldPoint[0] = lower.rest[v * 3]!
      fieldPoint[1] = lower.rest[v * 3 + 1]!
      fieldPoint[2] = lower.rest[v * 3 + 2]!
      saddle.iso[i] = fieldAt(lower)
    }
  }
  /** The PR 0b passes, after the contact (step 4): B, then D (projection steps interleaved with relaxation, as Vaillant 2013 §5), then C. */
  const saddleStage = (piece: NonNullable<typeof lower>, out: Float32Array): void => {
    if (!saddle) return
    if (PR0B.includes('B')) saddleContact(saddle, out)
    if (PR0B.includes('D')) {
      stopped.fill(0)
      muOf.fill(0)
      for (let k = 0; k < PR0B_ITERS; k++) {
        projectStep(piece, saddle, out, k === 0)
        if (k % 2 === 1) relaxSweep(saddle, out, 0, muOf)
      }
    }
    if (PR0B.includes('C')) for (let k = 0; k < PR0B_ITERS; k++) relaxSweep(saddle, out, 1, undefined)
  }

  /**
   * The normals of the posed lower trunk, recomputed only where the pose changes them. A vertex the skinning never moves (no hip share, below the lumbar band, no thigh side, in
   * no column, not on the seam) keeps its rest position; its normal changes only if one of its triangles holds a vertex that moves. So the vertices that can move (`moving`) and
   * every vertex of a triangle that holds one (`affected`) are found once, with the triangles around them (`around`, in the index's order); each frame those vertices are zeroed,
   * the triangles' unnormalised normals summed into them and the sums normalised, exactly as `BufferGeometry.computeVertexNormals` does (same order, same arithmetic: the same bits),
   * and every other normal stays the one computed at rest. A body at rest walks about a third of the piece (the knees' rings and the trunk's bottom half below the lumbar band stay).
   */
  const normalWork = ((): { affected: Uint32Array; around: Uint32Array } | undefined => {
    if (!lower) return undefined
    const piece = lower
    const { rest, share, thighSide } = piece
    const count = rest.length / 3
    const moving = new Uint8Array(count)
    for (let v = 0; v < count; v++) {
      const w = smooth((rest[v * 3 + 1]! - (piece.lumbarY - piece.lumbarBand)) / (2 * piece.lumbarBand))
      if (share[v * 2]! !== 0 || share[v * 2 + 1]! !== 0 || w !== 0 || thighSide[v]! !== 0 || v < piece.seam) moving[v] = 1
    }
    for (const column of piece.columns) for (const v of column) moving[v] = 1
    if (saddle) for (const v of saddle.strip) moving[v] = 1
    for (let k = 0; k < piece.copies.length; k += 2) if (moving[piece.copies[k + 1]!]) moving[piece.copies[k]!] = 1
    const index = piece.mesh.geometry.getIndex()!
    const isAffected = new Uint8Array(count)
    for (let t = 0; t < index.count; t += 3) {
      const a = index.getX(t)
      const b = index.getX(t + 1)
      const c = index.getX(t + 2)
      if (moving[a] || moving[b] || moving[c]) isAffected[a] = isAffected[b] = isAffected[c] = 1
    }
    const around: number[] = []
    for (let t = 0; t < index.count; t += 3) if (isAffected[index.getX(t)] || isAffected[index.getX(t + 1)] || isAffected[index.getX(t + 2)]) around.push(index.getX(t), index.getX(t + 1), index.getX(t + 2))
    const affected: number[] = []
    for (let v = 0; v < count; v++) if (isAffected[v]) affected.push(v)
    return { affected: Uint32Array.from(affected), around: Uint32Array.from(around) }
  })()
  const affectedMask = lower ? new Uint8Array(lower.rest.length / 3) : new Uint8Array(0)
  if (normalWork) for (let i = 0; i < normalWork.affected.length; i++) affectedMask[normalWork.affected[i]!] = 1
  const posedNormals = (piece: NonNullable<typeof lower>): void => {
    const { affected, around } = normalWork!
    const attribute = piece.mesh.geometry.getAttribute('normal') as THREE_NS.BufferAttribute
    const n = attribute.array as Float32Array
    const p = (piece.mesh.geometry.getAttribute('position') as THREE_NS.BufferAttribute).array as Float32Array
    for (let i = 0; i < affected.length; i++) {
      const v = affected[i]! * 3
      n[v] = 0
      n[v + 1] = 0
      n[v + 2] = 0
    }
    for (let t = 0; t < around.length; t += 3) {
      const a = around[t]!
      const b = around[t + 1]!
      const c = around[t + 2]!
      // cb x ab, as Vector3.cross
      const cbx = p[c * 3]! - p[b * 3]!
      const cby = p[c * 3 + 1]! - p[b * 3 + 1]!
      const cbz = p[c * 3 + 2]! - p[b * 3 + 2]!
      const abx = p[a * 3]! - p[b * 3]!
      const aby = p[a * 3 + 1]! - p[b * 3 + 1]!
      const abz = p[a * 3 + 2]! - p[b * 3 + 2]!
      const x = cby * abz - cbz * aby
      const y = cbz * abx - cbx * abz
      const z = cbx * aby - cby * abx
      if (affectedMask[a]) {
        n[a * 3] = n[a * 3]! + x
        n[a * 3 + 1] = n[a * 3 + 1]! + y
        n[a * 3 + 2] = n[a * 3 + 2]! + z
      }
      if (affectedMask[b]) {
        n[b * 3] = n[b * 3]! + x
        n[b * 3 + 1] = n[b * 3 + 1]! + y
        n[b * 3 + 2] = n[b * 3 + 2]! + z
      }
      if (affectedMask[c]) {
        n[c * 3] = n[c * 3]! + x
        n[c * 3 + 1] = n[c * 3 + 1]! + y
        n[c * 3 + 2] = n[c * 3 + 2]! + z
      }
    }
    for (let i = 0; i < affected.length; i++) {
      const v = affected[i]! * 3
      // as Vector3.normalize: times 1 / (length || 1)
      const scale = 1 / (Math.sqrt(n[v]! * n[v]! + n[v + 1]! * n[v + 1]! + n[v + 2]! * n[v + 2]!) || 1)
      n[v] = n[v]! * scale
      n[v + 1] = n[v + 1]! * scale
      n[v + 2] = n[v + 2]! * scale
    }
    attribute.needsUpdate = true
  }

  /**
   * The posed piece's bounds from the skeleton, not from its vertices: the box of the joints the skin follows (the pelvis, the lumbar and thoracic joints, both hips and knees, in the
   * pelvis node's frame) grown by `reach`, the farthest any rest vertex lies from the nearest of those joints, times the fold's bulge, with a margin. The skinning keeps a vertex's
   * distance from the joint it turns about (the hip turns the thigh rigidly, the fold only pushes out by FOLD_BULGE, the waist goes over to the lumbar and thoracic joints), so the box
   * holds every vertex in every pose; tests/mannequin-posed-normals.test.ts checks it over the demo sequences. Seven joints a frame instead of every vertex twice.
   */
  const BOUND_JOINTS = ['pelvis', 'lumbar', 'thoracic', 'hipL', 'hipR', 'kneeL', 'kneeR'] as const
  const boundReach = ((): number => {
    if (!lower) return 0
    const rest = lower.rest
    const p = index.get('pelvis')!
    const joints = BOUND_JOINTS.map((id) => {
      const k = index.get(id)!
      return [reference[k * 3]! - reference[p * 3]!, reference[k * 3 + 1]! - reference[p * 3 + 1]!, reference[k * 3 + 2]! - reference[p * 3 + 2]!] as const
    })
    let reach = 0
    for (let v = 0; v < rest.length / 3; v++) {
      let nearest = Infinity
      for (const [x, y, z] of joints) nearest = Math.min(nearest, Math.hypot(rest[v * 3]! - x, rest[v * 3 + 1]! - y, rest[v * 3 + 2]! - z))
      reach = Math.max(reach, nearest)
    }
    return reach * (1 + FOLD_BULGE) + BOUND_MARGIN
  })()
  if (lower) {
    lower.mesh.geometry.boundingBox = new THREE.Box3()
    lower.mesh.geometry.boundingSphere = new THREE.Sphere()
  }
  const posedBounds = (piece: NonNullable<typeof lower>, pelvisInverse: THREE_NS.Matrix4): void => {
    const box = piece.mesh.geometry.boundingBox!
    box.makeEmpty()
    for (let j = 0; j < BOUND_JOINTS.length; j++) box.expandByPoint(point.copy(at(BOUND_JOINTS[j]!).position).applyMatrix4(pelvisInverse))
    box.expandByScalar(boundReach)
    box.getBoundingSphere(piece.mesh.geometry.boundingSphere!)
  }

  /**
   * The seam between the lower trunk and the thoracic piece is one ring of vertices (the lower trunk's top ring is the thoracic piece's bottom ring), and each piece smooths its normals
   * over its own triangles only: each saw one side of the surface at the ring, the two normals differed and the waist read as a line. Both pieces take the one normal of the joined surface
   * there, the mean of the two one-sided ones, in the world of the frame (the two nodes turn differently when the trunk bends).
   */
  const seamRest: Float32Array | undefined = thoracicSkin && lower ? Float32Array.from((thoracicSkin.geometry.getAttribute('normal') as THREE_NS.BufferAttribute).array.slice(0, lower.seam * 3)) : undefined
  const lowerBack = new THREE.Quaternion()
  const upperBack = new THREE.Quaternion()
  const seamA = new THREE.Vector3()
  const seamB = new THREE.Vector3()
  const shareSeamNormals = (): void => {
    if (!lower || !thoracicSkin || !seamRest) return
    const lowerNormals = lower.mesh.geometry.getAttribute('normal') as THREE_NS.BufferAttribute
    const upperNormals = thoracicSkin.geometry.getAttribute('normal') as THREE_NS.BufferAttribute
    const lowerTurn = at('pelvis').quaternion
    const upperTurn = at('thoracic').quaternion
    lowerBack.copy(lowerTurn).invert()
    upperBack.copy(upperTurn).invert()
    const a = seamA
    const b = seamB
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
  const nodeOf = defs.map((def) => nodes.get(def.id)!)

  return {
    root,
    nodes,
    layers,
    footWidth,
    get hairAnchors() {
      return anchors
    },
    apply(posed) {
      // read straight from the posed arrays: passing each number to set() boxed it whenever the call was not inlined
      for (let i = 0; i < count; i++) {
        const node = nodeOf[i]!
        node.position.fromArray(posed.position, i * 3)
        node.quaternion.fromArray(posed.orientation, i * 4)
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
