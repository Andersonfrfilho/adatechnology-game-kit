import { skeleton as pure } from '@adatechnology/game-characters'
import type { MuscleRegion } from '@adatechnology/game-characters'

import type { AnatomyAsset, AnatomyGroup, AnatomyProfile, V3 } from './asset-types'

/**
 * The registration of the anatomy pieces on a body (spec 027, niveis-musculos-orgaos.md): each group of pieces of BodyParts3D comes in its own frame, measured on the BodyParts3D
 * meshes (tools/anatomy-asset/src/landmarks.ts: the joint centres and bony points the kit's skeleton has, such as the femoral head, the epicondyles, the malleoli, the styloids, the
 * intervertebral discs). Here the same frame is taken on the body, from its joints in the reference pose, and each axis is scaled by the body's own measure over the BodyParts3D one:
 * - along the group, the length between the two joints (the femur from the hip to the knee, the lumbar spine from L5-S1 to T12-L1);
 * - across and through a limb, the breadth of the bone ends the body measures (`sections.joints`: the femoral head and the epicondyles of the femur, the malleoli, the styloids...),
 *   going from the proximal end's to the distal end's along the bone;
 * - across, in front of and behind the trunk and the neck, the skin of the body over the skin of BodyParts3D at the same share of the group's length (`sections.torso`, `sections.neck`:
 *   each level the body has), so what was under the skin of BodyParts3D is under the body's;
 * - the head (skull and mandible): one scale per axis, the head's breadth, height (vertex to chin) and length (glabella to the back of the head), vertex and glabella kept in place.
 * Nothing here runs per frame: a body's pieces are placed once, under the node of their joint, and follow it.
 */

/** A scale that goes along the group: (share of the group's length, scale), linear between, constant past the ends. */
export type Knots = readonly (readonly [number, number])[]
export type AxisScale = { readonly pos: Knots; readonly neg: Knots }

export type GroupMap = {
  /** The joint whose node the group's pieces hang from (the left one for a sided group; the right is its mirror). */
  readonly joint: string
  readonly origin: V3
  readonly across: V3
  readonly along: V3
  readonly forward: V3
  /** The BodyParts3D length the share along the group is taken over. */
  readonly length: number
  readonly across_: AxisScale
  readonly along_: AxisScale
  readonly forward_: AxisScale
  /**
   * In front of the axis only, a lift along it per metre forward at each share of its length: the front of the thorax goes to the body's own sternal notch (`suprasternaleHeight`),
   * which stands lower under the spine's top joint than in BodyParts3D (the neck base slopes down to the front).
   */
  readonly lift?: Knots
}

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const times = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s]
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const norm = (a: V3): number => Math.sqrt(dot(a, a))
const unit = (a: V3): V3 => times(a, 1 / norm(a))
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const orthogonal = (a: V3, along: V3): V3 => unit(sub(a, times(along, dot(a, along))))

const constant = (value: number): AxisScale => ({ pos: [[0, value]], neg: [[0, value]] })
const both = (knots: Knots): AxisScale => ({ pos: knots, neg: knots })

export const knotAt = (knots: Knots, t: number): number => {
  if (t <= knots[0]![0]) return knots[0]![1]
  for (let k = 1; k < knots.length; k++) {
    const [t1, v1] = knots[k]!
    if (t <= t1) {
      const [t0, v0] = knots[k - 1]!
      return v0 + ((v1 - v0) * (t - t0)) / (t1 - t0)
    }
  }
  return knots[knots.length - 1]![1]
}

/** A profile value at a share of the group's length, linear between the samples that met the skin. */
const profileAt = (profile: AnatomyProfile, key: 'across' | 'inner' | 'front' | 'back', t: number): number => {
  const values = profile[key] ?? profile.across
  const samples: [number, number][] = []
  profile.t.forEach((at, k) => {
    const v = values[k]
    if (v !== null && v !== undefined) samples.push([at, v])
  })
  return knotAt(samples, t)
}

/** A placed group: the BodyParts3D frame coordinates (across, along, forward) of a point to the body's rest pose (world, metres). */
export const placeInto = (map: GroupMap, a: number, t: number, f: number, out: Float32Array, at: number): void => {
  const tn = t / map.length
  const sa = a * knotAt(a >= 0 ? map.across_.pos : map.across_.neg, tn)
  const st = t * knotAt(t >= 0 ? map.along_.pos : map.along_.neg, tn)
  const sf = f * knotAt(f >= 0 ? map.forward_.pos : map.forward_.neg, tn)
  const lift = map.lift && f > 0 ? f * knotAt(map.lift, tn) : 0
  out[at] = map.origin[0] + map.across[0] * sa + map.along[0] * (st + lift) + map.forward[0] * sf
  out[at + 1] = map.origin[1] + map.across[1] * sa + map.along[1] * (st + lift) + map.forward[1] * sf
  out[at + 2] = map.origin[2] + map.across[2] * sa + map.along[2] * (st + lift) + map.forward[2] * sf
}

export const placePoint = (map: GroupMap, p: V3): V3 => {
  const out = new Float32Array(3)
  placeInto(map, p[0], p[1], p[2], out, 0)
  return [out[0]!, out[1]!, out[2]!]
}

const FINGERS = ['index', 'middle', 'ring', 'little'] as const

/** The map of every group of the asset on a body (the left side; a sided piece's right twin is the mirror). */
/**
 * `muscle`: the maps of the muscles, not of the bones: across and through each limb the bone ends' ratio times the body's muscle factor of the limb (muscleScaleOf: sex, age,
 * muscularity), never more than the limb's skin over BodyParts3D's: a strong arm's muscles are thicker about the same humerus, an old leg's thinner, a fat body's stay under the fat.
 */
export const registerGroups = (skeleton: pure.Skeleton, asset: AnatomyAsset, muscle?: Readonly<Record<MuscleRegion, number>>): Readonly<Record<string, GroupMap>> => {
  const { reference, endOffset, axis, index, measures: m } = skeleton
  const S = m.sections
  const at = (id: string): V3 => {
    const i = index.get(id)
    if (i === undefined) throw new Error(`anatomy: no joint "${id}"`)
    return [reference[i * 3]!, reference[i * 3 + 1]!, reference[i * 3 + 2]!]
  }
  const tipOf = (id: string): V3 => {
    const i = index.get(id)!
    return add(at(id), [endOffset[i * 3]!, endOffset[i * 3 + 1]!, endOffset[i * 3 + 2]!])
  }
  /** A hinge's axis at rest, turned to point to the body's left (lateral, for the left side). */
  const hingeOf = (id: string): V3 => {
    const i = index.get(id)!
    const a: V3 = [axis[i * 9]!, axis[i * 9 + 1]!, axis[i * 9 + 2]!]
    return a[0] < 0 ? times(a, -1) : a
  }
  const group = (id: string): AnatomyGroup => {
    const found = asset.groups[id]
    if (!found) throw new Error(`anatomy: the asset has no group "${id}"`)
    return found
  }
  const ref = (id: string, key: string): number => {
    const value = group(id).refs[key]
    if (value === undefined) throw new Error(`anatomy: group "${id}" has no reference "${key}"`)
    return value
  }
  /** A group between two points of the body, `acrossHint` for its roll; `across_` and `forward_` scale it (default: the length's ratio). */
  const between = (id: string, joint: string, origin: V3, distal: V3, acrossHint: V3, scales: { readonly across_?: AxisScale; readonly forward_?: AxisScale } = {}): GroupMap => {
    const along = unit(sub(distal, origin))
    const across = orthogonal(acrossHint, along)
    const length = ref(id, 'length')
    const ratio = norm(sub(distal, origin)) / length
    return { joint, origin, across, along, forward: cross(across, along), length, along_: constant(ratio), across_: scales.across_ ?? constant(ratio), forward_: scales.forward_ ?? constant(ratio) }
  }
  /**
   * A long bone: across and through it, from the proximal bone end's breadth to the distal one's, never more than the body's limb over the BodyParts3D limb at the same share of the
   * length (the limb's sections, `sections.<limb>`, on each side of the bone): a slender limb keeps its bones inside it. `round` takes the smaller of the section's breadth and depth
   * on both axes (the forearm, whose section axes turn with the hand).
   */
  const longBone = (id: string, joint: string, from: string, to: string, hinge: string, proximal: number, distal: number, limb: Readonly<Record<pure.LimbStationId, pure.LimbSection>>, round = false, region?: MuscleRegion): GroupMap => {
    const thick = region && muscle ? muscle[region] : 1
    const bone = (t: number): number => thick * knotAt([[0, proximal / ref(id, 'proximal')], [1, distal / ref(id, 'distal')]], t)
    const profile = group(id).profile!
    const stations = Object.values(limb).sort((p, q) => p.at - q.at)
    const half = (key: 'breadth' | 'depth', t: number): number => knotAt(stations.map((s) => [s.at, (round ? Math.min(s.breadth, s.depth) : s[key]) / 2] as const), t)
    const shares = [...new Set([0, 1, ...stations.map((s) => s.at)])].sort((p, q) => p - q)
    const capped = (key: 'breadth' | 'depth', side: 'across' | 'inner' | 'front' | 'back'): Knots => shares.map((t) => [t, Math.min(bone(t), half(key, t) / profileAt(profile, side, t))] as const)
    return between(id, joint, at(from), at(to), hingeOf(hinge), { across_: { pos: capped('breadth', 'across'), neg: capped('breadth', 'inner') }, forward_: { pos: capped('depth', 'front'), neg: capped('depth', 'back') } })
  }
  /**
   * A trunk group: across, in front and behind, the body's skin over the BodyParts3D skin at each torso level that falls along it (`levels`, with the front of the chest wall under the
   * breast or the pectoral).
   */
  const trunk = (id: string, joint: string, origin: V3, distal: V3, levels: readonly pure.TorsoLevelId[], acrossFixed?: number): GroupMap => {
    const profile = group(id).profile!
    const along = unit(sub(distal, origin))
    const kitLength = norm(sub(distal, origin))
    const share = (height: number): number => (height - origin[1]) / along[1] / kitLength
    // a body with more fat than BodyParts3D's lean one keeps its bones: the skin ratio is capped by the length's (the fat lies outside the ribs and the pelvis)
    const bone = kitLength / ref(id, 'length')
    const knots = (side: 'across' | 'front' | 'back'): Knots =>
      levels
        .map((level) => {
          const section = S.torso[level]
          const t = share(section.height)
          const body = side === 'across' ? section.breadth / 2 : side === 'front' ? section.front - (level === 'chest' ? S.chestFront.projection : 0) : section.back
          return [t, Math.min(bone, body / profileAt(profile, side, t))] as const
        })
        .sort((p, q) => p[0] - q[0])
    const map = between(id, joint, origin, distal, [1, 0, 0])
    return { ...map, across_: acrossFixed !== undefined ? constant(acrossFixed) : both(knots('across')), forward_: { pos: knots('front'), neg: knots('back') } }
  }
  // ---- the head: the BodyParts3D head (vertex to chin, glabella to the back of the head, breadth) to the body's, vertex and glabella in place; under the glabella, the face to
  // the body's face (faceLandmarksOf, head.ts): a child's face is smaller next to its cranium than an adult's, so the cranium's ratios would set the jaw and the cheekbones out of it
  const head = (): GroupMap => {
    const r = (key: string): number => ref('skull', key)
    const vertical = m.headHeight / (r('up') + r('down'))
    const depth = m.headDepth / (r('front') + r('back'))
    const breadth = m.headBreadth / 2 / r('across')
    const joint = at('head')
    // the BodyParts3D skull base lands where the vertex and the glabella put it: the body's head (head.ts) is an ellipsoid as deep in front of the joint as behind it
    const origin: V3 = [0, joint[1] + m.headAboveJoint - r('up') * vertical, joint[2] + m.headDepth / 2 - r('front') * depth]
    const share = (key: string): number => r(key) / r('up')
    // in front, at the height of each landmark of the BodyParts3D face, the depth that puts it at the body's (gnathion, subnasale, nasion); the cranium's from the glabella up
    const face = pure.faceLandmarksOf(m)
    const ahead = (key: string, z: number): readonly [number, number] => [share(`${key}Y`), (joint[2] + z - origin[2]) / r(`${key}Z`)]
    const front: Knots = [ahead('gnathion', face.gnathion[1]), ahead('subnasale', face.subnasale[1]), ahead('nasion', face.nasion[1]), [share('glabellaY'), depth]]
    // across, the face's sourced breadths where the body's head narrows to them (head.ts): the bigonial at the jaw's angle, the bizygomatic at the zygion; the head's from the glabella up
    const F = S.head.face
    const across: Knots = [[share('gonionY'), F.mandibular / 2 / r('gonionX')], [share('zygionY'), F.bizygomatic / 2 / r('zygionX')], [share('glabellaY'), breadth]]
    return { joint: 'head', origin, across: [1, 0, 0], along: [0, 1, 0], forward: [0, 0, 1], length: r('up'), across_: both(across), along_: constant(vertical), forward_: { pos: front, neg: constant(depth).neg } }
  }
  const thorax = (() => {
    const map = trunk('thorax', 'thoracic', at('thoracic'), at('neck'), ['waist', 'underbust', 'chest'])
    const notch = group('thorax').points!.notch!
    const placed = placePoint(map, notch)
    // the lift that takes the notch to the body's own, none at the bottom of the thorax, growing with the share of its length
    const perMetre = (m.suprasternaleHeight - placed[1]) / notch[2]
    const share = notch[1] / map.length
    return { ...map, lift: [[0, 0], [share, perMetre]] as Knots }
  })()
  const sternoclavicular = placePoint(thorax, group('thorax').points!.sternoclavicular!)
  const skull = head()
  const skullBase = skull.origin
  // ---- the hand
  const handAcross = sub(at('indexMCPL'), at('littleMCPL'))
  const handRatio = norm(handAcross) / ref('hand', 'breadth')
  const fingerMaps = Object.fromEntries(
    FINGERS.flatMap((f) => {
      const segment = (part: string, from: string, to: V3): [string, GroupMap] => [`${f}${part}`, between(`${f}${part}`, `${from}L`, at(`${from}L`), to, handAcross, { across_: constant(handRatio), forward_: constant(handRatio) })]
      return [segment('Proximal', `${f}MCP`, at(`${f}PIPL`)), segment('Middle', `${f}PIP`, at(`${f}DIPL`)), segment('Distal', `${f}DIP`, tipOf(`${f}DIPL`))]
    }),
  )
  const thumb = (id: string, from: string, to: V3): GroupMap => between(id, `${from}L`, at(`${from}L`), to, handAcross, { across_: constant(handRatio), forward_: constant(handRatio) })
  // ---- the foot: along it the ankle to the ball, across the foot's breadth, through it the ankle's height; over the instep, the body's foot (its sole rings, `skeleton.sole`)
  // over the BodyParts3D foot at the same share of the ankle-to-ball line, so the tarsal and metatarsal bones stay under a lower instep
  const footScales = { across_: constant(S.foot.breadth / ref('foot', 'breadth')), forward_: constant(m.ankleHeight / ref('foot', 'height')) }
  const foot = (() => {
    const map = between('foot', 'ankleL', at('ankleL'), at('toesL'), [1, 0, 0], footScales)
    const ankleHeightRatio = m.ankleHeight / ref('foot', 'height')
    // the ankle-to-ball line in the ankle's frame (y up, z forward), and the top of the foot at a z: the sole rings from heel to ball
    const ball = sub(at('toesL'), at('ankleL'))
    const rings = [...skeleton.sole.foot].sort((p, q) => p.z - q.z)
    const top = (z: number): number => knotAt(rings.map((r) => [r.z, r.cy + r.height / 2] as const), z)
    const tilt = ball[2] / norm([0, ball[1], ball[2]])
    const profile = group('foot').profile!
    // the instep: from where the sole rings stand clear of the ankle to the ball; at the ankle and behind it, the ankle's height
    const up: Knots = [[0, ankleHeightRatio], ...[0.1, 0.2, 0.3, 0.4, 0.55, 0.7, 0.85, 1].map((t) => [t, Math.min(ankleHeightRatio, ((top(t * ball[2]) - t * ball[1]) * tilt) / profileAt(profile, 'back', t))] as const)]
    return { ...map, forward_: { pos: map.forward_.pos, neg: up } }
  })()
  const J = S.joints
  const forearm = (id: string): GroupMap => longBone(id, 'elbowL', 'elbowL', 'wristL', 'elbowL', J.elbow, J.wrist, S.forearm, true, 'forearm')
  return {
    pelvis: trunk('pelvis', 'pelvis', at('pelvis'), at('lumbar'), ['hips', 'iliacCrest', 'waist'], at('hipL')[0] / (ref('pelvis', 'hipSpacing') / 2)),
    lumbar: trunk('lumbar', 'lumbar', at('lumbar'), at('thoracic'), ['iliacCrest', 'waist', 'underbust']),
    thorax,
    girdle: between('girdle', 'clavicleL', sternoclavicular, at('shoulderL'), [0, 1, 0]),
    neck: (() => {
      const map = between('neck', 'neck', at('neck'), skullBase, [1, 0, 0])
      const profile = group('neck').profile!
      // behind, the base's own ratio at the base (the cervicale, the skin over C7's spinous process, `neckBase.back` behind the neck's axis) going to the middle's: on the middle's
      // ratio alone the BodyParts3D neck, deeper behind at its base than the body's (0.091 m against 0.052 m at its middle), set C7's spinous process 5 mm behind the measured
      // cervicale on average_m, and out of the skin as the trunk turned (tests/anatomy-skeleton.test.ts)
      const back: Knots = [[0, S.torso.neckBase.back / profileAt(profile, 'back', 0)], [0.5, S.neck.back / profileAt(profile, 'back', 0.5)]]
      return { ...map, across_: constant(S.neck.breadth / 2 / profileAt(profile, 'across', 0.5)), forward_: { pos: [[0, S.neck.front / profileAt(profile, 'front', 0.5)]], neg: back } }
    })(),
    skull,
    mandible: { ...skull, joint: 'jaw' },
    humerus: longBone('humerus', 'shoulderL', 'shoulderL', 'elbowL', 'elbowL', J.shoulder, J.elbow, S.upperArm, false, 'upperArm'),
    ulna: forearm('ulna'),
    radius: forearm('radius'),
    hand: between('hand', 'wristL', at('wristL'), at('middleMCPL'), handAcross, { across_: constant(handRatio), forward_: constant(handRatio) }),
    thumbMetacarpal: thumb('thumbMetacarpal', 'thumbCMC', at('thumbMCPL')),
    thumbProximal: thumb('thumbProximal', 'thumbMCP', at('thumbIPL')),
    thumbDistal: thumb('thumbDistal', 'thumbIP', tipOf('thumbIPL')),
    ...fingerMaps,
    femur: longBone('femur', 'hipL', 'hipL', 'kneeL', 'kneeL', J.hip, J.knee, S.thigh, false, 'thigh'),
    shank: longBone('shank', 'kneeL', 'kneeL', 'ankleL', 'kneeL', J.knee, J.ankle, S.shank, false, 'shank'),
    foot,
    toes: between('toes', 'toesL', at('toesL'), tipOf('toesL'), [1, 0, 0], footScales),
  }
}
