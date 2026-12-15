/**
 * The landmarks of the BodyParts3D body, measured on its meshes, and the frame of each group of pieces (the BodyParts3D side of the registration; the body's side is
 * anatomy/register.ts in game-characters-three). Every landmark is a joint centre or a bony point of the kit's skeleton, found on the bone that carries it:
 * - the hip and the shoulder: the centre of the sphere fitted to the femoral and the humeral head;
 * - the knee and the elbow: the midpoint of the epicondyles (the extremes across the bone's distal end), the line between them is the hinge;
 * - the ankle: the midpoint of the malleoli (the lowest points of the tibia's medial side and of the fibula); the wrist: of the radial and the ulnar styloid;
 * - the metacarpophalangeal and interphalangeal joints: the midpoint of the head of one bone and the base of the next (the ends of each bone along its own axis);
 * - the spine: the centre of the intervertebral disc of each joint of the kit (L5-S1, T12-L1, C7-T1) and the occipital condyles for the skull base.
 * The skin (never drawn) gives the trunk, neck and head profiles and the floor.
 */
import type { V3 } from './math.ts'
import { add, band, centroid, cross, dot, extreme, length, mid, normalize, orthogonal, pointsOf, principalAxis, rotateAbout, scale, sphereFit, sub } from './math.ts'
import type { ObjMesh } from './obj.ts'
import type { GroupId, Part } from './parts.ts'

export type Frame = {
  readonly origin: V3
  /** Unit vectors: `across` (to the left of the body, or lateral), `along` (to the distal joint), `forward` = across x along. */
  readonly across: V3
  readonly along: V3
  readonly forward: V3
}

/** A profile of the skin around a group's axis: for each share `t` of its length, the distance from the axis to the skin across (left), in front and behind. */
export type Profile = { readonly t: readonly number[]; readonly across: readonly number[]; readonly inner: readonly number[]; readonly front: readonly number[]; readonly back: readonly number[] }

export type GroupFrame = Frame & {
  /** Reference lengths of the BodyParts3D body the group scales by (metres), named as the body's side reads them. */
  readonly refs: Readonly<Record<string, number>>
  /** Points of the group in its own frame (across, along, forward), metres. */
  readonly points?: Readonly<Record<string, V3>>
  readonly profile?: Profile
}

const UP: V3 = [0, 1, 0]
const LEFT: V3 = [1, 0, 0]
const FORWARD: V3 = [0, 0, 1]

const frameOf = (origin: V3, distal: V3, acrossHint: V3): Frame => {
  const along = normalize(sub(distal, origin))
  const across = orthogonal(acrossHint, along)
  return { origin, across, along, forward: cross(across, along) }
}

/** A point in a frame's coordinates (across, along, forward). */
export const inFrame = (frame: Frame, p: V3): V3 => {
  const d = sub(p, frame.origin)
  return [dot(d, frame.across), dot(d, frame.along), dot(d, frame.forward)]
}

/** The two ends of a long bone along its main axis (`hint` points to its distal end): the centroids of the first and last `share` of it. */
const endsOf = (points: readonly V3[], hint: V3, share: number): { readonly proximal: V3; readonly distal: V3; readonly axis: V3 } => {
  const axis = principalAxis(points, hint)
  return { proximal: centroid(band(points, axis, 0, share)), distal: centroid(band(points, axis, 1 - share, 1)), axis }
}

/** The epicondyles of a long bone's distal end: the extremes across it (`acrossHint`, lateral) of its last `share` (`axis` points to the distal end). */
const epicondylesOf = (points: readonly V3[], axis: V3, acrossHint: V3, share: number): { readonly medial: V3; readonly lateral: V3 } => {
  const end = band(points, axis, 1 - share, 1)
  const across = orthogonal(acrossHint, axis)
  return { medial: extreme(end, scale(across, -1)), lateral: extreme(end, across) }
}

/** The head of a long bone: the sphere fitted to the points of its proximal `share` (`axis` points to the distal end) that lie on its medial side. */
const headOf = (points: readonly V3[], axis: V3, share: number): { readonly centre: V3; readonly radius: number } => {
  const top = band(points, axis, 0, share)
  const medial = Math.min(...top.map((p) => p[0]))
  const lateral = Math.max(...top.map((p) => p[0]))
  return sphereFit(top.filter((p) => p[0] < medial + 0.45 * (lateral - medial)))
}

type Segment2 = readonly [number, number, number, number]

/** The skin cut by the plane through `frame` at `along` = `at`: segments in (across, forward). */
const sliceOf = (skin: ObjMesh, frame: Frame, at: number): Segment2[] => {
  const segments: Segment2[] = []
  const { positions: p, indices } = skin
  const coord = (i: number): V3 => inFrame(frame, [p[i * 3]!, p[i * 3 + 1]!, p[i * 3 + 2]!])
  for (let t = 0; t < indices.length; t += 3) {
    const corners = [coord(indices[t]!), coord(indices[t + 1]!), coord(indices[t + 2]!)]
    const crossings: [number, number][] = []
    for (let k = 0; k < 3; k++) {
      const a = corners[k]!
      const b = corners[(k + 1) % 3]!
      if (a[1] - at === 0 && b[1] - at === 0) continue
      if ((a[1] - at) * (b[1] - at) > 0) continue
      const s = (at - a[1]) / (b[1] - a[1])
      if (!(s >= 0 && s <= 1)) continue
      crossings.push([a[0] + s * (b[0] - a[0]), a[2] + s * (b[2] - a[2])])
    }
    if (crossings.length >= 2) segments.push([crossings[0]![0], crossings[0]![1], crossings[1]![0], crossings[1]![1]])
  }
  return segments
}

/** The nearest crossing of the ray from (0, 0) along (dx, dz) with the segments. */
const rayDistance = (segments: readonly Segment2[], dx: number, dz: number): number => {
  let best = Number.POSITIVE_INFINITY
  for (const [x1, z1, x2, z2] of segments) {
    const ex = x2 - x1
    const ez = z2 - z1
    const det = dx * -ez - dz * -ex
    if (Math.abs(det) < 1e-15) continue
    const r = (x1 * -ez - z1 * -ex) / det
    const s = (dx * z1 - dz * x1) / det
    if (r > 0 && s >= 0 && s <= 1 && r < best) best = r
  }
  return best
}

const profileOf = (skin: ObjMesh, frame: Frame, length: number, from: number, to: number, step: number): Profile => {
  const t: number[] = []
  const across: number[] = []
  const inner: number[] = []
  const front: number[] = []
  const back: number[] = []
  for (let s = from; s <= to + 1e-9; s += step) {
    const segments = sliceOf(skin, frame, s * length)
    t.push(Number(s.toFixed(4)))
    across.push(rayDistance(segments, 1, 0))
    inner.push(rayDistance(segments, -1, 0))
    front.push(rayDistance(segments, 0, 1))
    back.push(rayDistance(segments, 0, -1))
  }
  return { t, across, inner, front, back }
}

export type Landmarks = {
  readonly frames: Readonly<Record<GroupId, GroupFrame>>
  /** Pieces whose rest pose the measuring changed (the radius and its pronation), by part id: the positions to write instead of the file's. */
  readonly moved: ReadonlyMap<string, Float64Array>
  /** Named points, for the report. */
  readonly points: Readonly<Record<string, V3>>
  /**
   * The turn that brought the radius and the hand from BodyParts3D's supination to the kit's neutral forearm: about `axis` through `centre` (the radial head to the ulnar head) by
   * `angle` radians, over `length` (the share along it from the radial head goes 0 to 1). The muscles of the forearm turn with it by that share (pack.ts).
   */
  readonly pronation: { readonly centre: V3; readonly axis: V3; readonly angle: number; readonly length: number }
  /** The jaw's hinge: the top of the mandible's condyle, where the muscles of the jaw change from the skull to the mandible. */
  readonly condyle: V3
}

const FINGER_IDS = ['index', 'middle', 'ring', 'little'] as const

/** The groups that turn with the radius when the forearm of BodyParts3D is brought from supination to the kit's neutral rest: the radius and the whole hand. */
const PRONATED = /^(radius|hand|thumb|index|middle|ring|little)/

export const measureLandmarks = (parts: readonly Part[], pieces: ReadonlyMap<string, ObjMesh>, skin: ObjMesh): Landmarks => {
  const moved = new Map<string, Float64Array>()
  const pts = (id: string): V3[] => {
    const mesh = pieces.get(id)
    if (!mesh) throw new Error(`landmarks: no piece "${id}"`)
    return pointsOf(moved.get(id) ?? mesh.positions)
  }
  const DOWN: V3 = [0, -1, 0]
  // ---- leg
  const femur = pts('femur')
  const femurAxis = principalAxis(femur, DOWN)
  const femoralHead = headOf(femur, femurAxis, 0.14)
  const knee = epicondylesOf(femur, femurAxis, LEFT, 0.08)
  const kneeC = mid(knee.medial, knee.lateral)
  const hipC = femoralHead.centre
  const tibia = pts('tibia')
  const tibiaAxis = principalAxis(tibia, DOWN)
  const tibiaEnd = band(tibia, tibiaAxis, 0.94, 1)
  const medialMalleolus = extreme(tibiaEnd, add(DOWN, scale(LEFT, -0.5)))
  const lateralMalleolus = extreme(pts('fibula'), DOWN)
  const ankleC = mid(medialMalleolus, lateralMalleolus)
  const metatarsalHead = (n: string): V3 => endsOf(pts(`metatarsal_${n}`), FORWARD, 0.15).distal
  const ball = mid(metatarsalHead('first'), metatarsalHead('fifth'))
  const skinPoints = pointsOf(skin.positions)
  const floor = Math.min(...skinPoints.map((p) => p[1]))
  const footSkin = skinPoints.filter((p) => p[0] > 0 && p[1] < floor + 0.06)
  const toeTip = extreme(footSkin, FORWARD)
  const atBall = footSkin.filter((p) => Math.abs(p[2] - ball[2]) < 0.01)
  const footBreadth = Math.max(...atBall.map((p) => p[0])) - Math.min(...atBall.map((p) => p[0]))
  const footAcross = sub(metatarsalHead('fifth'), metatarsalHead('first'))
  // ---- arm
  const humerus = pts('humerus')
  const humerusAxis = principalAxis(humerus, DOWN)
  const humeralHead = headOf(humerus, humerusAxis, 0.12)
  const elbow = epicondylesOf(humerus, humerusAxis, LEFT, 0.1)
  const elbowC = mid(elbow.medial, elbow.lateral)
  const shoulderC = humeralHead.centre
  const ulna = pts('ulna')
  const ulnaEnds = endsOf(ulna, DOWN, 0.06)
  const ulnarStyloid = extreme(ulna, ulnaEnds.axis)
  // the forearm of BodyParts3D is in supination (palm forward, the anatomical position); the kit's rest pose is the neutral forearm (palm to the thigh, thumb forward). The radius
  // and the hand are turned about the pronation axis (the radial head to the ulnar head) until the radial styloid lies in front of the ulna's, as in the kit's rest pose, and every
  // landmark of the hand is measured after the turn
  const radiusRaw = pts('radius')
  const radiusEnds = endsOf(radiusRaw, DOWN, 0.06)
  const radialHead = radiusEnds.proximal
  const ulnarHead = ulnaEnds.distal
  const pronationAxis = normalize(sub(ulnarHead, radialHead))
  const styloidRaw = extreme(radiusRaw, radiusEnds.axis)
  const pronation = (() => {
    const across = orthogonal(sub(styloidRaw, ulnarStyloid), pronationAxis)
    const wanted = orthogonal(FORWARD, pronationAxis)
    return Math.atan2(dot(cross(across, wanted), pronationAxis), dot(across, wanted))
  })()
  for (const part of parts) {
    if (!PRONATED.test(part.group)) continue
    const raw = pts(part.id)
    const turned = new Float64Array(raw.length * 3)
    raw.forEach((p, i) => turned.set(rotateAbout(p, radialHead, pronationAxis, pronation), i * 3))
    moved.set(part.id, turned)
  }
  const radialStyloid = rotateAbout(styloidRaw, radialHead, pronationAxis, pronation)
  const wristC = mid(radialStyloid, ulnarStyloid)
  // ---- hand: each joint the midpoint of the head of one bone and the base of the next, along the bone's own axis
  const bone = (id: string, hint: V3) => endsOf(pts(id), hint, 0.12)
  const metacarpal = { index: bone('metacarpal_second', DOWN), middle: bone('metacarpal_third', DOWN), ring: bone('metacarpal_fourth', DOWN), little: bone('metacarpal_fifth', DOWN) }
  const finger = Object.fromEntries(
    FINGER_IDS.map((f) => {
      const proximal = bone(`${f}_proximal`, metacarpal[f].axis)
      const middle = bone(`${f}_middle`, proximal.axis)
      const distalPoints = pts(`${f}_distal`)
      const distal = endsOf(distalPoints, middle.axis, 0.12)
      return [f, { mcp: mid(metacarpal[f].distal, proximal.proximal), pip: mid(proximal.distal, middle.proximal), dip: mid(middle.distal, distal.proximal), tip: extreme(distalPoints, distal.axis) }]
    }),
  ) as Record<(typeof FINGER_IDS)[number], { mcp: V3; pip: V3; dip: V3; tip: V3 }>
  const thumbMetacarpal = bone('metacarpal_first', DOWN)
  const thumbProximal = bone('thumb_proximal', thumbMetacarpal.axis)
  const thumbDistalPoints = pts('thumb_distal')
  const thumbDistal = endsOf(thumbDistalPoints, thumbProximal.axis, 0.12)
  const thumb = { cmc: thumbMetacarpal.proximal, mcp: mid(thumbMetacarpal.distal, thumbProximal.proximal), ip: mid(thumbProximal.distal, thumbDistal.proximal), tip: extreme(thumbDistalPoints, thumbDistal.axis) }
  const handAcross = sub(finger.index.mcp, finger.little.mcp)
  // ---- spine and skull
  const discCentre = (id: string): V3 => centroid(pts(id))
  const l5s1 = discCentre('disc_l5')
  const t12l1 = discCentre('disc_t12')
  const c7t1 = discCentre('disc_c7')
  const occipital = pts('occipital')
  const occipitalLow = Math.min(...occipital.map((p) => p[1]))
  const headJoint = centroid(occipital.filter((p) => Math.abs(p[0]) < 0.03 && p[1] < occipitalLow + 0.006))
  const hipMid: V3 = [0, hipC[1], hipC[2]]
  // ---- shoulder girdle
  const clavicle = pts('clavicle')
  const clavicleLow = Math.min(...clavicle.map((p) => p[0]))
  const sternoclavicular = centroid(clavicle.filter((p) => p[0] < clavicleLow + 0.01))
  // ---- head skin: vertex, chin, breadth, front (glabella) and back (opisthocranion)
  const headSkin = skinPoints.filter((p) => p[1] > headJoint[1] - 0.12)
  const vertex = Math.max(...headSkin.map((p) => p[1]))
  const mandible = pts('mandible')
  const menton = extreme(mandible.filter((p) => Math.abs(p[0]) < 0.01), DOWN)
  const chinSkin = Math.min(...headSkin.filter((p) => Math.abs(p[0]) < 0.01 && p[2] > menton[2] - 0.01 && p[2] < menton[2] + 0.02).map((p) => p[1]))
  const cranium = headSkin.filter((p) => p[1] > headJoint[1] + 0.03)
  const headBreadth = 2 * Math.max(...cranium.map((p) => Math.abs(p[0])))
  const glabella = Math.max(...headSkin.filter((p) => Math.abs(p[0]) < 0.015 && p[1] > headJoint[1] + 0.045 && p[1] < headJoint[1] + 0.075).map((p) => p[2]))
  const opisthocranion = Math.min(...cranium.filter((p) => Math.abs(p[0]) < 0.03).map((p) => p[2]))
  // ---- the face's skin landmarks, the ones the kit draws its face from (faceLandmarksOf and head.ts: the K16S heights and depths, the bizygomatic and bigonial breadths)
  // the midline's front profile: the front-most skin point of each 2 mm band of height, ahead of the head joint
  const profile = headSkin
    .filter((p) => Math.abs(p[0]) < 0.006 && p[2] > headJoint[2])
    .reduce((bands, p) => {
      const k = Math.round((p[1] - headJoint[1]) / 0.002)
      if (!bands.has(k) || bands.get(k)![2] < p[2]) bands.set(k, p)
      return bands
    }, new Map<number, V3>())
  const front = [...profile.values()]
  const within = (from: number, to: number): V3[] => front.filter((p) => p[1] >= from && p[1] <= to)
  const pronasale = extreme(within(headJoint[1] - 0.03, headJoint[1] + 0.05), FORWARD)
  // the gnathion: the chin's front-most and lowest point (half-way round the chin, ahead and down), over the chin's bottom (under it the profile is the throat's)
  const gnathion = extreme(within(chinSkin - 0.002, pronasale[1] - 0.03), [0, -Math.SQRT1_2, Math.SQRT1_2])
  // the subnasale and the nasion: the deepest point of the profile right under the nose's tip and over it; the glabella: the front-most over the nasion
  const subnasale = extreme(within(pronasale[1] - 0.02, pronasale[1] - 0.008), scale(FORWARD, -1))
  const nasion = extreme(within(pronasale[1] + 0.03, headJoint[1] + 0.075), scale(FORWARD, -1))
  const glabellaPoint = extreme(within(nasion[1], nasion[1] + 0.03), FORWARD)
  // the zygion: the skin's widest point beside the zygomatic bone's most lateral one, ahead of the ear; the gonion: the skin's breadth over the mandible's angle
  const zygomaticBone = extreme(pts('zygomatic'), LEFT)
  const zygion = extreme(headSkin.filter((p) => Math.abs(p[1] - zygomaticBone[1]) < 0.005 && p[2] > zygomaticBone[2] - 0.025), LEFT)
  const gonionBone = extreme(mandible.filter((p) => p[0] > 0), [0, -Math.SQRT1_2, -Math.SQRT1_2])
  const gonion = extreme(headSkin.filter((p) => Math.abs(p[1] - gonionBone[1]) < 0.005 && Math.abs(p[2] - gonionBone[2]) < 0.01), LEFT)

  // ---- frames
  const limb = (origin: V3, distal: V3, acrossHint: V3, refs: Record<string, number>, points?: Record<string, V3>): GroupFrame => {
    const frame = frameOf(origin, distal, acrossHint)
    return { ...frame, refs: { length: length(sub(distal, origin)), ...refs }, ...(points ? { points: Object.fromEntries(Object.entries(points).map(([k, p]) => [k, inFrame(frame, p)])) } : {}) }
  }
  /** A long bone of a limb, with the skin around it along its length (the body caps the bone's breadth by its own limb's section there). */
  const longBone = (origin: V3, distal: V3, acrossHint: V3, refs: Record<string, number>, points?: Record<string, V3>): GroupFrame => {
    const frame = limb(origin, distal, acrossHint, refs, points)
    return { ...frame, profile: profileOf(skin, frame, frame.refs.length!, 0, 1, 0.1) }
  }
  const kneeAcross = sub(knee.lateral, knee.medial)
  const elbowAcross = sub(elbow.lateral, elbow.medial)
  const biepicondylarFemur = length(kneeAcross)
  const biepicondylarHumerus = length(elbowAcross)
  const bimalleolar = length(sub(lateralMalleolus, medialMalleolus))
  const bistyloid = length(sub(radialStyloid, ulnarStyloid))
  const handBreadth = length(handAcross)
  const ankleHeight = ankleC[1] - floor
  /**
   * BodyParts3D's man stands with his arms against his trunk from the armpit down to the waist: there the skin is one surface round the trunk and the arm, and the ray across
   * from the axis meets the arm's outer skin (the chest's half-breadth jumps from 15.4 to 23.9 cm at the armpit, 48 cm across with both arms, against the 31 cm of the chest just
   * under it). The kit's chest breadth is the trunk's alone (`sections.torso.chest`), so a level whose across crossing lies past the humerus's medial surface takes, instead,
   * the rib cage's half-breadth there plus the soft tissue over the ribs (skin less ribs) at the highest level of the profile the arm stays clear of. The right side (`inner`)
   * is read against the left humerus mirrored: the man's two sides mirror each other.
   */
  const humerusPoints = pts('humerus')
  const ribPoints = parts.filter((part) => part.group === 'thorax' && part.layer === 'bone' && /^rib\d+$/.test(part.id)).flatMap((part) => pts(part.id))
  const armFree = (frame: Frame, L: number, profile: Profile): Profile => {
    const band = (points: readonly V3[], at: number): V3[] => points.map((p) => inFrame(frame, p)).filter((q) => Math.abs(q[1] - at) < 0.01)
    const fix = (values: readonly number[], sign: 1 | -1): number[] => {
      const out = [...values]
      const ribsAt = (k: number): number => Math.max(-Infinity, ...band(ribPoints, profile.t[k]! * L).map((q) => q[0] * sign))
      const humerusAt = (k: number): number => Math.min(Infinity, ...band(humerusPoints, profile.t[k]! * L).map((q) => Math.abs(q[0])))
      const touched = values.map((v, k) => Number.isFinite(v) && v > humerusAt(k))
      if (!touched.some(Boolean)) return out
      // the soft tissue over the ribs at the highest clean level that has ribs, under the first touched one
      const first = touched.indexOf(true)
      let tissue: number | undefined
      for (let k = first - 1; k >= 0 && tissue === undefined; k--) if (Number.isFinite(ribsAt(k))) tissue = values[k]! - ribsAt(k)
      touched.forEach((hit, k) => {
        if (!hit) return
        const ribs = ribsAt(k)
        // with no ribs at the level or no clean level under it (the shoulder's levels of the neck's profile) nothing reads the trunk: the level stays out of the profile
        out[k] = Number.isFinite(ribs) && tissue !== undefined ? ribs + tissue : Number.POSITIVE_INFINITY
      })
      return out
    }
    return { ...profile, across: fix(profile.across, 1), inner: fix(profile.inner, -1) }
  }
  const trunk = (origin: V3, distal: V3, from: number, to: number, refs: Record<string, number> = {}): GroupFrame => {
    const frame = frameOf(origin, distal, LEFT)
    const L = length(sub(distal, origin))
    return { ...frame, refs: { length: L, ...refs }, profile: armFree(frame, L, profileOf(skin, frame, L, from, to, 0.05)) }
  }
  const head = (): GroupFrame => ({
    origin: headJoint,
    across: LEFT,
    along: UP,
    forward: FORWARD,
    refs: {
      up: vertex - headJoint[1],
      down: headJoint[1] - chinSkin,
      across: headBreadth / 2,
      front: glabella - headJoint[2],
      back: headJoint[2] - opisthocranion,
      // the face (heights and depths from the head joint, half-breadths from the midline)
      glabellaY: glabellaPoint[1] - headJoint[1],
      nasionY: nasion[1] - headJoint[1],
      nasionZ: nasion[2] - headJoint[2],
      subnasaleY: subnasale[1] - headJoint[1],
      subnasaleZ: subnasale[2] - headJoint[2],
      gnathionY: gnathion[1] - headJoint[1],
      gnathionZ: gnathion[2] - headJoint[2],
      zygionY: zygion[1] - headJoint[1],
      zygionX: zygion[0],
      gonionY: gonion[1] - headJoint[1],
      gonionX: gonion[0],
    },
  })
  const fingerFrames = Object.fromEntries(
    FINGER_IDS.flatMap((f) => {
      const j = finger[f]
      return [
        [`${f}Proximal`, limb(j.mcp, j.pip, handAcross, {})],
        [`${f}Middle`, limb(j.pip, j.dip, handAcross, {})],
        [`${f}Distal`, limb(j.dip, j.tip, handAcross, {})],
      ]
    }),
  ) as Record<`${(typeof FINGER_IDS)[number]}${'Proximal' | 'Middle' | 'Distal'}`, GroupFrame>
  const thoraxFrame = trunk(t12l1, c7t1, -0.2, 1.2)
  // the sternal notch (the top of the manubrium, on the midline) and the sternoclavicular joint, in the thorax's frame: the body places them by its own suprasternale height
  const manubrium = pts('manubrium')
  const notch = extreme(manubrium.filter((p) => Math.abs(p[0]) < 0.006), add(UP, scale(FORWARD, 0.3)))
  const thorax: GroupFrame = { ...thoraxFrame, points: { notch: inFrame(thoraxFrame, notch), sternoclavicular: inFrame(thoraxFrame, sternoclavicular) } }
  const frames: Record<GroupId, GroupFrame> = {
    pelvis: trunk(hipMid, l5s1, -0.9, 2.4, { hipSpacing: 2 * hipC[0] }),
    lumbar: trunk(l5s1, t12l1, -0.5, 1.5),
    thorax,
    neck: trunk(c7t1, headJoint, -0.3, 1.1),
    skull: head(),
    mandible: head(),
    // the shoulder girdle: from the sternoclavicular joint (placed on the body with the thorax) to the shoulder joint, hanging from the clavicle's joint
    girdle: limb(sternoclavicular, shoulderC, UP, {}),
    humerus: longBone(shoulderC, elbowC, elbowAcross, { proximal: 2 * humeralHead.radius, distal: biepicondylarHumerus }),
    ulna: longBone(elbowC, wristC, elbowAcross, { proximal: biepicondylarHumerus, distal: bistyloid }, { radialHead, ulnarHead }),
    radius: longBone(elbowC, wristC, elbowAcross, { proximal: biepicondylarHumerus, distal: bistyloid }, { radialHead, ulnarHead }),
    hand: limb(wristC, finger.middle.mcp, handAcross, { breadth: handBreadth }),
    thumbMetacarpal: limb(thumb.cmc, thumb.mcp, handAcross, {}),
    thumbProximal: limb(thumb.mcp, thumb.ip, handAcross, {}),
    thumbDistal: limb(thumb.ip, thumb.tip, handAcross, {}),
    ...fingerFrames,
    femur: longBone(hipC, kneeC, kneeAcross, { proximal: 2 * femoralHead.radius, distal: biepicondylarFemur }),
    shank: longBone(kneeC, ankleC, kneeAcross, { proximal: biepicondylarFemur, distal: bimalleolar }),
    foot: longBone(ankleC, ball, footAcross, { breadth: footBreadth, height: ankleHeight }),
    toes: limb(ball, toeTip, footAcross, { breadth: footBreadth, height: ankleHeight }),
  }
  const condyle = extreme(mandible.filter((p) => p[0] > 0), [0, Math.SQRT1_2, -Math.SQRT1_2])
  return {
    frames,
    moved,
    pronation: { centre: radialHead, axis: pronationAxis, angle: pronation, length: length(sub(ulnarHead, radialHead)) },
    condyle,
    points: {
      hipC, kneeC, ankleC, ball, toeTip, shoulderC, elbowC, wristC, radialStyloid, ulnarStyloid, l5s1, t12l1, c7t1, headJoint, sternoclavicular, notch, menton,
      femoralHeadRadius: [femoralHead.radius, 0, 0], humeralHeadRadius: [humeralHead.radius, 0, 0], pronationDeg: [(pronation * 180) / Math.PI, 0, 0], floor: [0, floor, 0],
      thumbCmc: thumb.cmc, indexMcp: finger.index.mcp, middleMcp: finger.middle.mcp, littleMcp: finger.little.mcp, middleTip: finger.middle.tip,
    },
  }
}
