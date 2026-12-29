import { skeleton as pure } from '@adatechnology/game-characters'
import { WARM_UP_PROBES_KEY } from '@adatechnology/game-contracts'
import { discardObject3D } from '@adatechnology/game-shapes-three'

import type { THREE_NS, Three } from '../three'
import { chestZone, quarterOutline, reach, shapeChest } from './chest'
import { PUPIL, createFace } from './head'
import type { HairAnchor } from './head'
import { createAnatomyLevels, restSkinOf } from './anatomy'
import type { LowerFold } from './anatomy/fold'
import { BODY_LEVELS, TRANSLUCENT_LEVEL, XRAY_LEVEL } from './bones'
import { HAIR_STYLES, hairGeometry } from './hair'
import { createHairGravity } from './hair-gravity'
import type { HairGravity, HairHang } from './hair-gravity'
import type { HairStyle } from './hair'
import { applyAreolaPigment } from './areola'
import { createSoftTissueMotion } from './soft-tissue'
import { MANNEQUIN_COLORS, createKit } from './kit'
import type { MannequinColors, V3 } from './kit'
import { LAYER_COLORS, NO_LAYERS, createReadingLayers } from './layers'
import type { ReadingLayers, ReadingLayersHandle } from './layers'
import { RING_SEGMENTS, monotone, naturalSpline, ringPoint, samplesBetween, smooth } from './loft'
import { pressThighs, shareGroin, thighContactOf } from './groin'
import type { ThighContact } from './groin'
import type { Ring } from './loft'
import { pelvicAnatomy } from './pelvic-anatomy'
import { CHEST_PROFILES, PROFILES_BY_SEX, profileForBody } from './chest-profiles'
import type { ChestProfile } from './chest-profiles'
import { lowerTrunk, midlineHeldAt } from './pelvis'
import { readTrunkProfile, trunkProfileOf } from './trunk-profile'
import { createBlinker } from './blink'
import { dressMannequin } from './clothes'
import type { MannequinClothes } from './clothes'
import { createJointSkins } from './joint-skin'
import type { JointCover } from './joint-skin'
import { createBodyShadow } from './body-shadow'
import { createMannequinShot } from './shot-ray'
import type { MannequinShot } from './shot-ray'
import { createMannequinFractures } from './fractures'
import type { MannequinFractures } from './fractures'
import { createMannequinOrgans } from './organ-shots'
import type { MannequinOrgans } from './organ-shots'
import { createBulletHoles } from './wounds-shader'
import type { MannequinBulletHoles } from './wounds-shader'

export { HAIR_STYLES, MANNEQUIN_COLORS }
export type { HairAnchor, HairStyle, MannequinColors }

export type MannequinOptions = {
  /** The three.js namespace (the package never imports three itself). */
  readonly THREE: Three
  readonly colors?: Partial<MannequinColors>
  readonly hair?: HairStyle
  /** Clothes painted on the skin (default none). */
  readonly clothes?: MannequinClothes
  /** Skin (or the cloth on it) over the joints instead of the balls and pins of the test body (joint-skin.ts). Default: the hardware in view. */
  readonly coverJoints?: JointCover
  readonly chestProfile?: ChestProfile | 'auto'
  readonly chestSpacing?: number
  /** Lower curve of the lifted chest profile, from 0 to 3. Defaults to 1. */
  readonly chestLowerCurve?: number
  readonly showIntimateParts?: boolean
  readonly gluteVolume?: number
  readonly chestVolume?: number
  readonly chestMotion?: number
  readonly layers?: Partial<ReadingLayers>
  /** The body throws a shadow (`body-shadow.ts`: one draw of the shadow map). Off by default: a sheet of the catalogue, or a crowd with its own, has no use for it. */
  readonly shadow?: boolean
  /** Points kept by each hand and foot trail (default 90). */
  readonly trailLength?: number
  /**
   * The body's own blinks (`blink.ts`), laid over the lids asked for by `setEyelids` (the more closed wins): on by default, on the page's clock, each body its own schedule.
   * `false` leaves the lids to `setEyelids` alone (a still print); `clock` (seconds) and `seed` make it repeatable.
   */
  readonly blink?: false | { readonly clock?: () => number; readonly seed?: number }
}

export type Mannequin = {
  readonly root: THREE_NS.Group
  /** One node per joint of the skeleton, by joint id: the node IS the joint (same name, same position). */
  readonly nodes: ReadonlyMap<string, THREE_NS.Object3D>
  readonly hairAnchors: readonly HairAnchor[]
  readonly layers: ReadingLayersHandle
  /** Copies the pose into the mannequin. Pass frame time in seconds for secondary motion inferred from the pose.
   * Zero resets that motion when seeking; null draws the same frame again (a pose corrected after it was drawn), the motion kept. */
  apply(posed: pure.PosedSkeleton, inhale?: number, bounce?: number, sway?: number, frameSeconds?: number | null): void
  /** Eyelids, 0 open to 1 closed. */
  setEyelids(closed: number): void
  setHair(style: HairStyle): void
  setLayers(flags: Partial<ReadingLayers>): void
  /** The level of the body drawn (`BODY_LEVELS`): skeleton, muscles, organs, the three combined, and the complete mannequin; `muscles` lays the muscles over the organs. The anatomy is loaded and built the first time a level shows it. */
  setLevel(id: string, layers?: { readonly muscles?: boolean; readonly intimateParts?: boolean }): void
  readonly level: string
  /** Resolves when what the current level shows is built (the anatomy asset loads on first use). */
  levelReady(): Promise<void>
  /** The organs' depth of breath, 0 breathed out to 1 a full quiet breath in (the diaphragm's dome down, the lungs' bases with it): ready, not animated. */
  setBreath(depth: number): void
  /** The foot breadth the body was drawn with, metres (the foot measure). */
  readonly footWidth: number
  /** A bullet's ray against the drawn skin in the current pose: entry, exit and skin anchors (shot-ray.ts). */
  readonly shot: MannequinShot
  /** Bullet holes drawn by the shader on the skin, at the anchors `shot` gives; nothing is patched until the first one (wounds-shader.ts). */
  readonly holes: MannequinBulletHoles
  /** The bones of the limbs a bullet breaks, and the open fractures drawn on them (fractures.ts). */
  readonly fractures: MannequinFractures
  /** The organs a round goes through, once they are `ready` (organ-shots.ts). */
  readonly organs: MannequinOrgans
  dispose(): void
}

/**
 * Ratios of the drawing, not anatomy: how far a joint ball stands off the piece that leaves it (as a fraction of its radius), how big the core of a spine joint is and how
 * wide the gap that lets it bend, how finger and toe widths share the hand and the foot. Everything else (lengths, widths, sections, positions,
 * axes) comes from the skeleton and its measures.
 */
const GAP = pure.JOINT_GAP_OF_RADIUS
const SPINE_GAP = 0.02
const SPINE_CORE_OVERLAP = 3
const FINGER_OF_BREADTH = 0.95
const THUMB_OF_BREADTH = 0.96
const SUB = 3
/** Rings of the upper arm's dome over the humeral head, from its apex (a point) down to the joint's level. */
const SHOULDER_DOME_STEPS = 8
/**
 * The fold of the lower trunk's skinning (see skinLower): the margin of the rigid sector beyond the crotch ring and the width of the sectors either side of it, radians (the
 * compressed one widens with the swing so it keeps at least `FOLD_KEEP` of its angle), and how far the compressed wedge is pushed out from the axis per share of angle lost.
 */
const RIGID_MARGIN = 0.05
const FOLD_SECTOR = 1.8
const FOLD_KEEP = 0.2
const FOLD_BULGE = 0.2
/** What the groin's sector keeps of its angle when the thigh comes up to the belly: less than FOLD_KEEP, because the belly over it stays out of the sector (`bellyAngle`) and only the groin's skin folds. */
const FLEX_KEEP = 0.05
/**
 * How far the bent waist has to bring the belly's front down, as a share of the lumbar joint's height over the hips, for it to lie over the iliac spine: from there on the belly covers the
 * spine and the groin folds as it does under any other skin (`bare`). The crouch brings it down 0.28 of that height (the spine shows); touching the toes, 0.7.
 */
const BELLY_OVER_SPINE = 0.55
/**
 * Over the crotch ring, the share of the hips-to-crotch drop by which the skin the flexion slides over the pelvis passes wholly outside it (`overTrunkOf`). The skin that lies on the anterior
 * iliac spine with the hip at 100 degrees rests a third of the drop over the ring (the average man and the child). A longer ramp leaves the external oblique out in the crease of the crouch
 * (tests/anatomy-muscles.test.ts); a shorter one folds the groin tighter than the crouch and the kicks do (tests/mannequin-strike-skin.test.ts).
 */
const OVER_TRUNK_BY = 0.46
/** Vertices around a thigh ring of the lower trunk (whose trunk rings have one and a half times as many). */
const THIGH_SEGMENTS = 48
/** The lumbar joint takes the skin over the lumbosacral joint across this many spine gaps either side of it (the waist bends with the lumbar spine, smoothly). */
const LUMBAR_BLEND_GAPS = 3
/** Between the lumbosacral joint and the top of the lower trunk's piece, where (a share of the way up) the hip's fold has died out and the skin is the lumbar joint's alone. */
const FOLD_RELEASE_FROM = 0.3
/** Margin on the lower trunk's bounds from the skeleton (metres): the blend of the waist between two joints' motions is not a rotation about either. */
const BOUND_MARGIN = 0.05
/**
 * The nape: behind the side the neck sweeps out to the skull's own surface (this share of its reach, a millimetre inside), read at this share of the head's height below the head
 * joint at most (`NAPE_AT`, the occiput's lower round) and reached this share of the head's height below the head joint (`NAPE_ENDS`), from `NAPE_SAMPLES` directions from the side
 * round to straight back. The blend is strongest at the back and fades toward the sides.
 */
const NAPE_INSIDE_SKULL = 0.99
const NAPE_AT = 0.22
const NAPE_ENDS = 0.17
const NAPE_SAMPLES = 12
/** Under the jaw line the neck goes to the head's jaw over this height under the chin plate (`neckSection`, a drawing choice). */
const JAW_TUCK = 0.015
/**
 * The neck's skin goes with the head (`followHead`) whole from the chin plate up, and less and less down the throat over this share of the way from the chin plate to the sternal
 * notch, as the skin under the jaw does on a person (a drawing ratio: the skin of the upper neck is drawn by the head's turn, the lower by the neck's).
 */
const HEAD_FOLLOW_SHARE = 0.5
/**
 * The girdle under the trunk's skin (`girdleShareOf`), as shares of the clavicle's length (the sternoclavicular joint to the shoulder's): how far out of the midline the shoulder blade's
 * medial border lies, and how far under the shoulder joint its inferior angle. Measured on BodyParts3D's bones as registered on the average man, the full woman and the child: 0.33 to
 * 0.41 and 0.76 to 0.88.
 */
const SCAPULA_BORDER_OF_CLAVICLE = 0.35
const SCAPULA_DROP_OF_CLAVICLE = 0.8
/** The neck's rings inside the head stay this far inside its surface: CLAUDE.md §13, two surfaces at least 2 mm apart (nearer, the depth buffer cannot tell them apart). */
const NECK_IN_HEAD_CLEARANCE = 0.002
/** A point of a ring drawn into the head (`insideHead`) eases its neighbours in over this many vertices each side, so the drawn-in outline has no single-vertex spike. */
const FIT_EASE = 2
/**
 * The skin under the chin that the opening jaw stretches reaches down the throat this share of the way from the chin plate to the neck's front at the sternal notch (a drawing
 * ratio: half the way, the chin going down and back folded the shorter throat of the child over). Below it the neck stays with the neck, its base on the trunk.
 */
const HYOID_SHARE = 0.75
/** The neck's rings under the chin, where the skin stretches as the jaw opens, are this far apart (the stretch is shared out over them and no triangle tears). */
const THROAT_RING_STEP = 0.005
/** The fillet where the neck comes out of the trunk, as a share of the neck's breadth. */
/** A rounding ring of the trunk nearer a level's ring than this is left out (metres): a sliver strip between them turns the light (`torsoRings`). */
const RING_FROM_MARK = 0.004
/** The trapezius rounds into the neck above C7 in this many rings. */
const TRAPEZIUS_STEPS = 6
const TRAPEZIUS_OF_NECK = 0.3
const THROAT_SECTOR = Math.PI / 6
const SEAT_SEGMENTS = 96
const { extentsOf } = pure

type Station = { readonly d: number; readonly breadth: number; readonly depth: number; readonly shape: number; readonly id: string }

/**
 * The anatomical mannequin (spec 027 T1.3b): an articulated artist's mannequin generated only from the pure skeleton and its measures. The skin is lofted through the body's
 * cross-sections (`measures.sections`), one rigid piece per segment with the joints in view in the gaps between them (sized by `sections.joints`, never wider than the limb
 * section beside them), a face with a jaw that hinges and test hair. Each scene node is a joint of the skeleton; `apply(posed)` copies the joint transforms and nothing
 * else writes them.
 */
/** The page's clock in seconds, for the blinks of a body made without one. */
const pageSeconds = (): number => (globalThis.performance?.now() ?? Date.now()) / 1000
/** Each body made gets the next seed, so no two blink in step. */
let blinkSeeds = 0
const nextBlinkSeed = (): number => (blinkSeeds = (blinkSeeds + 0x9e3779b1) >>> 0)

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
   * midline. With `junction` the limb starts at its first station (a thigh's rings from the crotch down, for the lower trunk). `medialAt` (distance from the joint, breadth there),
   * when given, is the centre's offset toward the midline all along instead of the stations' `medial`.
   */
  const limbRings = (i: number, part: pure.SectionPart, sections: Readonly<Record<pure.LimbStationId, pure.LimbSection>>, name: string, length: number, fromGap: number, toGap: number, calf = false, junction = false, medialAt?: (d: number, breadth: number) => number): Ring[] => {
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
    return samplesBetween(from, to, ds, SUB).map((d) => ({ y: -d, breadth: fx(d), depth: fz(d), shape: fs(d), cx: lean * d + toMidline * (medialAt ? medialAt(d, fx(d)) : fm(d)), cz: calf ? frontAt(d) - fz(d) / 2 : 0, station: stations.find((s) => Math.abs(s.d - d) < 1e-9)?.id }))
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
        /** The columns from each thigh's knee-side end up (pelvis.ts `chains`): the order the fold of rule 1b keeps. */
        readonly chains: readonly (readonly number[])[]
        /** The inner thighs' contact (groin.ts). */
        readonly contact: ThighContact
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
  let neckSkin: THREE_NS.Mesh | undefined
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
  const neckLowCentre = notchFront - (pure.neckSectionOf(0)(0) * S.neck.depth) / 2
  /** The z of the neck's centre at global height `h` (0 from C7 up, leaning back down to the notch). */
  const neckCentre = (h: number): number => (h >= S.torso.neckBase.height ? 0 : (neckLowCentre * (S.torso.neckBase.height - h)) / neckDrop)
  /** The neck's length, neck-base joint to skull-base joint. */
  const neckTop = reference[index.get('head')! * 3 + 1]! - reference[index.get('neck')! * 3 + 1]!
  /** The neck's section at C7 (the measured one, `neckSection`), its breadth: where the trunk's shoulders section narrows to above the shoulders. Read once the face is made. */
  let neckBreadth = S.neck.breadth
  const neckShaftHeight = S.torso.neckBase.height
  const shoulders = S.torso.shoulders
  const requested = options.chestProfile === 'auto' ? profileForBody(m) : options.chestProfile
  const profile = m.age >= 18 && requested && PROFILES_BY_SEX[m.sex].includes(requested) ? requested : 'measured'
  const preset = CHEST_PROFILES[profile]
  const scale = (value: number | undefined, min: number, max: number): number =>
    m.age >= 18 && value !== undefined && Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : 1
  const spacing = m.age >= 18 && m.sex === 'female' && Number.isFinite(options.chestSpacing)
    ? Math.max(-0.2, Math.min(0.3, options.chestSpacing!)) : 0
  const volume = scale(options.chestVolume, 0.6, 1.6)
  const lowerCurve = scale(options.chestLowerCurve, 0, 3)
  const fullness = scale(options.gluteVolume, 0, 1.6)
  const movement = scale(options.chestMotion, 0, 2)
  const adultFemale = m.sex === 'female' && m.age >= 18
  const shoulderJoint = index.get('shoulderL')!
  const shoulderHalfSpan = reference[shoulderJoint * 3]!
  const shoulderRise = shoulders.height - reference[shoulderJoint * 3 + 1]!
  // The deltoid supplies the outer part of the measured shoulder span. The trunk ends over the joint.
  const trunkShoulderBreadth = Math.min(shoulders.breadth, 2 * shoulderHalfSpan)
  /** The rings of a torso piece from global height `lo` to `hi` (node-local y), every level in between a ring; across `zone` (ascending global heights) the rings are those heights. */
  const torsoRings = (base: number, lo: number, hi: number, zone: readonly number[], throatMarks: readonly number[]): Ring[] => {
    const inside = levels.filter((l) => l.height > lo + 1e-9 && l.height < hi - 1e-9)
    const notch = S.torso.neckBase.frontHeight!
    const [zoneLo, zoneHi] = zone.length ? [zone[0]!, zone[zone.length - 1]!] : [Infinity, -Infinity]
    const ends = zone.length ? [zoneLo, zoneHi].filter((h) => h > lo + 1e-9 && h < hi - 1e-9) : []
    // the rings every piece must have, the measured levels first: a notch or a zone's end within `RING_FROM_MARK` of one is that ring (the shoulders' level, the notch and the
    // chest's top lay within 2 mm of each other, three rings whose strips were slivers, a band across the chest and the trapezius: owner's print dono-boca-preta.png)
    const marks: number[] = []
    for (const h of [...inside.map((l) => l.height), ...throatMarks, ...(notch > lo + 1e-9 && notch < hi - 1e-9 ? [notch] : []), ...ends]) if (marks.every((mark) => Math.abs(mark - h) >= RING_FROM_MARK)) marks.push(h)
    marks.sort((a, b) => a - b)
    const shoulder = S.torso.shoulders
    const neckBase = S.torso.neckBase
    const transition = neckShaftHeight - shoulder.height
    const shoulderSteps = Math.ceil(transition / THROAT_RING_STEP)
    const roundShoulder = Array.from({ length: Math.max(0, shoulderSteps - 1) }, (_, k) => shoulder.height + ((k + 1) / shoulderSteps) * transition)
    // the shoulder's rounding rings are evenly spaced, not at the levels: one a millimetre or two from a level (the measured stations, the notch) made a sliver strip between
    // two rings of a different trim, a band all round the trunk (owner's print dono-boca-preta.png, the seam across the chest and the trapezius)
    const clearOfMarks = (h: number): boolean => marks.every((mark) => Math.abs(mark - h) >= RING_FROM_MARK)
    // over the shoulders' rounding its own rings are the samples (the two sets interleaved 3 mm apart)
    const rounding = roundShoulder.filter((h) => h > lo && h < hi && clearOfMarks(h))
    const isMark = (h: number): boolean => marks.some((mark) => Math.abs(mark - h) < 1e-9)
    // the samples between two marks: none nearer a mark than `RING_FROM_MARK` (two samples between marks 4 mm apart were slivers)
    const sampled = samplesBetween(lo, hi, marks, 2).filter((h) => isMark(h) || (clearOfMarks(h) && (!rounding.length || h <= shoulder.height + 1e-9 || h >= neckBase.height - 1e-9)))
    const regular = [...sampled, ...rounding].filter((h) => h <= zoneLo + 1e-9 || h >= zoneHi - 1e-9)
    const zoned = zone.filter((h) => h > zoneLo + 1e-9 && h < zoneHi - 1e-9 && h > lo + 1e-9 && h < hi - 1e-9 && clearOfMarks(h))
    // a level inside the zone is a ring at its own height in place of the zone's nearest (the nipple line is one of the zone's heights already): beside it, a ring a fraction
    // of a millimetre away made slivers whose normals turned the light across the trunk
    const within = inside.map((l) => l.height).filter((h) => h > zoneLo && h < zoneHi)
    const nearest = new Set(within.map((l) => zoned.reduce((best, h) => (Math.abs(h - l) < Math.abs(best - l) ? h : best), Infinity)))
    const heights = [...regular, ...zoned.filter((h) => !nearest.has(h)), ...within].sort((a, b) => a - b).filter((h, i, all) => i === 0 || h - all[i - 1]! > 1e-9)
    // Sample the lower breast curve directly on the torso splines so the
    // wall and fold share a continuous slope even on short torsos.
    if (adultFemale && zone.length) {
      const front = S.chestFront
      const edge = S.torso.chest.height - front.below
      for (let j = heights.length - 1; j > 0; j--) {
        const a = heights[j - 1]!
        const gap = heights[j]! - a
        if (a > edge + 2 * front.softness) continue
        const steps = Math.ceil(gap / (front.softness / 5))
        for (let k = 1; k < steps; k++) heights.splice(j + k - 1, 0, a + gap * k / steps)
      }
    }
    return heights.map((h) => {
      const station = levels.find((level) => Math.abs(level.height - h) < 1e-9)?.id
      return {
        y: h - base,
        breadth: transition > 0 && h > shoulder.height
          ? neckBreadth + (trunkShoulderBreadth - neckBreadth) * (1 - Math.min(1, (h - shoulder.height) / transition)) ** 3
          : torsoBreadth(h) - (shoulder.breadth - trunkShoulderBreadth) * smooth((h - S.torso.chest.height) / (shoulder.height - S.torso.chest.height)),
        depth: torsoDepth(h),
        shape: torsoShape(h),
        cz: trunkCentre(h),
        station,
      }
    })
  }
  const ballOf = (id: string, diameter: number): void => {
    kit.ball(at(id), diameter, `joint:${id}`)
  }
  /**
   * The largest radius up to `wanted` of a ball at the piece's origin that lies the §13 clearance inside its rings (a ring outside the ball's height does not bound it): the
   * distance from the origin to each side of every ring's outline, at the ring's height.
   */
  const ballInside = (rings: readonly Ring[], wanted: number): number => {
    let radius = wanted
    for (const r of rings) {
      if (Math.abs(r.y) >= radius) continue
      const points = r.outline ?? Array.from({ length: RING_SEGMENTS }, (_, k) => ringPoint(r, (k / RING_SEGMENTS) * Math.PI * 2))
      let nearest = Infinity
      points.forEach(([ax, az], k) => {
        const [bx, bz] = points[(k + 1) % points.length]!
        const dx = bx - ax
        const dz = bz - az
        const t = Math.min(1, Math.max(0, -(ax * dx + az * dz) / (dx * dx + dz * dz || 1)))
        nearest = Math.min(nearest, Math.hypot(ax + dx * t, az + dz * t))
      })
      const across = Math.max(0, nearest - NECK_IN_HEAD_CLEARANCE)
      radius = Math.min(radius, Math.hypot(r.y, across))
    }
    return radius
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
  const jawI = index.get('jaw')!
  /** The jaw's joint (the temporomandibular joint) in the head joint's frame. */
  const jawHinge: V3 = [reference[jawI * 3]! - reference[headI * 3]!, reference[jawI * 3 + 1]! - reference[headI * 3 + 1]!, reference[jawI * 3 + 2]! - reference[headI * 3 + 2]!]
  const face = createFace({
    measures: m,
    eye: { x: reference[eyeI * 3]!, y: reference[eyeI * 3 + 1]! - reference[headI * 3 + 1]!, z: reference[eyeI * 3 + 2]! - reference[headI * 3 + 2]!, radius: endOffset[eyeI * 3 + 2]! },
    chin: [jawHinge[0] + endOffset[jawI * 3]!, jawHinge[1] + endOffset[jawI * 3 + 1]!, jawHinge[2] + endOffset[jawI * 3 + 2]!],
    hinge: jawHinge,
    jawMax: (skeleton.max[jawI * 3]! * Math.PI) / 180,
  })
  /** The skull-base joint in the neck-base joint's frame. */
  const headOverNeck: V3 = [
    reference[index.get('head')! * 3]! - reference[index.get('neck')! * 3]!,
    neckTop,
    reference[index.get('head')! * 3 + 2]! - reference[index.get('neck')! * 3 + 2]!,
  ]
  /** The chin plate (the face's lowest row, the gnathion) over the neck-base joint. */
  const fromChin = neckTop + face.bottom
  const napeJoin = neckTop - NAPE_ENDS * m.headHeight
  /**
   * The measured neck's section (`pure.neckSectionOf`, BodyParts3D) through the point at `y` over the neck-base joint along `a` (0 straight ahead, turning towards +x): the
   * record's sections lean between its landmarks, and here between this body's, in front from the sternal notch (0) to the chin plate (1), behind from C7 (0) to the skull-base
   * joint (1), along `a` between the two by (1 + cos a) / 2.
   */
  const neckSectionAt = (y: number, a: number): number => {
    const w = (1 + Math.cos(a)) / 2
    return (y + neckDrop * w) / (neckTop + (fromChin + neckDrop - neckTop) * w)
  }
  /** The neck station's unit along `a`, over which the record's distances are: an ellipse of its half breadth (`side`) and half depth. */
  const neckUnit = (a: number, side: number): number => Math.hypot(Math.sin(a) * side, (Math.cos(a) * S.neck.depth) / 2)
  /**
   * The half breadth the unit takes so the station's section (the laryngeal prominence's, where ANSUR takes the neck circumference) reaches the station's breadth at its
   * farthest side point: the record's unit is its own farthest side point, which lies a little ahead of the side.
   */
  const neckSide = (() => {
    const station = pure.neckSectionOf(pure.NECK_SECTION_STATION)
    let side = S.neck.breadth / 2
    for (let pass = 0; pass < 4; pass++) {
      let widest = 0
      for (let deg = 0; deg <= 180; deg++) widest = Math.max(widest, Math.sin((deg * Math.PI) / 180) * station(deg) * neckUnit((deg * Math.PI) / 180, side))
      side *= S.neck.breadth / 2 / widest
    }
    return side
  })()
  /**
   * The jaw line's height in the head joint's frame along (x, z) from its vertical: the mandible's lower border measured on BodyParts3D, from the menton round to the gonion and
   * up the ramus, on this body's landmarks (`pure.jawLineOf`), linearly between its points by their angle about the vertical and held past either end. Before, it was the chin
   * plate rising straight to the mouth's height at an unsourced gonion.
   */
  const jawLine = pure.jawLineOf(m).border
  const jawLineAngles = jawLine.map(([x, , z]) => Math.atan2(x, z))
  const jawLineAt = (x: number, z: number): number => {
    const a = Math.atan2(Math.abs(x), z)
    if (a <= jawLineAngles[0]!) return jawLine[0]![1]
    for (let k = 1; k < jawLine.length; k++)
      if (a <= jawLineAngles[k]!) return jawLine[k - 1]![1] + ((jawLine[k]![1] - jawLine[k - 1]![1]) * (a - jawLineAngles[k - 1]!)) / (jawLineAngles[k]! - jawLineAngles[k - 1]!)
    return jawLine[jawLine.length - 1]![1]
  }
  /**
   * The skull's reach behind the neck's axis along `a` at `y` over the neck-base joint (the head joint's frame, held at `NAPE_AT` of the head's height under the joint, the
   * occiput's lower round): the farthest point of the drawn head along the ray, 0 where the axis is outside it.
   */
  const skullReach = (y: number, a: number): number => {
    const yh = Math.max(y - neckTop, -NAPE_AT * m.headHeight)
    const cz = neckCentre(m.cervicaleHeight + y) - headOverNeck[2]
    const cx = -headOverNeck[0]
    if (!face.contains(yh, cx, cz, 0)) return 0
    let inside = 0
    let outside = m.headHeight
    for (let n = 0; n < 30; n++) {
      const r = (inside + outside) / 2
      if (face.contains(yh, cx + Math.sin(a) * r, cz + Math.cos(a) * r, 0)) inside = r
      else outside = r
    }
    return inside
  }
  /** The head's reach at rest along `a` from the neck's axis at height `yh` of the head joint's frame, 0 where the axis is outside it. */
  const headReachAt = (a: number, yh: number): number => {
    const cz = -headOverNeck[2]
    const cx = -headOverNeck[0]
    if (!face.contains(yh, cx, cz, 0)) return 0
    let inside = 0
    let outside = m.headHeight
    for (let n = 0; n < 30; n++) {
      const r = (inside + outside) / 2
      if (face.contains(yh, cx + Math.sin(a) * r, cz + Math.cos(a) * r, 0)) inside = r
      else outside = r
    }
    return inside
  }
  const shoulderFromC7 = S.torso.shoulders.height - m.cervicaleHeight
  // Recess the sagittal profile between its contacts, with zero slope at each end.
  // The front follows the submental skin into the notch, the back the nape into the upper back.
  const hollow = (t: number): number => {
    const u = Math.max(0, Math.min(1, t))
    return 16 * (u * (1 - u)) ** 2
  }
  const napeRecess = (y: number): number =>
    Math.min(0.12 * S.neck.depth, 0.20 * (napeJoin - shoulderFromC7)) * hollow((y - shoulderFromC7) / (napeJoin - shoulderFromC7))
  /**
   * Scale the measured sections to this body. In front, ease the throat inside the
   * lower jaw where the two surfaces meet. Behind, open the nape into the occiput.
   */
  const neckField = (y: number): ((a: number) => number) => {
    const sweep = smooth(y / napeJoin)
    const throatSpan = fromChin + neckDrop
    const throatRecess = Math.min((adultFemale ? 0.10 : 0.15) * S.neck.depth, 0.22 * throatSpan) * hollow((y + neckDrop) / throatSpan)
    const backRecess = napeRecess(y)
    // Ease the sides inward beneath the mastoid so the neck stays inside the lower skull.
    const sideRecess = 0.14 * S.neck.breadth * smooth((y - fromChin + JAW_TUCK) / (3 * JAW_TUCK))
    const skull = sweep > 0 ? Array.from({ length: NAPE_SAMPLES + 1 }, (_, k) => skullReach(y, Math.PI / 2 + (k / NAPE_SAMPLES) * (Math.PI / 2))) : []
    const yh = y - neckTop
    const tuck = smooth((yh - face.bottom + JAW_TUCK) / JAW_TUCK)
    const tuckFrom = fromChin - JAW_TUCK
    const jawInset = 0.16 * S.neck.depth * smooth((y - tuckFrom) / JAW_TUCK)
    return (a) => {
      // under the C7 section the record runs out onto its own shoulders, which are the trunk's here: the neck keeps the section at C7 down into the trunk
      const s = Math.max(0, neckSectionAt(y, a))
      const deg = (a * 180) / Math.PI
      let r = pure.neckSectionOf(s)(deg) * neckUnit(a, neckSide)
      const cos = Math.cos(a)
      r -= (throatRecess + jawInset) * Math.max(0, cos) ** 2 + sideRecess * Math.sin(a) ** 2
      if (cos > 0 && yh > face.bottom - JAW_TUCK) {
        const jaw = jawLineAt(Math.sin(a), cos)
        const contact = jaw + NECK_IN_HEAD_CLEARANCE
        const lower = pure.neckSectionOf(neckSectionAt(tuckFrom, a))(deg) * neckUnit(a, neckSide)
        r += (Math.min(r, lower) - r) * tuck * smooth(cos)
        const limit = headReachAt(a, Math.max(contact, yh)) - NECK_IN_HEAD_CLEARANCE
        if (limit > 0) {
          const join = smooth((yh - jaw + JAW_TUCK) / JAW_TUCK)
          r += (Math.min(r, limit) - r) * join
        }
      }
      const behind = Math.max(0, -cos) ** 2
      const recess = backRecess * behind
      if (sweep === 0 || behind === 0) return r - recess
      const f = ((Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) - Math.PI / 2) / (Math.PI / 2)) * NAPE_SAMPLES
      const k = Math.min(NAPE_SAMPLES - 1, Math.floor(f))
      const out = skull[k]! + (skull[k + 1]! - skull[k]!) * (f - k)
      return r + Math.max(0, out * NAPE_INSIDE_SKULL - r) * sweep * behind - recess
    }
  }
  /** The neck's ring at `y` over the neck-base joint (its node's frame): the measured section (`neckField`) at the ring's vertices about the neck's axis. */
  const neckSection = (y: number, station?: string): Ring => {
    const reachAt = neckField(y)
    const cz = neckCentre(m.cervicaleHeight + y)
    const outline = Array.from({ length: RING_SEGMENTS }, (_, k): [number, number] => {
      const a = (k / RING_SEGMENTS) * Math.PI * 2
      const r = reachAt(a)
      return [Math.sin(a) * r, cz + Math.cos(a) * r]
    })
    const xs = outline.map(([x]) => x)
    const zs = outline.map(([, z]) => z)
    return { y, breadth: Math.max(...xs) - Math.min(...xs), depth: Math.max(...zs) - Math.min(...zs), shape: S.neck.shape, cz: (Math.max(...zs) + Math.min(...zs)) / 2, outline, station }
  }
  neckBreadth = neckSection(0).breadth
  const lids: THREE_NS.Group[] = []
  const anchors: HairAnchor[] = face.hairAnchors
  /** The pieces whose skin follows the jaw by a weight per vertex (`userData.follow`), the rest of the way staying with their own node (`bendJaw`). */
  const jawFollowers: THREE_NS.Mesh[] = []
  const neckI = index.get('neck')!
  // the skin under the chin that the opening jaw stretches: down the throat a share of the way from the chin plate to the neck's front at the sternal notch
  const throat = Math.max(0, HYOID_SHARE * (reference[headI * 3 + 1]! - reference[neckI * 3 + 1]! + face.bottom + neckDrop))
  /**
   * Gives a piece hanging from the node of joint `i` its weights of the jaw's motion (the head's `follow`, faded out down the throat) and makes it a follower. Each vertex is weighed
   * where the piece puts it in the node (its own matrix: a skin's is the identity, an ellipsoid's places and scales a unit sphere).
   */
  const followJaw = (mesh: THREE_NS.Mesh, i: number): void => {
    const position = mesh.geometry.getAttribute('position')
    const [dx, dy, dz] = [0, 1, 2].map((k) => reference[i * 3 + k]! - reference[headI * 3 + k]!) as [number, number, number]
    mesh.updateMatrix()
    const q = new THREE.Vector3()
    mesh.userData.follow = Float32Array.from({ length: position.count }, (_, v) => {
      q.fromBufferAttribute(position, v).applyMatrix4(mesh.matrix)
      return face.follow(q.x + dx, q.y + dy, q.z + dz, throat)
    })
    if ((mesh.userData.follow as Float32Array).some((w) => w > 0)) jawFollowers.push(mesh)
  }
  /**
   * A piece under the head never stands beside the face (owner's print 45: the mouth sank into the neck, no jaw line). The neck went up whole to the skull base and the
   * trunk's top rings rose level all round to the mouth: wider than the lower face, both stood beside it from the chin up. Above the chin plate every point of such a ring that comes
   * in front of the head joint is
   * drawn in towards the head joint's vertical until it lies the §13 clearance inside the head's section, for every turn of the head in `turns` (the head's frame is the piece's
   * frame moved to the head joint at `head` and turned back by the turn). A ring below the chin plate is left whole: the chin bending down over it presses into the neck's
   * front (the soft tissue under the chin), and hollowing the throat for it bared the neck's joint ball.
   */
  const insideHead = (r: Ring, head: V3, turns: readonly THREE_NS.Quaternion[], segments: number): Ring => {
    // a measured section (a ring with a station) keeps its measure
    if (r.y - head[1] <= face.bottom || r.station) return r
    // drawn in towards the head joint's vertical, which is behind the face (and so held) in every turn
    const [cx, , cz] = head
    const held = (x: number, z: number): boolean =>
      turns.every((turn) => {
        pointInHead.set(x - head[0], r.y - head[1], z - head[2]).applyQuaternion(unturn.copy(turn).invert())
        // behind the head joint is the nape, which meets the skull by its own sweep (`neckField`): only what comes in front of it, under the face, is held to the head
        return pointInHead.z <= 0 || pointInHead.y <= face.bottom || (m.age >= 18 && pointInHead.y < jawLineAt(pointInHead.x, pointInHead.z) - NECK_IN_HEAD_CLEARANCE) || face.contains(pointInHead.y, pointInHead.x, pointInHead.z, NECK_IN_HEAD_CLEARANCE)
      })
    const points = Array.from({ length: segments }, (_, k) => r.outline?.[k] ?? ringPoint(r, (k / segments) * Math.PI * 2))
    // each point's share of its distance from the head joint's vertical that it keeps
    const kept = points.map(([x, z]) => {
      if (held(x, z)) return 1
      let inside = 0
      let outside = 1
      for (let n = 0; n < 30; n++) {
        const t = (inside + outside) / 2
        if (held(cx + (x - cx) * t, cz + (z - cz) * t)) inside = t
        else outside = t
      }
      return inside
    })
    if (kept.every((t) => t === 1)) return r
    // a point drawn in takes its neighbours in with it, easing back out over `FIT_EASE` vertices each side: one point drawn in alone between two kept ones stood out as a shard
    const eased = kept.map((_, k) => {
      let t = kept[k]!
      for (let d = 1; d <= FIT_EASE; d++) {
        const reach = smooth(d / (FIT_EASE + 1))
        for (const j of [(k + d) % segments, (k - d + segments) % segments]) t = Math.min(t, kept[j]! + (1 - kept[j]!) * reach)
      }
      return t
    })
    const outline = points.map(([x, z], k): [number, number] => [cx + (x - cx) * eased[k]!, cz + (z - cz) * eased[k]!])
    return { ...r, outline }
  }
  const pointInHead = new THREE.Vector3()
  const unturn = new THREE.Quaternion()
  /** The skin of the neck's top and of the trunk's top over it goes with the head (`followHead`, `joinNeck`), so their rings are fitted inside the head at rest only. */
  const headAtRest = [new THREE.Quaternion()]
  const headFromNeck: V3 = [reference[headI * 3]! - reference[neckI * 3]!, neckTop, reference[headI * 3 + 2]! - reference[neckI * 3 + 2]!]
  /** The share of the head's turn the skin takes at `y` over the neck-base joint: whole from the chin plate up, none `HEAD_FOLLOW_SHARE` of the way down to the sternal notch. */
  const followFrom = fromChin - HEAD_FOLLOW_SHARE * (fromChin + neckDrop)
  const headShareAt = (y: number): number => smooth((y - followFrom) / (fromChin - followFrom))
  const thyroid = S.head.face.thyroid
  const reliefY = fromChin - (fromChin + neckDrop) / 3
  const reliefHeight = thyroid.height * 0.85
  const reliefWidth = Math.max(0.012, 2 * thyroid.prominence * Math.tan((thyroid.angle * Math.PI) / 360))
  const seatHeight = Math.min(TRAPEZIUS_OF_NECK * neckTop, reliefY > 0 && thyroid.prominence > 0 ? 0.75 * reliefY : neckTop)
  const seatHeights = Array.from({ length: TRAPEZIUS_STEPS }, (_, k) => seatHeight * ((k + 1) / TRAPEZIUS_STEPS))
  const fittedNeckRing = (y: number): Ring => {
    const section = neckSection(y, y === 0 ? 'neck' : undefined)
    // Below the prominence, end its relief at or above the measured C7 section.
    const span = y < reliefY && reliefY > 0 ? Math.min(reliefY, reliefHeight) : reliefHeight
    const heightShare = span > 0 ? 1 - smooth(Math.abs(y - reliefY) / span) : 0
    const relief = thyroid.prominence * heightShare
    const shaped = relief <= 0 ? section : {
      ...section,
      outline: Array.from({ length: RING_SEGMENTS }, (_, k): [number, number] => {
        const [x, z] = section.outline?.[k] ?? ringPoint(section, (k / RING_SEGMENTS) * Math.PI * 2)
        const bump = z > (section.cz ?? 0) ? relief * (1 - smooth(Math.abs(x) / reliefWidth)) : 0
        return [x, z + bump]
      }),
    }
    const fitted = insideHead(shaped, headFromNeck, headAtRest, RING_SEGMENTS)
    return { ...fitted, outline: fitted.outline ?? Array.from({ length: RING_SEGMENTS }, (_, k) => ringPoint(fitted, (k / RING_SEGMENTS) * Math.PI * 2)) }
  }
  const seatNeckRings = seatHeights.map(fittedNeckRing)
  const seamRing = seatNeckRings[seatNeckRings.length - 1]!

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
      // at a hinge the section stays inside the pin's length: as wide as the finger, its edge came out through the pin's flat ends
      const rings: Ring[] = [round(g, isBall ? 1 : 0.97), round(g + (l - g) * 0.5, 0.94), round(tip ? l - 0.3 * width : l - g, 0.86)]
      if (tip && options.coverJoints === 'all') rings.push(round(l - 0.17 * width, 0.75), round(l - 0.07 * width, 0.55), round(l - 0.015 * width, 0.3), round(l, 0.08))
      else if (tip) rings.push(round(l, 0.55))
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
          longCleft: adultFemale,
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
        shareGroin({ rest: built.positions, share: built.share, thighSide: built.thighSide, rigid, copies: built.copies, crotchY: built.crotchY, drop: hipY - built.crotchY }, reference[hipI * 3]! - reference[i * 3]!)
        const contact = thighContactOf(THREE, thighRings, pure.limbContactPressOf(skeleton.measures, 'thigh', 'thigh'))
        lower = { mesh, rest: built.positions, share: built.share, crotchRings: [built.crotchRings.L, built.crotchRings.R], thighSide: built.thighSide, columns: built.columns, chains: built.chains, contact, copies: built.copies, rigid, hipY, drop: hipY - built.crotchY, lumbarY: to[1], lumbarBand: LUMBAR_BLEND_GAPS * spineGap, top, seam: built.rings[0]!.outline!.length }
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
        const throatMarks = thyroid.prominence > 0
          ? [-1, -0.5, 0, 0.5, 1].map((share) => m.cervicaleHeight + reliefY + share * reliefHeight)
            .filter((height) => height > S.torso.neckBase.frontHeight! && height < m.cervicaleHeight)
          : []
        const rings = torsoRings(base, base, base + to[1], zone, throatMarks)
        // its bottom ring is the lower trunk's top ring, vertex for vertex: the two pieces share the seam's vertices (and the lower trunk's top follows this joint, see skinLower)
        const section = rings[0]!
        if (lowerTop) rings[0] = { ...section, outline: lowerTop }
        const last = rings[rings.length - 1]!
        // the chest wall under the mound lies behind the section's front by what the wall loft leaves (none at the seam with the lower trunk, growing to all of it at the fold)
        const fold = nippleHeight - S.chestFront.below
        const recess = (y: number): number => {
          const h = base + y
          return Math.max(0, trunkCentre(h) + torsoDepth(h) / 2 - wallCentre(h) - wallDepth(h) / 2) * smooth(y / (fold - base))
        }
        const shaped = shapeChest(rings, segments, { roundUpper: adultFemale, profile, volume, spacing, lowerCurve, front: S.chestFront, nippleY: nippleHeight - base, recess })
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
        // above the chin plate the trunk's rings (the top of the trapezius slope, and on a short neck the trunk's own top) are inside the head as it turns on the neck (`insideHead`)
        const headFromHere: V3 = [reference[headI * 3]! - reference[i * 3]!, reference[headI * 3 + 1]! - reference[i * 3 + 1]!, reference[headI * 3 + 2]! - reference[i * 3 + 2]!]
        // Form the upper torso in radial sections from chest and back to the measured
        // neck. Each direction leaves the shoulder with the trunk's own slope.
        // On very short necks the shoulder station can lie above this piece.
        // Keep one last ring for the transition into the neck.
        const shoulderRow = joined.findIndex(ring => base + ring.y >= S.torso.shoulders.height - 1e-9)
        const from = Math.min(shoulderRow < 0 ? joined.length - 2 : shoulderRow, joined.length - 2)
        const shoulderAt = base + joined[from]!.y
        const neckHere: V3 = [reference[neckI * 3]! - reference[i * 3]!, reference[neckI * 3 + 1]! - base, reference[neckI * 3 + 2]! - reference[i * 3 + 2]!]
        const seamY = last.y + seatHeight
        const below = joined[from]!
        const belowOutline = below.outline ?? quarterOutline(below, segments)
        const seamOutline = (seamRing.outline ?? quarterOutline(seamRing, segments)).map(([x, z]): [number, number] => [x + neckHere[0], z + neckHere[2]])
        const under = joined.slice(0, from).reverse().find((ring) => below.y - ring.y >= shoulderRise / 2) ?? joined[from - 1]!
        const underOutline = under.outline ?? quarterOutline(under, segments)
        const span = seamY - below.y
        const throatSpan = Math.max(2 * THROAT_RING_STEP, neckHere[1] + reliefY - below.y)
        // The measured neck flares just below the mandible. Let the front of the loft
        // meet the underside of the rounded chin before it can roll back into the face.
        const throatBase = neckSection(reliefY)
        const throatFront = throatBase.cz! + throatBase.depth / 2
        const jawFront = headOverNeck[2] + face.front(face.bottom)
        const contact = jawFront - 0.055 * m.headDepth
        const directions = Array.from({ length: SEAT_SEGMENTS }, (_, k) => {
          const a = (k / SEAT_SEGMENTS) * Math.PI * 2
          const sin = Math.sin(a)
          const cos = Math.cos(a)
          const start = reach(belowOutline, neckHere[0], czOf(below.y), a)
          const end = reach(seamOutline, neckHere[0], neckHere[2], a)
          const startSlope = (start - reach(underOutline, neckHere[0], czOf(under.y), a)) / (below.y - under.y)
          const excursion = Math.abs(end - start)
          const front = 1 - smooth((Math.abs(Math.atan2(sin, cos)) - THROAT_SECTOR) / THROAT_SECTOR)
          return { a, sin, cos, start, end, first: Math.min(excursion, Math.max(-excursion, startSlope * span)), front }
        })
        function czOf(y: number): number {
          return neckHere[2] + neckCentre(base + y)
        }
        const seamRecess = napeRecess(seatHeight)
        const curveRing = (y: number): Ring => {
          const cz = czOf(y)
          const u = (y - below.y) / span
          const neckRing = fittedNeckRing(y - neckHere[1])
          const neckOutline = neckRing.outline ?? quarterOutline(neckRing, segments)
          const backRecess = napeRecess(y - neckHere[1])
          const outline = directions.map(({ a, sin, cos, start, end, first, front }): [number, number] => {
            const blend = smooth(u)
            const bend = u * (1 - u)
            const radius = start + (end - start) * blend + bend * (1 - u) * first
            const neckRadius = reach(neckOutline, 0, cz - neckHere[2], a)
            // The anterior throat grows into the chest along the same loft. Its contribution
            // vanishes with zero slope at the shoulder line, so it cannot form a raised lip.
            const difference = neckRadius - radius
            const belowHead = 1 - smooth((y - neckHere[1]) / (seatHeight / 2))
            const throat = Math.max(0, difference) + Math.min(0, difference) * belowHead
            // The end radius already includes the nape recess at the shared ring.
            const rear = (backRecess - seamRecess * blend) * Math.max(0, -cos) ** 2
            let r = radius + throat * front * smooth((y - below.y) / throatSpan) - rear
            const h = y - neckHere[1]
            if (m.age >= 18 && h > reliefY && h <= fromChin + 1e-9 && front > 0) {
              const t = Math.min(1, (h - reliefY) / (fromChin - reliefY))
              const lift = 1 - Math.sqrt(Math.max(0, 1 - t * t))
              const relief = reliefHeight > 0 ? thyroid.prominence * (1 - smooth((h - reliefY) / reliefHeight)) : 0
              const z = throatFront + relief + (contact - throatFront) * lift
              r += (z - (cz - neckHere[2]) - r) * front * cos ** 2
            }
            // Taper the roof of the shoulder into the neck while keeping both end sections.
            const shoulderTaper = 1 - (adultFemale ? 0.23 : m.age >= 18 ? 0.10 : 0.07) * hollow(u)
            return [neckHere[0] + sin * r * shoulderTaper, cz + cos * r]
          })
          return { ...last, y, outline: quarterOutline({ y, breadth: 0, depth: 0, outline }, segments), station: undefined }
        }
        const backStart = S.torso.underbust.height
        const backSpan = shoulderAt - backStart
        const backEnd = m.cervicaleHeight
        const curved = joined.map((ring, r): Ring => {
          const section = r > from ? curveRing(ring.y) : ring
          const height = base + section.y
          if (height <= backStart || height >= backEnd) return section

          // The two trapezius surfaces spread from the spine towards the shoulder girdle.
          // Their relief fades into the middle back and stays within the measured back depth.
          const lower = smooth((height - backStart) / backSpan)
          const upper = smooth((backEnd - height) / (backEnd - shoulderAt))
          const outline = section.outline ?? quarterOutline(section, segments)
          const centre = outline[0]![1]
          const back = outline[segments / 2]![1]
          const halfSpan = Math.abs(outline[segments / 4]![0])
          const breadth = halfSpan * (0.32 + 0.18 * lower * upper)
          const rise = 0.01 * S.torso.shoulders.depth * lower * upper
          return {
            ...section,
            outline: outline.map(([x, z]): [number, number] => {
              const across = smooth(1 - Math.abs(Math.abs(x) - breadth) / (halfSpan * 0.48))
              const rear = smooth((centre - z) / (centre - back) * 2 - 1)
              return [x, z - Math.min(rise * across * rear, Math.max(0, z - back))]
            }),
          }
        })
        const fittedTrunk = curved.map((ring) => insideHead(ring, headFromHere, headAtRest, segments))
        // Use one open boundary for the trunk and neck. The two lofts share its vertices, so there is no rim or strip where the old surfaces overlapped.
        for (const neck of seatNeckRings) {
          const y = last.y + neck.y
          fittedTrunk.push(neck === seamRing ? { ...neck, y, outline: quarterOutline(neck, segments).map(([x, z]): [number, number] => [x + neckHere[0], z + neckHere[2]]) } : insideHead(curveRing(y), headFromHere, headAtRest, segments))
        }
        // Resolve the near-horizontal tangent under the chin between the regular rows.
        if (m.age >= 18 && fromChin > 0 && fromChin < seatHeight) {
          for (const angle of [60, 75, 85, 90]) {
            const y = neckHere[1] + reliefY + (fromChin - reliefY) * Math.sin(angle * Math.PI / 180)
            if (y > last.y && fittedTrunk.every((ring) => Math.abs(ring.y - y) > 0.00005)) fittedTrunk.push(curveRing(y))
          }
          fittedTrunk.sort((a, b) => a.y - b.y)
        }
        // Fair each longitudinal strip across the clavicle. A horizontal change of
        // slope on every strip at once reads as a raised collar across the chest.
        const shoulderSpan = shoulderAt - S.torso.chest.height
        const reachUp = Math.min(neckHere[1] + reliefY - below.y, span)
        if (m.age >= 18 && shoulderSpan > 0 && reachUp > 0) {
          const radii = fittedTrunk.map((ring) => ring.outline ?? quarterOutline(ring, segments))
          const upper = below.y + reachUp
          const lower = below.y - shoulderSpan
          const sigma = Math.min(0.026, 0.46 * reachUp, 0.3 * shoulderSpan)
          const fair = fittedTrunk.map((ring, i) => {
            if (ring.y <= lower || ring.y >= seamY) return radii[i]!
            const width = ring.y < upper ? sigma : 0.012
            const weights = fittedTrunk.map(({ y }, j) => {
              const step = (fittedTrunk[j + 1]?.y ?? y) - (fittedTrunk[j - 1]?.y ?? y)
              return step * Math.exp(-0.5 * ((y - ring.y) / width) ** 2)
            })
            const total = weights.reduce((sum, w) => sum + w, 0)
            return radii[i]!.map((_, k): [number, number] => {
              let x = 0
              let z = 0
              for (let j = 0; j < weights.length; j++) {
                x += weights[j]! * radii[j]![k]![0]
                z += weights[j]! * radii[j]![k]![1]
              }
              return [x / total, z / total]
            })
          })
          for (let i = 0; i < fittedTrunk.length; i++) {
            const ring = fittedTrunk[i]!
            if (ring.y <= lower || ring.y >= seamY) continue
            if (ring.y >= upper) {
              const blend = smooth((ring.y - upper) / Math.max(0.001, neckHere[1] + fromChin - upper)) * smooth((seamY - ring.y) / 0.008)
              const outline = radii[i]!.map(([x, z], k): [number, number] => {
                const [fx, fz] = fair[i]![k]!
                const w = blend * smooth((z - neckHere[2] + 0.035) / 0.045)
                return [x + w * (fx - x), z + w * smooth(Math.abs(x) / 0.012) * (fz - z)]
              })
              fittedTrunk[i] = insideHead({ ...ring, outline }, headFromHere, headAtRest, segments)
              continue
            }
            const u = (ring.y - below.y) / (ring.y < below.y ? shoulderSpan : reachUp)
            const blend = 1 - smooth(Math.abs(u))
            const outline = radii[i]!.map(([x, z], k): [number, number] => {
              const [fx, fz] = fair[i]![k]!
              const across = Math.abs(radii[from]![k]![0]) / shoulderHalfSpan
              const dx = radii[from]![k]![0] - fair[from]![k]![0]
              const dz = radii[from]![k]![1] - fair[from]![k]![1]
              return [x + blend * (fx - x + dx * across ** 2), z + blend * (fz - z + dz * (1 - across ** 2))]
            })
            fittedTrunk[i] = { ...ring, outline }
          }
        }
        // Blend the side columns toward the first row inside the jaw, leaving
        // the tangent of the throat at the midline and the nape untouched.
        if (adultFemale) {
          const chinY = neckHere[1] + fromChin
          const top = fittedTrunk.findIndex(ring => ring.y > chinY + 0.001)
          const bottom = fittedTrunk.findIndex(ring => ring.y >= chinY - 0.022)
          if (top > bottom && bottom >= 0) {
            const a = fittedTrunk[bottom]!
            const b = fittedTrunk[top]!
            for (let i = bottom + 1; i < top; i++) {
              const ring = fittedTrunk[i]!
              const t = (ring.y - a.y) / (b.y - a.y)
              const outline = ring.outline!.map(([x, z], k): [number, number] => {
                const w = smooth(Math.abs(x) / 0.015) * smooth((z - neckHere[2] + 0.015) / 0.03)
                const [ax, az] = a.outline![k]!
                const [bx, bz] = b.outline![k]!
                return [x + w * (ax + t * (bx - ax) - x), z + w * (az + t * (bz - az) - z)]
              })
              fittedTrunk[i] = { ...ring, outline }
            }
          }
        }
        thoracicSkin = kit.skin(node, fittedTrunk, 'body', { start: false, end: false, name: 'skin:thoracic', segments: lowerTop?.length })
        // its top, drawn inside the head over the jaw's room, goes down with the jaw (it stood out through the lower face as the jaw went down and back)
        followJaw(thoracicSkin, i)
        spineDisc(node, def.id, base, joined)
        break
      }
      case 'neck': {
        // the neck piece: the whole way from the neck-base joint to the skull-base joint, its top inside the head; the joint ball is hidden in it, never wider than the section.
        // The neck base is inclined (C7 behind, the sternal notch in front, `frontHeight`): the piece goes down to the notch, its front edge on the trunk's front surface there and leaning back to the neck's own axis at C7.
        // Above C7 the back of the neck is the nape: it leaves the cervical line and sweeps back to the skull's own surface at the head joint (the curve of the neck into the occiput), the front stays the neck's
        const top = to[1]
        // Under the chin the throat stretches with the opening jaw, so it has closely spaced rows.
        const throatRings = throat > 0 ? Array.from({ length: Math.ceil(throat / THROAT_RING_STEP) }, (_, k) => fromChin - (throat * k) / Math.ceil(throat / THROAT_RING_STEP)) : []
        const reliefRings = thyroid.prominence > 0 ? [-1, -0.5, 0, 0.5, 1].map((t) => reliefY + t * reliefHeight).filter((y) => y > -neckDrop && y < top) : []
        // Keep the contact and chin rows. Fill the spans between them to resolve the nape curve.
        const keyHeights = [...new Set([-neckDrop, -neckDrop / 2, 0, top, napeJoin, fromChin, ...reliefRings, ...throatRings, ...seatHeights])]
          .sort((a, b) => a - b)
          .filter((height, k, all) => k === 0 || height - all[k - 1]! > 1e-5)
        const ys = keyHeights.flatMap((height, k) => {
          if (k === 0) return [height]
          const lower = keyHeights[k - 1]!
          const steps = Math.ceil((height - lower) / THROAT_RING_STEP)
          return [...Array.from({ length: steps - 1 }, (_, j) => lower + (height - lower) * ((j + 1) / steps)), height]
        }).filter((height) => seatHeights.every((seat) => Math.abs(height - seat) > 1e-5))
        const neckRings = [...ys.map(fittedNeckRing), ...seatNeckRings].sort((a, b) => a.y - b.y)
        const segments = lowerTop?.length ?? RING_SEGMENTS
        // resampled at equal steps round the ring its points move along it: fitted inside the head again where that took one over the jaw line
        const exterior = neckRings.filter((ring) => ring.y >= seamRing.y).map((ring): Ring => insideHead({ ...ring, outline: quarterOutline(ring, segments) }, headFromNeck, headAtRest, segments))
        neckSkin = kit.skin(node, exterior, 'body', { start: false, name: 'skin:neck', segments })
        // the share of the head's turn each vertex takes (`followHead`)
        const placed = neckSkin.geometry.getAttribute('position')
        neckSkin.userData.followHead = Float32Array.from({ length: placed.count }, (_, v) => headShareAt(placed.getY(v)))
        if (thyroid.prominence > 0) {
          const base = neckSection(reliefY)
          neckSkin.userData.throat = { y: reliefY, front: (base.cz ?? 0) + base.depth / 2 }
        }
        followJaw(neckSkin, i)
        // the joint ball stays inside the neck as drawn: no wider than the section, nor than the rings drawn in under the face allow at their height (it showed under the chin)
        ballOf(def.id, 2 * ballInside(neckRings, 0.3 * smallest(S.neck)))
        break
      }
      case 'head':
        lids.push(...face.drawHead(THREE, kit, node, [{ x: reference[eyeI * 3]!, name: 'L' }, { x: -reference[eyeI * 3]!, name: 'R' }]))
        for (const piece of node.children) if ((piece as THREE_NS.Mesh).isMesh && piece.userData.follow) jawFollowers.push(piece as THREE_NS.Mesh)
        break
      case 'jaw':
        // the jaw draws nothing of its own: the head's skin, lips and mouth follow it (`bendJaw`)
        break
      case 'eye': {
        const r = to[2]
        kit.ball(node, r * 2, `eyeball:${def.id}`).material = kit.material('eye')
        kit.ellipsoid(node, [0, 0, r * PUPIL.forward], [r * PUPIL.radius, r * PUPIL.radius, r * PUPIL.radius], 'pupil', 'pupil')
        break
      }
      case 'shoulder': {
        // the upper arm closes over the humeral head as the deltoid does: from the joint's level up it is a dome about the joint (the arm's section there, rounded to the head's
        // radius above it), so the joint is inside the arm in every pose and the arm's top meets the trunk's shoulder. A ball in a gap under a flat top left the head and the
        // space round it outside the skin: a loose ball and a band between the arm and the trunk (tests/mannequin-shoulder.test.ts)
        const head = sized('shoulder', S.upperArm.proximal) / 2
        // the arm's soft tissue lies lateral of the joint line by its measured share of the breadth (pure.upperArmLateralOf, the same the rest abduction reads); above the
        // first station the arm closes into the dome about the joint, centred on it at the joint's level
        const first = S.upperArm.proximal.at * m.upperArm
        const lateralAt = (d: number, breadth: number): number => -pure.upperArmLateralOf(Math.max(d, first) / m.upperArm) * breadth * Math.min(1, d / first)
        const rings = limbRings(i, 'upperArm', S.upperArm, 'upperArm', m.upperArm, 0, gapOf(sized('elbow', S.upperArm.distal, S.forearm.proximal)), false, false, lateralAt)
        const level = rings[0]!
        const lateral = Math.min(0.8, Math.max(0, (shoulders.breadth - trunkShoulderBreadth) / level.breadth))
        const domeRise = Math.max(head, shoulderRise * (0.6 + 0.4 / Math.sqrt(1 - lateral ** 2)))
        const dome = Array.from({ length: SHOULDER_DOME_STEPS }, (_, k): Ring => {
          const a = ((SHOULDER_DOME_STEPS - k) / SHOULDER_DOME_STEPS) * (Math.PI / 2)
          return { ...level, y: domeRise * Math.sin(a), breadth: level.breadth * Math.cos(a), depth: level.depth * Math.cos(a), station: undefined }
        })
        kit.skin(node, [...dome, ...rings], 'body', { start: false, name: 'skin:upperArm' })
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
        // with the joints covered the palm goes on, thinner, round the knuckles and between the fingers' roots
        // and holds the four roots, the outer fingers' own breadth and all
        const isCovered = options.coverJoints === 'all', spread = isCovered ? Math.max(h.breadth, Math.max(...knuckleZ) - Math.min(...knuckleZ) + finger * 1.08) : h.breadth
        const webs = isCovered ? [palm(l - gKnuckle, spread, h.thickness * 0.94, palmCentre), palm(l, spread, h.thickness * 0.78, palmCentre), palm(l + gKnuckle * 0.8, spread * 0.97, h.thickness * 0.5, palmCentre), palm(l + gKnuckle * 1.2, spread * 0.93, h.thickness * 0.15, palmCentre)] : []
        kit.skin(node, [palm(g, h.breadth * 0.75, h.thickness * 1.1, 0), palm(g + (dEnd - g) * 0.5, h.breadth * 0.92, h.thickness, palmCentre * 0.5), palm(dEnd, spread, h.thickness, palmCentre, 'hand'), ...webs], 'body', { name: 'skin:palm' })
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
  // ---- hair: one sculpted shell over the scalp, shaped from the head as drawn (its rings, brows and ears), under the head node so it follows the head in every pose
  const hairGroup = new THREE.Group()
  hairGroup.name = 'hair'
  const headNode = at('head')
  headNode.add(hairGroup)
  const drawnOnHead = (name: string): THREE_NS.Object3D[] => headNode.children.filter((child) => child.name === name)
  const hairInput = {
    rings: drawnOnHead('cranium')[0]!.userData.rings as Ring[],
    top: m.headAboveJoint,
    cy: face.cy,
    semi: face.semi,
    height: m.headHeight,
    brow: Math.max(...drawnOnHead('brow').map((brow) => brow.position.y)),
    mouth: face.yMouth,
    ears: drawnOnHead('ear').map((ear) => ({ center: ear.position.toArray() as V3, semi: ear.scale.toArray() as V3 })),
    shoulders: m.cervicaleHeight - m.headJointHeight,
    eyeZ: reference[eyeI * 3 + 2]! - reference[headI * 3 + 2]!,
  }
  /** The hanging hair (a curtain, a tail) falls with gravity: shaped in `apply` for the pull in the head's frame, in buffers made once. */
  let hairGravity: HairGravity | null = null
  const setHair = (next: HairStyle): void => {
    for (const child of [...hairGroup.children]) {
      hairGroup.remove(child)
      discardObject3D(child, { keep: root })
    }
    hairGravity = null
    if (next === 'none') return
    const geometry = hairGeometry(THREE, hairInput, next)
    const made = kit.mesh(hairGroup, geometry, 'hair', [0, 0, 0], `hair:${next}`)
    const hang = geometry.userData.hang as HairHang | undefined
    if (hang) {
      // the vertices move in the head's frame each time the head turns: the bounds of the rest pose no longer hold
      made.frustumCulled = false
      hairGravity = createHairGravity(geometry, hang, { cy: face.cy, semi: face.semi })
    }
  }
  setHair(options.hair ?? 'none')

  // ---- layers
  const layers = createReadingLayers(THREE, skeleton, footWidth, LAYER_COLORS, options.trailLength)
  root.add(layers.group)
  layers.set({ ...NO_LAYERS, ...options.layers })

  /**
   * The skin that follows the jaw: each vertex of a follower goes its weight's share of the way from where its own node holds it to where the jaw would, if it were fixed to the jaw
   * at rest (the jaw node rests at the hinge, turned as the head: a point of the head's frame is fixed to the jaw by the hinge's offset). In the follower's frame that is one matrix,
   * M_piece^-1 * M_jaw * T(-hinge) * M_head^-1 * M_piece, the nodes' matrices relative to the root (the nodes hang from the root). At a shut jaw it is the identity and the skin is as
   * built; the normals are recomputed only while the jaw is open and once as it shuts. Nothing is allocated.
   */
  const jawNode = nodes.get('jaw')!
  const followRest = jawFollowers.map((mesh) => Float32Array.from(mesh.geometry.getAttribute('position').array as ArrayLike<number>))
  // only the vertices that follow at all are touched
  const followed = jawFollowers.map((mesh) => Uint32Array.from(Array.from(mesh.userData.follow as Float32Array).flatMap((w, v) => (w > 0 ? [v] : []))))
  const hingeBack = new THREE.Matrix4().makeTranslation(-jawHinge[0], -jawHinge[1], -jawHinge[2])
  const jawMotion = new THREE.Matrix4()
  const pieceMatrix = new THREE.Matrix4()
  const pieceInverse = new THREE.Matrix4()
  const toPiece = new THREE.Matrix4()
  const headInverse = new THREE.Matrix4()
  const bent = new THREE.Vector3()
  let jawWasOpen = true
  /** The jaw's angle in the posed skeleton (a hinge: one axis); at 0 it is shut and, once the skin is back as built, `apply` does not call `bendJaw` at all. */
  const jawAngle = skeleton.slot[skeleton.index.get('jaw')!]!
  const bendJaw = (): void => {
    if (!jawFollowers.length) return
    headNode.updateMatrix()
    jawNode.updateMatrix()
    jawMotion.multiplyMatrices(jawNode.matrix, hingeBack).multiply(headInverse.copy(headNode.matrix).invert())
    const e = jawMotion.elements
    const open = Math.abs(e[0]! - 1) + Math.abs(e[5]! - 1) + Math.abs(e[10]! - 1) + Math.abs(e[12]!) + Math.abs(e[13]!) + Math.abs(e[14]!) > 1e-7
    if (!open && !jawWasOpen) return
    jawWasOpen = open
    for (let f = 0; f < jawFollowers.length; f++) {
      const mesh = jawFollowers[f]!
      const rest = followRest[f]!
      const follow = mesh.userData.follow as Float32Array
      const moving = followed[f]!
      const position = mesh.geometry.getAttribute('position') as THREE_NS.BufferAttribute
      mesh.parent!.updateMatrix()
      mesh.updateMatrix()
      pieceMatrix.multiplyMatrices(mesh.parent!.matrix, mesh.matrix)
      toPiece.multiplyMatrices(pieceInverse.copy(pieceMatrix).invert(), jawMotion).multiply(pieceMatrix)
      for (let n = 0; n < moving.length; n++) {
        const v = moving[n]!
        const w = follow[v]!
        const x = rest[v * 3]!
        const y = rest[v * 3 + 1]!
        const z = rest[v * 3 + 2]!
        if (!open) {
          position.setXYZ(v, x, y, z)
          continue
        }
        bent.set(x, y, z).applyMatrix4(toPiece)
        position.setXYZ(v, x + (bent.x - x) * w, y + (bent.y - y) * w, z + (bent.z - z) * w)
      }
      position.needsUpdate = true
      smoothNormals(mesh.geometry)
    }
  }
  /**
   * The neck's upper skin goes with the head as it turns on the neck (the skin under the jaw is drawn by the head on a person): each vertex goes its weight
   * (`userData.followHead`) of the way from where the neck holds it to where the head's turn takes it, M_neck^-1 * M_head * T(neck - head at rest) in the neck's frame. Its rings
   * are fitted inside the head at rest only, so no groove is left under the jaw for the turns the head could take. The jaw's following (`bendJaw`) starts from where this leaves
   * the skin. It runs only when the head's turn on the neck changes; nothing is allocated. Returns whether it moved the skin.
   */
  const neckFollow = neckSkin?.userData.followHead as Float32Array | undefined
  const neckSkinPosition = neckSkin?.geometry.getAttribute('position') as THREE_NS.BufferAttribute | undefined
  const neckRest = neckSkinPosition && Float32Array.from(neckSkinPosition.array as ArrayLike<number>)
  const headFollowers = neckFollow ? Uint32Array.from(Array.from(neckFollow).flatMap((w, v) => (w > 0 ? [v] : []))) : new Uint32Array()
  const neckJawRest = neckSkin ? followRest[jawFollowers.indexOf(neckSkin)] : undefined
  const neckJointNode = at('neck')
  const headAtRestOnNeck = new THREE.Matrix4().makeTranslation(reference[neckI * 3]! - reference[headI * 3]!, reference[neckI * 3 + 1]! - reference[headI * 3 + 1]!, reference[neckI * 3 + 2]! - reference[headI * 3 + 2]!)
  const headTurn = new THREE.Matrix4()
  const lastHeadTurn = new THREE.Matrix4()
  const neckInverse = new THREE.Matrix4()
  const followHead = (): boolean => {
    if (!neckSkin || !neckFollow || !neckSkinPosition || !neckRest) return false
    neckJointNode.updateMatrix()
    headNode.updateMatrix()
    headTurn.copy(neckInverse.copy(neckJointNode.matrix).invert()).multiply(headNode.matrix).multiply(headAtRestOnNeck)
    if (headTurn.equals(lastHeadTurn)) return false
    lastHeadTurn.copy(headTurn)
    // the turn's elements read once, the vertices moved in numbers (no call per vertex: see `smoothNormals`)
    const e = headTurn.elements
    const out = neckSkinPosition.array as Float32Array
    for (let n = 0; n < headFollowers.length; n++) {
      const v = headFollowers[n]!
      const w = neckFollow[v]!
      const x = neckRest[v * 3]!
      const y = neckRest[v * 3 + 1]!
      const z = neckRest[v * 3 + 2]!
      const fx = x + (e[0]! * x + e[4]! * y + e[8]! * z + e[12]! - x) * w
      const fy = y + (e[1]! * x + e[5]! * y + e[9]! * z + e[13]! - y) * w
      const fz = z + (e[2]! * x + e[6]! * y + e[10]! * z + e[14]! - z) * w
      out[v * 3] = fx
      out[v * 3 + 1] = fy
      out[v * 3 + 2] = fz
      if (neckJawRest) {
        neckJawRest[v * 3] = fx
        neckJawRest[v * 3 + 1] = fy
        neckJawRest[v * 3 + 2] = fz
      }
    }
    neckSkinPosition.needsUpdate = true
    smoothNormals(neckSkin.geometry)
    return true
  }
  /**
   * The vertex normals of an indexed surface again from its triangles (three's computeVertexNormals: the same arithmetic, without its new vectors on every call). Written out in
   * numbers, no call per triangle or per vertex: it runs every frame the neck moves (`joinNeck`, `followHead`), and a call the optimiser left out of the frame's budget boxed its
   * numbers (tests/mannequin-alloc-inlined.test.ts).
   */
  const smoothNormals = (geometry: THREE_NS.BufferGeometry): void => {
    const normal = geometry.getAttribute('normal') as THREE_NS.BufferAttribute
    const p = geometry.getAttribute('position').array as Float32Array
    const n = normal.array as Float32Array
    const index = geometry.getIndex()!.array
    n.fill(0)
    for (let t = 0; t < index.length; t += 3) {
      const a = index[t]! * 3
      const b = index[t + 1]! * 3
      const c = index[t + 2]! * 3
      const cx = p[c]! - p[b]!
      const cy = p[c + 1]! - p[b + 1]!
      const cz = p[c + 2]! - p[b + 2]!
      const ax = p[a]! - p[b]!
      const ay = p[a + 1]! - p[b + 1]!
      const az = p[a + 2]! - p[b + 2]!
      const nx = cy * az - cz * ay
      const ny = cz * ax - cx * az
      const nz = cx * ay - cy * ax
      n[a] = n[a]! + nx
      n[a + 1] = n[a + 1]! + ny
      n[a + 2] = n[a + 2]! + nz
      n[b] = n[b]! + nx
      n[b + 1] = n[b + 1]! + ny
      n[b + 2] = n[b + 2]! + nz
      n[c] = n[c]! + nx
      n[c + 1] = n[c + 1]! + ny
      n[c + 2] = n[c + 2]! + nz
    }
    for (let v = 0; v < n.length; v += 3) {
      const length = Math.sqrt(n[v]! * n[v]! + n[v + 1]! * n[v + 1]! + n[v + 2]! * n[v + 2]!) || 1
      n[v] = n[v]! / length
      n[v + 1] = n[v + 1]! / length
      n[v + 2] = n[v + 2]! / length
    }
    normal.needsUpdate = true
  }

  const blinkClock = options.blink === false ? null : (options.blink?.clock ?? pageSeconds)
  const blinker = blinkClock ? createBlinker(options.blink === false ? 0 : (options.blink?.seed ?? nextBlinkSeed())) : null
  const setEyelids = (closed: number): void => {
    const c = Math.min(1, Math.max(0, blinker && blinkClock ? Math.max(closed, blinker.at(blinkClock())) : closed))
    // every frame: an index, not an iterator (the iterator is an object a frame whenever this small function is not yet optimised)
    const angle = -0.86 * Math.PI * (1 - c)
    for (let i = 0; i < lids.length; i++) lids[i]!.rotation.x = angle
  }
  setEyelids(0)

  // ---- levels of the body (bones.ts): the skin materials fade or hide, the hardware and the hair hide, the anatomy shows (anatomy/)
  // the skin as it stands at rest, before any pose (read once everything is built, below): the muscle level settles its layer under it (anatomy/settle.ts)
  const skinAtRest: { skin?: ReturnType<typeof restSkinOf> } = {}
  const anatomy = createAnatomyLevels(THREE, skeleton, nodes, (layer) => kit.material(layer), () => lowerFold, () => skinAtRest.skin)
  const pelvic = pelvicAnatomy(THREE, kit, at('pelvis'), m, lower!.rest)
  let intimateParts = options.showIntimateParts ?? options.clothes === undefined
  pelvic?.show(BODY_LEVELS[BODY_LEVELS.length - 1]!, intimateParts)
  const areolaMaterial = m.age >= 18 && thoracicSkin && S.chestFront.form !== 'flat'
    ? applyAreolaPigment(
      THREE, thoracicSkin, kit.material('body'),
      (S.chestFront.nippleToMidline + (preset.offset + spacing) * S.chestFront.halfBase) * 0.88,
      S.torso.chest.height - at('thoracic').position.y - preset.drop * S.chestFront.below,
      S.chestFront.halfBase * (adultFemale ? 0.23 : 0.16),
      profile === 'lifted',
    )
    : undefined
  const areolaMap = areolaMaterial?.map
  const areolaRelief = areolaMaterial?.bumpMap
  if (areolaMaterial && !intimateParts) {
    areolaMaterial.map = null
    areolaMaterial.bumpMap = null
  }
  const skinMaterials = [kit.material('body'), kit.material('lid'), kit.material('lip')]
  if (areolaMaterial) skinMaterials.push(areolaMaterial)
  const jointSkins = options.coverJoints ? createJointSkins({ THREE, kit, nodes, cover: options.coverJoints }) : null
  if (options.clothes) dressMannequin(THREE, { root, nodes }, options.clothes, [kit.material('body'), kit.material('joint'), ...(areolaMaterial ? [areolaMaterial] : [])])
  let level = 'skin'
  // made with the shot, below, while the body still stands at rest
  let fractures: MannequinFractures | null = null
  const setLevel = (id: string, layers?: { readonly muscles?: boolean; readonly intimateParts?: boolean }): void => {
    const found = id === XRAY_LEVEL.id ? XRAY_LEVEL : id === TRANSLUCENT_LEVEL.id ? TRANSLUCENT_LEVEL : BODY_LEVELS.find((entry) => entry.id === id)
    if (!found) throw new Error(`unknown body level "${id}"`)
    // the muscles over the organs on request (the organ level's toggle)
    const next = layers?.muscles === undefined ? found : { ...found, muscles: layers.muscles }
    level = id
    anatomy.show(next)
    fractures?.setVisible(next.skin > 0)
    if (layers?.intimateParts !== undefined && layers.intimateParts !== intimateParts) {
      intimateParts = layers.intimateParts
      if (adultFemale && lower) {
        const position = lower.mesh.geometry.getAttribute('position')
        pelvic?.deform(position.array as Float32Array, intimateParts ? 1 : -1)
        position.needsUpdate = true
        posedNormals(lower)
      }
    }
    pelvic?.show(next, intimateParts)
    if (areolaMaterial) {
      areolaMaterial.map = intimateParts ? areolaMap ?? null : null
      areolaMaterial.bumpMap = intimateParts ? areolaRelief ?? null : null
    }
    for (const skin of skinMaterials) {
      skin.opacity = next.skin
      skin.transparent = next.skin < 1
      skin.depthWrite = next.skin >= 1
      skin.visible = next.skin > 0
      skin.needsUpdate = true
    }
    // Leave bone landmarks visible around the organs without hiding them behind ribs or the skull.
    for (const key of ['bone', 'cartilage', 'muscle'] as const) {
      const material = kit.material(key)
      const translucent = next.organs && (key !== 'muscle' || next.muscles)
      material.opacity = translucent ? key === 'muscle' ? 0.18 : 0.24 : 1
      material.transparent = translucent
      material.depthWrite = !translucent
      material.needsUpdate = true
    }
    kit.material('joint').visible = next.hardware
    kit.material('dark').visible = next.hardware
    kit.material('hair').visible = next.hair
    // The eyes show with the skin and with the organs.
    kit.material('eye').visible = next.skin > 0 || next.organs
    kit.material('pupil').visible = next.skin > 0 || next.organs
  }

  /**
   * Skinning of the lower trunk, on the CPU (spec 027, the fold at the groin). Each hip's motion relative to the pelvis, M_pelvis^-1 * M_hip * M_hip,rest^-1 * M_pelvis,rest (the
   * nodes rest at their reference positions, unrotated), has its flexion laid first (the same map as the swing's, about the line through both hip joints), and the rest is split into
   * its twist about the flexed thigh's axis and its swing about an axis across it. The twist turns each vertex by its share, fading from none at the hip joint's height to all of it at the crotch ring. The swing does not blend positions: about the swing axis through the hip joint every vertex keeps
   * its distance from the axis and its place along it and only its angle changes, by a map that never reverses the order of angles (no two vertices can pass each other):
   * - the sector around the thigh's axis that holds the whole crotch ring turns rigidly, all of the swing (the thigh piece starts on that ring at every pose);
   * - on the side the thigh turns towards (the groin in flexion, the flank in abduction, the buttock in extension) the next sector is compressed: its angles slide towards the fold
   *   line, the trunk's edge of the sector pinned, the thigh's edge turned with the thigh, so the flesh there is pressed into a thin wedge between the thigh and the trunk, laid against
   *   both and never through either; the wedge is pushed out from the axis by the share it lost (the volume it would lose);
   *   in flexion the skin that slides over the pelvis, which does not turn, passes outside it (trunk-profile.ts, `flexStage`);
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
  /** The same axis after the hip's flexion of this frame, in the pelvis node's frame (`hipPrepare`): what the rest of the hip's turn is split about. */
  const flexedAxes = thighAxes.map((axis) => axis.clone())
  const HIPS = ['hipL', 'hipR'] as const
  // every buffer and transform the skinning writes each frame is made here, once (CLAUDE.md §15: no allocation per frame; tests/mannequin-alloc.test.ts)
  const turn = new THREE.Quaternion()
  const unturned = new THREE.Quaternion()
  const swingAxis = new THREE.Vector3()
  const across = new THREE.Vector3()
  const moved = new THREE.Vector3()
  const point = new THREE.Vector3()
  /**
   * The quaternions of the hips' turns, as numbers in typed arrays and their arithmetic written out (Quaternion set, normalize, invert, multiply: the same sums in the same order):
   * the calls the optimiser left out of the stages took their numbers boxed, some 200 B a frame per body with the hips turned (the fighting stance's staggered feet,
   * tests/interactions-alloc.test.ts). `residuals` is each hip's turn without its flexion [x, y, z, w; left then right], `twistQ` the twist `turnPoint` turns by.
   */
  const residuals = new Float64Array(8)
  const twistQ = new Float64Array(4)
  /** Each hip's flexion angle this frame, and the sector of each crotch ring about the side axis (low, high; left then right). */
  const flexes = new Float64Array(2)
  const crotchSectors = new Float64Array(4)
  /** What `bare` leaves this frame of the flexion's sector: its width (radians), the least share of its angles it keeps, and the share a column's vertex keeps of its rest gap (`columnStage`). */
  const sectorKept = new Float64Array(3)
  /**
   * The numbers the helpers of the per-vertex loops take and give go through typed arrays, never as arguments or results: a call the optimiser does not inline boxes each number it
   * passes (a heap number per argument per vertex per frame), and whether it inlines depends on the size of the caller. `foldArgs` is what `fold` reads: [the angle `a` (radians,
   * positive towards where the turn goes), the turn `theta` >= 0, rigidTowards, rigidAway, towards, away]; `folded` what it writes: [the new angle, how far the vertex is pushed out
   * from the axis]; `twistShare` is [the share of the twist `twistInto` turns by, the turn `turnPoint` takes].
   */
  const foldArgs = new Float64Array(6)
  const folded = new Float64Array(2)
  /** What `hipPrepare` gives `hipStage`: the rigid sector's ends (towards, away), the compressed and the stretched sector's widths, the swing's angle. */
  const hipSector = new Float64Array(5)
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
  /** The trunk's skin at rest about the side axis: what the fold's skin slides over (trunk-profile.ts). */
  const profileAtRest = lower && trunkProfileOf(lower.rest, lower.mesh.geometry.getIndex()!.array, line.y, line.z, S.torso.iliacCrest.height - S.torso.hips.height)
  const profileQuery = new Float64Array(3)
  /** The angle about the side axis at which the front of the waist lies: the belly over it is out of the flexion's sector while the thigh leaves it room. */
  const bellyAngle = lower ? Math.PI - Math.atan2(trunkFront(S.torso.waist.height) - line.z, S.torso.waist.height - S.torso.hips.height) : Math.PI
  /**
   * How a point passes over the trunk as the fold slides it there (`flexStage`): the distance from the side axis at which the skin at rest lies at the point's own place and angle (what the
   * skin gains or loses against it moves the point as well), and how much of the way it goes out: nothing at the thigh's crotch ring, which turns whole with the thigh, all of it from
   * `OVER_TRUNK_BY` of the drop over it; and nothing on the side of the hip, level with the joints (there the skin slides along the trunk, not over it), all of it from a quarter of the
   * hips' depth in front of them or behind; and nothing on the midline (the pubis, where each thigh takes its own side of the skin), all of it from the hip joint's distance out.
   */
  type OverTrunk = { readonly radii: Float32Array; readonly shares: Float32Array }
  const overTrunkOf = (positions: Float32Array): OverTrunk => {
    const { hipY, drop } = lower!
    const radii = new Float32Array(positions.length / 3)
    const shares = new Float32Array(radii.length)
    for (let v = 0; v < radii.length; v++) {
      profileQuery[0] = positions[v * 3]!
      profileQuery[1] = sideAngle(positions, v)
      readTrunkProfile(profileAtRest!, profileQuery)
      radii[v] = profileQuery[2]!
      shares[v] = smooth(Math.abs(positions[v * 3]!) / hipCentres[0]!.x)
        * Math.min(1, Math.max(0, (positions[v * 3 + 1]! - hipY + drop) / (OVER_TRUNK_BY * drop)))
        * smooth((4 * Math.abs(positions[v * 3 + 2]! - line.z)) / S.torso.hips.depth)
    }
    return { radii, shares }
  }
  const lowerOverTrunk = lower && overTrunkOf(lower.rest)
  const wrapped = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a))
  /** Vertex `v` about the hip `centre`, turned by its share (`twistShare`) of the twist (fading in from the hip joint's height to the crotch ring), into `point`. */
  const twistInto = (piece: NonNullable<typeof lower>, rest: Float32Array, out: Float32Array, v: number, centre: THREE_NS.Vector3): void => {
    point.x = out[v * 3]! - centre.x
    point.y = out[v * 3 + 1]! - centre.y
    point.z = out[v * 3 + 2]! - centre.z
    const t = twistShare[0]! * smooth((piece.hipY - rest[v * 3 + 1]!) / piece.drop)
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
    let qx = twistQ[0]!
    let qy = twistQ[1]!
    let qz = twistQ[2]!
    let qw = twistQ[3]!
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
  /** `hypot2` of legs[0] and legs[1] into legs[2], for a caller that must pass no number (see columnStage). */
  const legs = new Float64Array(3)
  const hypotOfLegs = (): void => {
    // hypot2 written out (a call here would pass numbers again)
    const x = Math.abs(legs[0]!)
    const y = Math.abs(legs[1]!)
    if (Number.isNaN(x) || Number.isNaN(y)) {
      legs[2] = x === Infinity || y === Infinity ? Infinity : NaN
      return
    }
    const max = x > y ? x : y
    if (max === Infinity || max === 0) {
      legs[2] = max
      return
    }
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
    legs[2] = Math.sqrt(sum) * max
  }
  /**
   * Math.hypot of two numbers, the same bits: V8's builtin (max of the absolute values, Kahan sum of the squares of each over the max, square root times the max), written out so the
   * optimiser inlines it. The builtin is a call that boxes its arguments and its result, three heap numbers per vertex per frame.
   */
  // hypotOfLegs (columnStage's push radius) repeats this arithmetic in place: change both together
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
  /**
   * Math.hypot of legs3[0..2] into legs3[3], the same bits, as `hypot2`: the builtin boxes its three arguments and its result, and so did this helper while it took and gave them as
   * numbers (once per hip a frame).
   */
  const legs3 = new Float64Array(4)
  const hypot3OfLegs = (): void => {
    const x = Math.abs(legs3[0]!)
    const y = Math.abs(legs3[1]!)
    const z = Math.abs(legs3[2]!)
    if (x === Infinity || y === Infinity || z === Infinity) {
      legs3[3] = Infinity
      return
    }
    if (Number.isNaN(x) || Number.isNaN(y) || Number.isNaN(z)) {
      legs3[3] = NaN
      return
    }
    const max = x > y ? (x > z ? x : z) : y > z ? y : z
    if (max === 0) {
      legs3[3] = 0
      return
    }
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
    compensation = preliminary - sum - summand
    sum = preliminary
    const nz = z / max
    summand = nz * nz - compensation
    preliminary = sum + summand
    sum = preliminary
    legs3[3] = Math.sqrt(sum) * max
  }
  // The stages of the skinning are functions of their own: one function of all of them was past what the optimiser inlines into, and every call it kept (an angle, a share, a
  // hypotenuse) boxed its numbers, megabytes a frame.
  /** 1a. flexion's turns: each hip's twist about the pelvis's side axis, a line through both hip joints, so both hips fold the trunk about one line, and the sectors of the crotch rings (of `out`, at rest). */
  const flexTurns = (piece: NonNullable<typeof lower>, out: Float32Array): void => {
    for (let h = 0; h < 2; h++) {
      turn.setFromRotationMatrix(relative[h]!)
      // the twist about the side axis (x): turn's x and w, normalised; then the residual, turn times the twist's inverse (see `residuals`)
      // on the positive half: from 120 degrees on, the matrix gives the same turn with w negative, its angle read a whole turn away, and the thigh's skin folded round the other way
      const sign = turn.w < 0 ? -1 : 1
      const ax = turn.x * sign
      const ay = turn.y * sign
      const az = turn.z * sign
      const aw = turn.w * sign
      let tx = ax
      let tw = aw
      const lengthSq = tx * tx + tw * tw
      if (lengthSq < 1e-12) {
        tx = 0
        tw = 1
      } else {
        const l = 1 / Math.sqrt(lengthSq)
        tx = tx * l
        tw = tw * l
      }
      // the inverse is the conjugate: (-tx, -0, -0, tw)
      const bx = -tx
      const by = -0
      const bz = -0
      const r = h * 4
      residuals[r] = ax * tw + aw * bx + ay * bz - az * by
      residuals[r + 1] = ay * tw + aw * by + az * bx - ax * bz
      residuals[r + 2] = az * tw + aw * bz + ax * by - ay * bx
      residuals[r + 3] = aw * tw - ax * bx - ay * by - az * bz
      flexes[h] = 2 * Math.atan2(tx, tw)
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
    sectorKept[0] = FOLD_SECTOR + (Math.min(FOLD_SECTOR, bellyAngle + Math.min(crotchSectors[0]!, crotchSectors[2]!)) - FOLD_SECTOR) * bare[0]!
    sectorKept[1] = FOLD_KEEP + (FLEX_KEEP - FOLD_KEEP) * bare[0]!
    const most = Math.max(Math.abs(flexes[0]!), Math.abs(flexes[1]!))
    sectorKept[2] = Math.min(FOLD_KEEP, 1 - most / Math.max(sectorKept[0]!, most / (1 - sectorKept[1]!)))
  }
  /**
   * The compressed skin slides over the trunk, which does not turn: it passes as far out as the trunk's own skin lies there, by its share (`overTrunkOf`; none straight under the axis, where
   * it is the thigh's). At its own distance, the groin's skin, nearer the axis, went through the iliac spine and the belly's wall. Reads `passArgs` (its distance from the axis, the sign of
   * the turn, the trunk's distance where it came from, its share, its angle as a share of the thigh's sector), its x in `profileQuery` and its new angle in `folded`; writes the push out.
   */
  /** The front of the waist at rest: its height and its depth. */
  const waistY = S.torso.waist.height - S.torso.hips.height + line.y
  const waistZ = trunkFront(S.torso.waist.height)
  /** How far the belly leaves the iliac spine uncovered this frame (`BELLY_OVER_SPINE`): 1 with a straight waist, 0 with the belly brought down over it. */
  const bare = new Float64Array(1)
  /** The lumbar and the thoracic joints' motions in the pelvis's frame this frame, and `bare`. */
  const turnWaist = (pelvisInverse: THREE_NS.Matrix4): void => {
    const lumbar = at('lumbar')
    lumbar.updateMatrix()
    lumbarRelative.copy(pelvisInverse).multiply(lumbar.matrix).multiply(lumbarRestInverse).multiply(pelvisRest)
    const thoracic = at('thoracic')
    thoracic.updateMatrix()
    thoracicRelative.copy(pelvisInverse).multiply(thoracic.matrix).multiply(thoracicRestInverse).multiply(pelvisRest)
    const e = lumbarRelative.elements
    bare[0] = 1 - smooth((waistY - (e[5]! * waistY + e[9]! * waistZ + e[13]!)) / (BELLY_OVER_SPINE * (lower!.lumbarY - line.y)))
  }
  const passArgs = new Float64Array(5)
  const passOver = (): void => {
    profileQuery[1] = passArgs[1]! * folded[0]!
    readTrunkProfile(profileAtRest!, profileQuery)
    const passing = 1 + ((profileQuery[2]! - passArgs[2]!) * passArgs[3]! * bare[0]! * smooth(passArgs[4]!)) / passArgs[0]!
    if (passing > folded[1]!) folded[1] = passing
  }
  /** 1b. flexion of the points of `cloud` (the lower trunk's own vertices, or the points that move as its skin does) in `out`, from the turns and sectors of `flexTurns`. */
  const flexStage = (cloud: FoldCloud, over: OverTrunk, out: Float32Array): void => {
    const { share, rigid } = cloud
    const count = out.length / 3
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
      // in flexion (sign < 0) the belly stays out of the sector; a product, not a choice between the two widths, which boxed one of them on every vertex
      const sector = FOLD_SECTOR + (Math.min(FOLD_SECTOR, bellyAngle - rigidTowards) - FOLD_SECTOR) * bare[0]! * (sign < 0 ? 1 : 0)
      const towards = Math.min(Math.PI - rigidTowards, Math.max(sector, Math.abs(theta) / (1 - sectorKept[1]!)))
      const away = Math.min(Math.PI - rigidAway, FOLD_SECTOR)
      const dy = -(out[v * 3 + 1]! - line.y)
      const dz = -(out[v * 3 + 2]! - line.z)
      const radius = hypot2(dy, dz)
      if (rigid[v]) {
        folded[0] = sign * Math.atan2(dz, dy) + Math.abs(theta)
        folded[1] = 1
      } else {
        const a = sign * Math.atan2(dz, dy)
        foldArgs[0] = a
        foldArgs[1] = Math.abs(theta)
        foldArgs[2] = rigidTowards
        foldArgs[3] = rigidAway
        foldArgs[4] = towards
        foldArgs[5] = away
        fold()
        if (a > 0 && a < rigidTowards + towards && over.shares[v]! > 0) {
          passArgs[0] = radius
          passArgs[1] = sign
          passArgs[2] = over.radii[v]!
          passArgs[3] = over.shares[v]!
          passArgs[4] = a / rigidTowards
          profileQuery[0] = out[v * 3]!
          passOver()
        }
      }
      out[v * 3 + 1] = line.y - radius * folded[1]! * Math.cos(sign * folded[0]!)
      out[v * 3 + 2] = line.z - radius * folded[1]! * Math.sin(sign * folded[0]!)
    }
  }
  /**
   * 1c. where the two hips turn by different angles (the walk) the vertices of one column take different folds, and a thigh's vertex could pass the trunk's above it: up each column
   * from the thigh's knee-side end (the rigid thigh included: its share is 1), a vertex keeps at least FOLD_KEEP of its rest angle's gap from the one below (the trunk is pushed ahead of
   * the thigh, as skin is).
   */
  const columnStage = (piece: NonNullable<typeof lower>, out: Float32Array): void => {
    const rest = piece.rest
    for (let c = 0; c < piece.chains.length; c++) {
      const column = piece.chains[c]!
      for (let i = 1; i < column.length; i++) {
        const below = column[i - 1]!
        const v = column[i]!
        const gap = wrapped(sideAngle(rest, v) - sideAngle(rest, below))
        const need = sectorKept[2]! * Math.abs(gap)
        const posed = sideAngle(out, below) + wrapped(sideAngle(out, v) - sideAngle(out, below))
        if (need < 1e-9 || (posed - sideAngle(out, below)) * Math.sign(gap) >= need) continue
        const b = sideAngle(out, below) + Math.sign(gap) * need
        // the hypotenuse through `legs` (hypot2's arithmetic): this stage is small and inlined into its caller, where a hypot2 call left out of the inlining budget boxed its numbers on
        // every vertex the fold pushes (1.4 kB a frame with the rigid thigh's chains, tests/mannequin-alloc-inlined.test.ts)
        legs[0] = out[v * 3 + 1]! - line.y
        legs[1] = out[v * 3 + 2]! - line.z
        hypotOfLegs()
        const radius = legs[2]!
        out[v * 3 + 1] = line.y - radius * Math.cos(b)
        out[v * 3 + 2] = line.z - radius * Math.sin(b)
      }
    }
  }
  /**
   * 2a. the rest of hip `h`'s turn (abduction, the thigh's roll), about its own joint: the twist and the swing of its turn, and the sectors of the swing about the crotch ring's twisted
   * vertices of `out` (`hipSector`: the rigid sector's two ends, the compressed and the stretched sector's widths, the swing's angle). What `hipStage` of every cloud takes.
   */
  const hipPrepare = (piece: NonNullable<typeof lower>, out: Float32Array, h: number): void => {
    const matrix = relative[h]!
    const centre = hipCentres[h]!
    // the flexion already turned the thigh (stage 1): about its rest axis a thigh flexed to 90 degrees lay along the swing's own axis, its crotch ring went all the way round it and left
    // the fold's sectors no width, and the skin of the waist and the groin was thrown out from the axis by as much
    const axis = flexedAxes[h]!
    const rested = thighAxes[h]!
    const c = Math.cos(flexes[h]!)
    const s = Math.sin(flexes[h]!)
    axis.y = rested.y * c - rested.z * s
    axis.z = rested.y * s + rested.z * c
    const r = h * 4
    const ax = residuals[r]!
    const ay = residuals[r + 1]!
    const az = residuals[r + 2]!
    const aw = residuals[r + 3]!
    moved.copy(centre).applyMatrix4(matrix).sub(centre)
    // swing-twist: the twist is the turn's part about the thigh's axis, the swing the rest (its axis across the thigh); written out, see `residuals`
    const along = ax * axis.x + ay * axis.y + az * axis.z
    let tx = axis.x * along
    let ty = axis.y * along
    let tz = axis.z * along
    let tw = aw
    const lengthSq = tx * tx + ty * ty + tz * tz + tw * tw
    if (lengthSq < 1e-12) {
      tx = 0
      ty = 0
      tz = 0
      tw = 1
    } else {
      const l = 1 / Math.sqrt(lengthSq)
      tx = tx * l
      ty = ty * l
      tz = tz * l
      tw = tw * l
    }
    twistQ[0] = tx
    twistQ[1] = ty
    twistQ[2] = tz
    twistQ[3] = tw
    // the swing: the turn times the twist's inverse (its conjugate), on the positive half
    const bx = -tx
    const by = -ty
    const bz = -tz
    let sx = ax * tw + aw * bx + ay * bz - az * by
    let sy = ay * tw + aw * by + az * bx - ax * bz
    let sz = az * tw + aw * bz + ax * by - ay * bx
    let sw = aw * tw - ax * bx - ay * by - az * bz
    if (sw < 0) {
      sx = -sx
      sy = -sy
      sz = -sz
      sw = -sw
    }
    legs3[0] = sx
    legs3[1] = sy
    legs3[2] = sz
    hypot3OfLegs()
    const sine = legs3[3]!
    const angle = 2 * Math.atan2(sine, sw)
    if (sine > 1e-9) {
      swingAxis.x = sx / sine
      swingAxis.y = sy / sine
      swingAxis.z = sz / sine
    } else swingAxis.set(1, 0, 0).addScaledVector(axis, -axis.x).normalize()
    // across = swingAxis x axis, normalised (Vector3 crossVectors and normalize)
    const cx = swingAxis.y * axis.z - swingAxis.z * axis.y
    const cy = swingAxis.z * axis.x - swingAxis.x * axis.z
    const cz = swingAxis.x * axis.y - swingAxis.y * axis.x
    const scale = 1 / (Math.sqrt(cx * cx + cy * cy + cz * cz) || 1)
    across.x = cx * scale
    across.y = cy * scale
    across.z = cz * scale
    // the rigid sector: every vertex of the crotch ring, twisted (a ring vertex takes all of its hip), with a margin
    let near = 0
    let far = 0
    const ring = piece.crotchRings[h]!
    for (let k = 0; k < ring.length; k++) {
      twistShare[0] = 1
      twistInto(piece, piece.rest, out, ring[k]!, centre)
      const a = Math.atan2(point.dot(across), point.dot(axis))
      far = Math.max(far, a)
      near = Math.min(near, a)
    }
    const rigidTowards = far + RIGID_MARGIN
    const rigidAway = -near + RIGID_MARGIN
    hipSector[0] = rigidTowards
    hipSector[1] = rigidAway
    hipSector[2] = Math.min(Math.PI - rigidTowards, Math.max(FOLD_SECTOR, angle / (1 - FOLD_KEEP)))
    hipSector[3] = Math.min(Math.PI - rigidAway, FOLD_SECTOR)
    hipSector[4] = angle
  }
  /** 2b. hip `h`'s turn on the points of `cloud` in `out`, after `hipPrepare` of the same hip. */
  const hipStage = (piece: NonNullable<typeof lower>, cloud: FoldCloud, out: Float32Array, h: number): void => {
    const { share, rigid } = cloud
    const count = out.length / 3
    const centre = hipCentres[h]!
    const axis = flexedAxes[h]!
    const rigidTowards = hipSector[0]!
    const rigidAway = hipSector[1]!
    const towards = hipSector[2]!
    const away = hipSector[3]!
    const angle = hipSector[4]!
    for (let v = 0; v < count; v++) {
      const s = share[v * 2 + h]!
      if (s === 0) continue
      twistShare[0] = s
      twistInto(piece, cloud.rest, out, v, centre)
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
  /**
   * 3. the waist: above the lumbosacral joint the skin goes over to the lumbar joint's motion, blended across the band either side of it (`turnWaist`).
   */
  const waistStage = (piece: NonNullable<typeof lower>, cloud: FoldCloud, out: Float32Array): void => {
    const rest = cloud.rest
    const count = out.length / 3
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
  /** The points the lower trunk's fold moves besides its own vertices (`lowerFold`): rest positions, hip shares and rigid flags as a vertex of the piece has them, and where they are posed. */
  type FoldCloud = { readonly rest: Float32Array; readonly share: Float32Array; readonly rigid: Uint8Array }
  let foldCloud: (FoldCloud & { readonly overTrunk: OverTrunk; readonly out: Float32Array; active: boolean }) | undefined
  /** Offsets layered over the posed skin, with zero weight at the trunk seams and inner thighs. */
  const gluteMotion = (() => {
    if (!lower || m.age < 18) return { vertices: new Uint32Array(), weights: new Float32Array(), mask: new Uint8Array() }
    const { rest, hipY, drop, thighSide } = lower
    const vertices: number[] = []
    const weights: number[] = []
    const mask = new Uint8Array(rest.length / 3)
    const breadth = S.torso.hips.breadth / 2
    const depth = S.torso.hips.back
    for (let v = 0; v < mask.length; v++) {
      if (thighSide[v] !== 0) continue
      const x = rest[v * 3]!, y = rest[v * 3 + 1]!, z = rest[v * 3 + 2]!
      const horizontal = (Math.abs(x) - breadth * 0.43) / (breadth * 0.34)
      const vertical = (y - hipY + drop * 0.32) / (drop * 0.60)
      const back = smooth((-z / depth - 0.43) / 0.46)
      const weight = (1 - smooth(Math.hypot(horizontal, vertical))) * back
      if (weight === 0) continue
      vertices.push(v * 3)
      weights.push(weight * Math.sign(x))
      mask[v] = 1
    }
    return { vertices: Uint32Array.from(vertices), weights: Float32Array.from(weights), mask }
  })()
  // Distribute the extra fullness over both sides of the hip and into the
  // upper thigh. It flattens as the buttock stretches over the bent hip.
  const gluteShape = (() => {
    if (!lower || !adultFemale) return undefined
    const { rest, hipY, drop } = lower
    const hips = S.torso.hips
    const vertices: number[] = []
    const offsets: number[] = []
    for (let v = 0; v < rest.length; v += 3) {
      const x = rest[v]!, y = rest[v + 1]!, z = rest[v + 2]!
      const lateral = (Math.abs(x) / hips.breadth - 0.253) / 0.215
      const vertical = (y - hipY - 0.18 * drop) / (0.80 * drop)
      const q = 1 - lateral ** 2 - vertical ** 2
      if (q <= 0 || z >= 0) continue
      vertices.push(v)
      // Keep the measured hip ring, leaving room for the lower pole below it.
      const room = Math.max(0, hips.back + z) + 0.08 * hips.depth * smooth((hipY - y) / (0.64 * drop))
      const lift = fullness * 0.10 * hips.depth * q ** 2 * smooth(-z / hips.back)
      offsets.push(room > 0 ? room * (1 - Math.exp(-lift / room)) : 0)
      gluteMotion.mask[v / 3] = 1
    }
    return { vertices: Uint32Array.from(vertices), offsets: Float32Array.from(offsets) }
  })()
  const chestMotion = (() => {
    if (!thoracicSkin || m.age < 18 || (!adultFemale && profile === 'measured') || movement === 0) return undefined
    const geometry = thoracicSkin.geometry
    const position = geometry.getAttribute('position') as THREE_NS.BufferAttribute
    const shape = S.chestFront
    const nippleY = S.torso.chest.height - at('thoracic').position.y
    const vertices: number[] = []
    const weights: number[] = []
    const rest: number[] = []
    for (let v = 0; v < position.count; v++) {
      const x = position.getX(v), y = position.getY(v), z = position.getZ(v)
      if (z < S.torso.chest.front * 0.52) continue
      const peakY = nippleY - preset.drop * shape.below
      const vertical = (y - peakY) / (y < peakY ? shape.below : shape.above)
      const centre = shape.nippleToMidline + (preset.offset + spacing) * shape.halfBase
      const side = (Math.abs(x) - centre * 0.88) / (shape.halfBase * 0.9)
      const weight = 1 - smooth(Math.hypot(side, vertical))
      if (weight === 0) continue
      vertices.push(v * 3)
      weights.push(weight * Math.sign(x))
      rest.push(x, y, z)
    }
    return { geometry, position, vertices: Uint32Array.from(vertices), weights: Float32Array.from(weights), rest: Float32Array.from(rest) }
  })()
  let priorBounce = 0
  let priorSway = 0
  /** The upper trunk's skin before the neck, the head and the girdle move it (`joinNeck`): at rest, with the chest's own motion on it. */
  const thoracicBase = thoracicSkin ? Float32Array.from(thoracicSkin.geometry.getAttribute('position').array as ArrayLike<number>) : new Float32Array()
  const moveChest = (bounce: number, sway: number): void => {
    if (!chestMotion || (bounce === priorBounce && sway === priorSway)) return
    priorBounce = bounce
    priorSway = sway
    const { geometry, position, vertices, weights, rest } = chestMotion
    const array = position.array as Float32Array
    const range = Math.min(0.012, S.chestFront.projection * 0.19 * preset.projection * preset.motion * movement * volume)
    for (let i = 0; i < vertices.length; i++) {
      const v = vertices[i]!
      const side = weights[i]!
      const delta = range * (Math.abs(side) * bounce + side * sway * 0.27)
      array[v] = thoracicBase[v] = rest[i * 3]! + range * Math.abs(side) * sway * 0.48
      array[v + 1] = thoracicBase[v + 1] = rest[i * 3 + 1]! + delta
      array[v + 2] = thoracicBase[v + 2] = rest[i * 3 + 2]! + delta * 0.3
    }
    position.needsUpdate = true
    smoothNormals(geometry)
  }

  const skinLower = (piece: NonNullable<typeof lower>, bounce: number, sway: number): void => {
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
    turnWaist(pelvisInverse)
    flexTurns(piece, out)
    flexStage(piece, lowerOverTrunk!, out)
    // the points that move as the skin does (the muscles', `lowerFold`) take the same stages, each right after the skin's own
    const cloud = foldCloud?.active ? foldCloud : undefined
    if (cloud) {
      cloud.out.set(cloud.rest)
      flexStage(cloud, cloud.overTrunk, cloud.out)
    }
    columnStage(piece, out)
    for (let h = 0; h < 2; h++) {
      hipPrepare(piece, out, h)
      hipStage(piece, piece, out, h)
      if (cloud) hipStage(piece, cloud, cloud.out, h)
    }
    waistStage(piece, piece, out)
    if (cloud) waistStage(piece, cloud, cloud.out)
    // 4. the inner thighs' contact against each other's posed rings (groin.ts)
    pressThighs(piece.contact, piece.thighSide, out, pelvisInverse, at('hipL').matrix, at('hipR').matrix)
    if (intimateParts && adultFemale) pelvic?.deform(out)
    if (gluteShape) {
      const stretch = smooth(Math.max(Math.abs(flexes[0]!), Math.abs(flexes[1]!)) / (Math.PI / 3))
      for (let i = 0; i < gluteShape.vertices.length; i++) {
        const z = gluteShape.vertices[i]! + 2
        out[z] = out[z]! - (1 - stretch) * gluteShape.offsets[i]!
      }
    }
    if (bounce !== 0 || sway !== 0) {
      const amount = Math.min(0.007, S.torso.hips.back * 0.055)
      const rise = amount * bounce * 0.65
      const shift = amount * sway * 0.45
      for (let i = 0; i < gluteMotion.vertices.length; i++) {
        const v = gluteMotion.vertices[i]!
        const side = gluteMotion.weights[i]!
        const delta = Math.abs(side) * rise + side * shift
        out[v + 1] = out[v + 1]! + delta
        out[v + 2] = out[v + 2]! - delta * 0.32
      }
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
    posedNormals(piece)
    posedBounds(piece, pelvisInverse)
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
      if (share[v * 2]! !== 0 || share[v * 2 + 1]! !== 0 || w !== 0 || thighSide[v]! !== 0 || gluteMotion.mask[v] || v < piece.seam) moving[v] = 1
    }
    for (const column of piece.columns) for (const v of column) moving[v] = 1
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

  /** The lower trunk's fold for the points of the anatomy (anatomy/fold.ts): the hip shares the skin's vertices have (pelvis.ts `midlineHeldAt`, groin.ts `shareGroin`), the same stages. */
  const lowerFold: LowerFold | undefined = lower
    ? {
        attach(points, wanted) {
          const piece = lower!
          const p = index.get('pelvis')!
          const crotchY = piece.hipY - piece.drop
          const slot = new Int32Array(points.length / 3).fill(-1)
          const rest: number[] = []
          for (let v = 0; v < slot.length; v++) {
            if (!wanted[v]) continue
            const y = points[v * 3 + 1]! - reference[p * 3 + 1]!
            if (y <= crotchY - 2 * piece.drop || y >= piece.top) continue
            slot[v] = rest.length / 3
            rest.push(points[v * 3]! - reference[p * 3]!, y, points[v * 3 + 2]! - reference[p * 3 + 2]!)
          }
          const count = rest.length / 3
          const share = new Float32Array(count * 2)
          const hipX = hipCentres[0]!.x
          // a point from the crotch down is where the skin is the thigh's, turning rigidly with its hip (share 1, the rigid flag and the thigh's side), and above it the trunk's
          const rigid = new Uint8Array(count)
          const thighSide = new Int8Array(count)
          for (let v = 0; v < count; v++) {
            const x = rest[v * 3]!
            if (rest[v * 3 + 1]! <= crotchY) {
              rigid[v] = 1
              thighSide[v] = x > 0 ? 1 : -1
            }
            const held = rigid[v] ? 0 : midlineHeldAt(x, hipX)
            share[v * 2] = x > 0 ? 1 - held : 0
            share[v * 2 + 1] = x < 0 ? 1 - held : 0
          }
          const positions = Float32Array.from(rest)
          shareGroin({ rest: positions, share, thighSide, rigid, copies: [], crotchY, drop: piece.drop }, hipX)
          const cloud = { rest: positions, share, rigid, overTrunk: overTrunkOf(positions), out: new Float32Array(positions.length), active: false }
          foldCloud = cloud
          return {
            slot,
            out: cloud.out,
            setActive(active) {
              cloud.active = active
            },
          }
        },
      }
    : undefined

  /**
   * The seam between the lower trunk and the thoracic piece is one ring of vertices (the lower trunk's top ring is the thoracic piece's bottom ring), and each piece smooths its normals
   * over its own triangles only: each saw one side of the surface at the ring, the two normals differed and the waist read as a line. Both pieces take the one normal of the joined surface
   * there, the mean of the two one-sided ones, in the world of the frame (the two nodes turn differently when the trunk bends).
   */
  const seamRest: Float32Array | undefined = thoracicSkin && lower ? Float32Array.from((thoracicSkin.geometry.getAttribute('normal') as THREE_NS.BufferAttribute).array.slice(0, lower.seam * 3)) : undefined
  const lowerBack = new THREE.Quaternion()
  const upperBack = new THREE.Quaternion()
  /** The four turns of the seam (the pelvis's, the thoracic joint's and their inverses), x y z w each, read once a frame. */
  const seamTurns = new Float64Array(16)
  const seamVector = new Float64Array(3)
  const turnsInto = (q: THREE_NS.Quaternion, offset: number): void => {
    seamTurns[offset] = q.x
    seamTurns[offset + 1] = q.y
    seamTurns[offset + 2] = q.z
    seamTurns[offset + 3] = q.w
  }
  /**
   * `seamVector` turned by the turn at `offset` in `seamTurns`: Vector3.applyQuaternion written out (the same arithmetic in the same order). The seam called Vector3 and BufferAttribute
   * methods with numbers on every vertex (set, setXYZ), and a call the optimiser does not inline boxes each number: when the compiled function was a caller of `apply` (a frame that
   * samples, poses and applies, as the game's and the row's), its budget of inlined bytecode ran out before the seam's calls and each frame allocated some ten kilobytes.
   */
  const turnSeamVector = (offset: number): void => {
    const qx = seamTurns[offset]!
    const qy = seamTurns[offset + 1]!
    const qz = seamTurns[offset + 2]!
    const qw = seamTurns[offset + 3]!
    const vx = seamVector[0]!
    const vy = seamVector[1]!
    const vz = seamVector[2]!
    const tx = 2 * (qy * vz - qz * vy)
    const ty = 2 * (qz * vx - qx * vz)
    const tz = 2 * (qx * vy - qy * vx)
    seamVector[0] = vx + qw * tx + qy * tz - qz * ty
    seamVector[1] = vy + qw * ty + qz * tx - qx * tz
    seamVector[2] = vz + qw * tz + qx * ty - qy * tx
  }
  const LOWER_TURN = 0
  const UPPER_TURN = 4
  const UPPER_BACK = 8
  const LOWER_BACK = 12
  const shareSeamNormals = (): void => {
    if (!lower || !thoracicSkin || !seamRest) return
    const lowerNormals = lower.mesh.geometry.getAttribute('normal') as THREE_NS.BufferAttribute
    const upperNormals = thoracicSkin.geometry.getAttribute('normal') as THREE_NS.BufferAttribute
    const lowerTurn = at('pelvis').quaternion
    const upperTurn = at('thoracic').quaternion
    lowerBack.copy(lowerTurn).invert()
    upperBack.copy(upperTurn).invert()
    turnsInto(lowerTurn, LOWER_TURN)
    turnsInto(upperTurn, UPPER_TURN)
    turnsInto(upperBack, UPPER_BACK)
    turnsInto(lowerBack, LOWER_BACK)
    const lowerArray = lowerNormals.array as Float32Array
    const upperArray = upperNormals.array as Float32Array
    // per vertex, as before: a = the lower piece's normal turned by the pelvis, b = the thoracic rest normal turned by the thoracic joint, a = normalize(a + b), each piece takes a
    // turned back by its own node; the same operations in the same order (Vector3.add, .normalize as times 1 / (length || 1), setXYZ), on numbers that are never passed to a call
    for (let v = 0; v < lower.seam; v++) {
      seamVector[0] = lowerArray[v * 3]!
      seamVector[1] = lowerArray[v * 3 + 1]!
      seamVector[2] = lowerArray[v * 3 + 2]!
      turnSeamVector(LOWER_TURN)
      const ax = seamVector[0]!
      const ay = seamVector[1]!
      const az = seamVector[2]!
      seamVector[0] = seamRest[v * 3]!
      seamVector[1] = seamRest[v * 3 + 1]!
      seamVector[2] = seamRest[v * 3 + 2]!
      turnSeamVector(UPPER_TURN)
      let x = ax + seamVector[0]!
      let y = ay + seamVector[1]!
      let z = az + seamVector[2]!
      const scale = 1 / (Math.sqrt(x * x + y * y + z * z) || 1)
      x = x * scale
      y = y * scale
      z = z * scale
      seamVector[0] = x
      seamVector[1] = y
      seamVector[2] = z
      turnSeamVector(UPPER_BACK)
      upperArray[v * 3] = seamVector[0]!
      upperArray[v * 3 + 1] = seamVector[1]!
      upperArray[v * 3 + 2] = seamVector[2]!
      seamVector[0] = x
      seamVector[1] = y
      seamVector[2] = z
      turnSeamVector(LOWER_BACK)
      lowerArray[v * 3] = seamVector[0]!
      lowerArray[v * 3 + 1] = seamVector[1]!
      lowerArray[v * 3 + 2] = seamVector[2]!
    }
    lowerNormals.needsUpdate = true
    upperNormals.needsUpdate = true
  }
  shareSeamNormals()
  const joinNeck = (() => {
    if (!thoracicSkin || !neckSkin) return undefined
    const trunk = thoracicSkin
    const neck = neckSkin
    const trunkNode = at('thoracic')
    const neckNode = at('neck')
    const count = lowerTop?.length ?? RING_SEGMENTS
    const trunkPosition = trunk.geometry.getAttribute('position')
    const neckPosition = neck.geometry.getAttribute('position')
    const start = trunkPosition.count - count
    const rest = thoracicBase
    const jawWeights = trunk.userData.follow as Float32Array
    const trunkNormal = trunk.geometry.getAttribute('normal')
    const neckNormal = neck.geometry.getAttribute('normal')
    const restNeckNormals = Float32Array.from(neckNormal.array as ArrayLike<number>)
    const toTrunk = new THREE.Matrix4()
    const fromTrunk = new THREE.Matrix4()
    const relative = new THREE.Matrix4()
    const inverseRest = new THREE.Matrix4().makeTranslation(
      trunkNode.position.x - neckNode.position.x,
      trunkNode.position.y - neckNode.position.y,
      trunkNode.position.z - neckNode.position.z,
    )
    const previous = new THREE.Matrix4()
    const jawInTrunk = new THREE.Matrix4()
    const fadeFrom = S.torso.shoulders.height - trunkNode.position.y
    const seamY = rest[start * 3 + 1]!
    /**
     * The share of the shoulder girdle's turn (the clavicle's and, with it, the shoulder blade's, about the sternoclavicular joint) a point of the trunk's skin takes: all of it over
     * those two bones, none on the midline between them, and it dies out under them, at the back from the blade's inferior angle to the piece's lower seam (which follows the ribs), in
     * front from the shoulder joint's height to the chest's (the skin there lies on the ribs). Without it the blade and the clavicle, pulled back, came out of a skin that stayed on the ribs.
     */
    const girdleShareOf = (() => {
      const k = index.get('clavicleL')! * 3
      const j = index.get('shoulderL')! * 3
      const length = Math.hypot(reference[j]! - reference[k]!, reference[j + 1]! - reference[k + 1]!, reference[j + 2]! - reference[k + 2]!)
      const shoulderY = reference[j + 1]! - trunkNode.position.y
      const chestY = S.torso.chest.height - trunkNode.position.y
      const bladeY = shoulderY - SCAPULA_DROP_OF_CLAVICLE * length
      return (x: number, y: number, z: number): number => {
        const back = smooth(0.5 - z / S.torso.shoulders.depth)
        const from = chestY * (1 - back)
        const to = shoulderY + (bladeY - shoulderY) * back
        return smooth(Math.abs(x) / (SCAPULA_BORDER_OF_CLAVICLE * length)) * smooth((y - from) / (to - from))
      }
    })()
    const girdleShares = Float32Array.from({ length: start }, (_, v) => girdleShareOf(rest[v * 3]!, rest[v * 3 + 1]!, rest[v * 3 + 2]!))
    const clavicles = [at('clavicleL'), at('clavicleR')] as const
    const clavicleRest = clavicles.map((node) => new THREE.Matrix4().makeTranslation(
      trunkNode.position.x - node.position.x,
      trunkNode.position.y - node.position.y,
      trunkNode.position.z - node.position.z,
    ))
    const girdle = [new THREE.Matrix4(), new THREE.Matrix4()] as const
    const girdleBefore = [new THREE.Matrix4(), new THREE.Matrix4()] as const
    /** The girdles' turns in the trunk's frame this frame, into `girdle`; whether one changed. */
    const turnGirdles = (): boolean => {
      let changed = false
      for (let h = 0; h < 2; h++) {
        const node = clavicles[h]!
        node.updateMatrix()
        girdle[h]!.copy(fromTrunk).multiply(node.matrix).multiply(clavicleRest[h]!)
        if (girdle[h]!.equals(girdleBefore[h]!)) continue
        girdleBefore[h]!.copy(girdle[h]!)
        changed = true
      }
      return changed
    }
    const neckFirst = Math.floor(rest.findIndex((height, i) => i % 3 === 1 && height > fadeFrom) / 3)
    const first = Math.min(neckFirst, girdleShares.findIndex((share) => share > 0))
    // each vertex's share of the neck's turn, read once: `smooth` called per vertex every frame returned a boxed number when it was not inlined (tests/mannequin-ground.test.ts)
    const neckShares = Float32Array.from({ length: start }, (_, v) => (v < neckFirst ? 0 : smooth((rest[v * 3 + 1]! - fadeFrom) / (seamY - fadeFrom))))
    // the trunk's top over the throat goes with the head as the neck's top does (`followHead`), by the same share at the same height
    const headShares = Float32Array.from({ length: start }, (_, v) => headShareAt(rest[v * 3 + 1]! + trunkNode.position.y - neckNode.position.y))
    const headRestFromTrunk = new THREE.Matrix4().makeTranslation(
      trunkNode.position.x - headNode.position.x,
      trunkNode.position.y - headNode.position.y,
      trunkNode.position.z - headNode.position.z,
    )
    const headInTrunk = new THREE.Matrix4()
    let joined = false
    return (refresh: boolean, jawChanged: boolean): void => {
      trunkNode.updateMatrix()
      neckNode.updateMatrix()
      fromTrunk.copy(trunkNode.matrix).invert()
      toTrunk.copy(fromTrunk).multiply(neckNode.matrix)
      const girdleMoved = turnGirdles()
      if (joined && !refresh && !girdleMoved && previous.equals(toTrunk)) return
      previous.copy(toTrunk)
      relative.copy(toTrunk).multiply(inverseRest)
      headNode.updateMatrix()
      headInTrunk.copy(fromTrunk).multiply(headNode.matrix).multiply(headRestFromTrunk)
      if (jawWasOpen) jawInTrunk.copy(fromTrunk).multiply(jawMotion).multiply(trunkNode.matrix)
      // in numbers, the matrices' elements read once: no call per vertex (see `smoothNormals`)
      const r = relative.elements
      const h = headInTrunk.elements
      const j = jawInTrunk.elements
      const left = girdle[0].elements
      const right = girdle[1].elements
      const out = trunkPosition.array as Float32Array
      for (let v = first; v < start; v++) {
        const x0 = rest[v * 3]!
        const y0 = rest[v * 3 + 1]!
        const z0 = rest[v * 3 + 2]!
        const weight = neckShares[v]!
        let x = x0 + (r[0]! * x0 + r[4]! * y0 + r[8]! * z0 + r[12]! - x0) * weight
        let y = y0 + (r[1]! * x0 + r[5]! * y0 + r[9]! * z0 + r[13]! - y0) * weight
        let z = z0 + (r[2]! * x0 + r[6]! * y0 + r[10]! * z0 + r[14]! - z0) * weight
        // what the neck does not take of the point goes with the girdle under it, by its share
        const held = girdleShares[v]! * (1 - weight)
        if (held > 0) {
          const g = x0 > 0 ? left : right
          x += (g[0]! * x0 + g[4]! * y0 + g[8]! * z0 + g[12]! - x0) * held
          y += (g[1]! * x0 + g[5]! * y0 + g[9]! * z0 + g[13]! - y0) * held
          z += (g[2]! * x0 + g[6]! * y0 + g[10]! * z0 + g[14]! - z0) * held
        }
        const share = headShares[v]!
        if (share > 0) {
          x += (h[0]! * x0 + h[4]! * y0 + h[8]! * z0 + h[12]! - x) * share
          y += (h[1]! * x0 + h[5]! * y0 + h[9]! * z0 + h[13]! - y) * share
          z += (h[2]! * x0 + h[6]! * y0 + h[10]! * z0 + h[14]! - z) * share
        }
        if (jawWasOpen) {
          const jw = jawWeights[v]!
          const jx = j[0]! * x + j[4]! * y + j[8]! * z + j[12]!
          const jy = j[1]! * x + j[5]! * y + j[9]! * z + j[13]!
          const jz = j[2]! * x + j[6]! * y + j[10]! * z + j[14]!
          x += (jx - x) * jw
          y += (jy - y) * jw
          z += (jz - z) * jw
        }
        out[v * 3] = x
        out[v * 3 + 1] = y
        out[v * 3 + 2] = z
      }
      // the seam read and written straight in the arrays: BufferAttribute.getX and setXYZ are calls that boxed their numbers whenever they were not inlined (tests/mannequin-ground.test.ts)
      const neckPositions = neckPosition.array as Float32Array
      const m = toTrunk.elements
      for (let k = 0; k < count; k++) {
        const x = neckPositions[k * 3]!
        const y = neckPositions[k * 3 + 1]!
        const z = neckPositions[k * 3 + 2]!
        out[(start + k) * 3] = m[0]! * x + m[4]! * y + m[8]! * z + m[12]!
        out[(start + k) * 3 + 1] = m[1]! * x + m[5]! * y + m[9]! * z + m[13]!
        out[(start + k) * 3 + 2] = m[2]! * x + m[6]! * y + m[10]! * z + m[14]!
      }
      trunkPosition.needsUpdate = true
      smoothNormals(trunk.geometry)
      const neckNormals = neckNormal.array as Float32Array
      const trunkNormals = trunkNormal.array as Float32Array
      for (let k = 0; k < count; k++) {
        const n = k * 3
        const t = (start + k) * 3
        if (jawChanged) {
          restNeckNormals[n] = neckNormals[n]!
          restNeckNormals[n + 1] = neckNormals[n + 1]!
          restNeckNormals[n + 2] = neckNormals[n + 2]!
        }
        // the neck's normal turned into the trunk's frame (the neck's turn: the rotation of `toTrunk`), averaged with the trunk's, and turned back for the neck
        const rx = restNeckNormals[n]!
        const ry = restNeckNormals[n + 1]!
        const rz = restNeckNormals[n + 2]!
        let x = m[0]! * rx + m[4]! * ry + m[8]! * rz + trunkNormals[t]!
        let y = m[1]! * rx + m[5]! * ry + m[9]! * rz + trunkNormals[t + 1]!
        let z = m[2]! * rx + m[6]! * ry + m[10]! * rz + trunkNormals[t + 2]!
        const length = Math.sqrt(x * x + y * y + z * z) || 1
        x /= length
        y /= length
        z /= length
        trunkNormals[t] = x
        trunkNormals[t + 1] = y
        trunkNormals[t + 2] = z
        neckNormals[n] = m[0]! * x + m[1]! * y + m[2]! * z
        neckNormals[n + 1] = m[4]! * x + m[5]! * y + m[6]! * z
        neckNormals[n + 2] = m[8]! * x + m[9]! * y + m[10]! * z
      }
      neckNormal.needsUpdate = true
      trunkNormal.needsUpdate = true
      joined = true
    }
  })()
  if (adultFemale && intimateParts && lower) {
    pelvic?.deform(lower.mesh.geometry.getAttribute('position').array as Float32Array)
    posedNormals(lower)
  }
  const nodeOf = defs.map((def) => nodes.get(def.id)!)

  skinAtRest.skin = restSkinOf(root)
  const shot = createMannequinShot(THREE, root, nodes)
  const holes = createBulletHoles(THREE, shot.restPieces)
  fractures = createMannequinFractures(THREE, root, nodes)
  const organs = createMannequinOrgans(THREE, skeleton, root, nodes)
  const shadow = options.shadow ? createBodyShadow(THREE, skeleton, nodes) : null
  if (shadow) root.add(shadow.mesh)
  // found by the warm-up of any host that draws the body: the bullet holes' programs are linked at load, not at the first shot
  root.userData[WARM_UP_PROBES_KEY] = () => {
    const probes = holes.warmUpProbes()
    if (!probes) return null
    const bone = fractures.probe()
    const group = probes.group as THREE_NS.Group
    group.add(bone)
    return {
      group,
      dispose: () => {
        bone.geometry.dispose()
        probes.dispose()
      },
    }
  }
  const tissueMotion = m.age >= 18 ? createSoftTissueMotion(skeleton) : undefined
  const made: Mannequin = {
    root,
    nodes,
    layers,
    footWidth,
    shot,
    holes,
    fractures,
    organs,
    get hairAnchors() {
      return anchors
    },
    apply(posed, inhale, bounce = 0, sway = 0, frameSeconds = 0) {
      if (tissueMotion) {
        const motion = tissueMotion(posed, root.position.y, frameSeconds)
        if (motion.bounce !== 0) bounce = Math.max(-1, Math.min(1, bounce + motion.bounce))
        if (motion.sway !== 0) sway = Math.max(-1, Math.min(1, sway + motion.sway))
      }
      // read straight from the posed arrays: passing each number to set() boxed it whenever the call was not inlined
      for (let i = 0; i < count; i++) {
        const node = nodeOf[i]!
        node.position.fromArray(posed.position, i * 3)
        node.quaternion.fromArray(posed.orientation, i * 4)
      }
      // first the jaw (it bends the trunk's top too), then the lower trunk, whose seam normals are the thoracic piece's (shareSeamNormals)
      // a call only while the jaw is open or shutting: with the jaw shut (the walk, every sequence but the jaw's) the frame does not spend the optimiser's inlining on it
      // first the neck's upper skin goes with the head, then the jaw bends it and the face from there
      const headMoved = followHead()
      const jawChanged = jawWasOpen || posed.angles[jawAngle] !== 0
      if (jawChanged) bendJaw()
      const chestChanged = chestMotion !== undefined && (bounce !== priorBounce || sway !== priorSway)
      if (chestChanged) moveChest(bounce, sway)
      joinNeck?.(jawChanged || chestChanged || headMoved, jawChanged || headMoved)
      if (lower) {
        skinLower(lower, bounce, sway)
        shareSeamNormals()
      }
      jointSkins?.follow()
      if (hairGravity) {
        // the pull of gravity in the head's frame: the world's down turned by the head's orientation (the middle row of its matrix), read without allocating: Math.hypot boxes its numbers
        headNode.updateWorldMatrix(true, false)
        const e = headNode.matrixWorld.elements
        const length = Math.sqrt(e[1]! * e[1]! + e[5]! * e[5]! + e[9]! * e[9]!)
        const gravity = hairGravity.gravity
        gravity[0] = -e[1]! / length
        gravity[1] = -e[5]! / length
        gravity[2] = -e[9]! / length
        hairGravity.follow()
      }
      anatomy.follow(posed, inhale)
      layers.update(posed)
      shadow?.follow()
    },
    setEyelids,
    setHair,
    setLayers: (flags) => layers.set(flags),
    setLevel,
    get level() {
      return level
    },
    levelReady: () => anatomy.ready(),
    setBreath: (depth) => anatomy.setBreath(depth),
    dispose() {
      anatomy.dispose()
      fractures?.dispose()
      root.parent?.remove(root)
      if (areolaMaterial && !areolaMaterial.map) {
        areolaMap?.dispose()
        areolaRelief?.dispose()
      }
      discardObject3D(root)
      kit.materials.clear()
    },
  }
  BY_ROOT.set(root, made)
  return made
}

const BY_ROOT = new WeakMap<THREE_NS.Object3D, Mannequin>()
/** The mannequin whose `root` this object is, if it is one: what a ray through a whole scene reads each body by. */
export const mannequinOfRoot = (object: THREE_NS.Object3D): Mannequin | undefined => BY_ROOT.get(object)
