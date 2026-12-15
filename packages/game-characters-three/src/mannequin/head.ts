import type { skeleton as pure } from '@adatechnology/game-characters'

import type { THREE_NS, Three } from '../three'
import type { MannequinKit, V3 } from './kit'
import { loftGeometry, monotone, smooth } from './loft'
import type { Ring } from './loft'

/** Where a hair strand roots on the head, in the head joint's frame: the simulated chain of the hair comes later and hangs from these. */
export type HairAnchor = { readonly id: string; readonly position: readonly [number, number, number]; readonly normal: readonly [number, number, number] }

/** What the head is drawn from, all in the head joint's frame (metres): the eye of the skeleton and the chin point of the jaw. */
export type FaceInput = {
  readonly measures: pure.BodyMeasures
  readonly eye: { readonly x: number; readonly y: number; readonly z: number; readonly radius: number }
  readonly chin: V3
  /** The jaw's joint, the temporomandibular joint (the skeleton's `jaw`), in front of the ear: the hinge the jaw turns about, and the jaw node's origin. */
  readonly hinge: V3
}

const STRANDS_RINGS = 3
const STRANDS_AROUND = 10
const TAU = Math.PI * 2

/**
 * Ratios of the drawing, not anatomy: how far the lower face narrows, how deep the eye sits in the face (the share of its radius that is inside), how flat the underside of
 * the jaw is, where the jaw's cut leaves the skull behind the hinge. The sizes themselves (breadth, length, height of the head, the eye and the chin point) come from the
 * measures and the skeleton.
 */
const JAW_NARROWING = 0.28
const EYE_SUNK = 0.7
const UNDERSIDE = 0.97
const LOWER_ROUNDNESS = 2.4
const MOUTH_ABOVE_CHIN = 0.3
const HINGE_BEHIND = 0.02
const FACE_SQUARENESS = 0.9
/** The share of the hinge-to-mouth drop below the jaw line over which the cheek's skin goes from staying with the skull to following the jaw (a drawing ratio). */
const CHEEK_STRETCH = 0.75
/**
 * The share of the hinge-to-mouth drop over which the skin goes from staying (behind the back of the jaw) to following it, front to back: turning about the hinge, the skin
 * under it goes back as far as it goes down, and a shorter fade let the skin in front pass the skin behind it (a drawing ratio).
 */
const HINGE_FADE = 1.5
/** How fast the part of the lower face that follows the jaw whole widens below the mouth, sideways per metre down from the corners of the mouth (a drawing ratio: the lower lip
 * drops most in the middle and the mouth opens as an oval). */
const MOUTH_FAN = 0.5
/** The middle share of the mouth's width whose lower lip goes down with the jaw whole; out to the corners it goes less and less (a drawing ratio: the open mouth is an oval, not a V). */
const LIP_WHOLE = 0.5
/**
 * The corners of the mouth go this share of the jaw's way (a drawing ratio: they are pulled down with the opening, and the stretch from the lower lip, which goes all the way,
 * out to the still cheek is shared between the lip's edge and the skin round the corner, over the mouth's half width each side, so no triangle tears).
 */
const CORNER_SHARE = 0.75
/** How far round the corners of the mouth the skin is pulled with them, in the mouth's half widths. */
const CORNER_REACH = 3
/** The mouth's cavity at rest is this share of the hinge-to-mouth drop high (it fits just behind the lips; opening, its lower half goes down with the jaw). */
const CAVITY_HIGH = 0.2
/** The cavity reaches this share of the mouth's half width to each side, past the corners (they part too, `CORNER_SHARE`). */
const CAVITY_WIDE = 1.3
/** The cavity's back stands this share of the hinge-to-mouth depth behind the hinge's plane. */
const CAVITY_BACK = 0.25
/** The mouth's cavity stands this far inside the face's surface: CLAUDE.md §13 (two surfaces nearer than 2 mm fight in the depth buffer). */
const CAVITY_CLEARANCE = 0.002
const SEGMENTS = 64

/** The pupil on the eyeball: its centre this share of the eyeball's radius in front of the eye's centre, its radius this share of it (a drawing ratio). */
export const PUPIL = { forward: 0.75, radius: 0.45 } as const
/** How far the drawn eye reaches from its centre (the eyeball, or the front of the pupil, which stands out of it): what the closed lid has to cover. */
export const eyeReach = (radius: number): number => Math.max(1, PUPIL.forward + PUPIL.radius) * radius
/** The lid's tessellation: around, and down its quarter of a sphere. */
const LID_AROUND = 14
const LID_DOWN = 10
/**
 * The closed lid stands this far off the farthest point of the eye: CLAUDE.md §13, a detail stands at least 2 mm off the face it lies on (two surfaces nearer than that
 * fight in the depth buffer from a few metres, and the dark pupil shows through the lid).
 */
const LID_CLEARANCE = 0.002
/**
 * The radius of the lid's sphere: the eye's reach and the clearance, divided by the share of the radius at which the flat facets of a sphere of `LID_AROUND` x `LID_DOWN`
 * segments lie (a facet's middle is inside the sphere its corners are on), so no facet is nearer the eye than the clearance.
 */
export const lidRadius = (radius: number): number => (eyeReach(radius) + LID_CLEARANCE) / (Math.cos(Math.PI / LID_AROUND) * Math.cos(Math.PI / 4 / LID_DOWN))

/**
 * The head: ONE surface from the crown to the chin plate (an ellipsoid of the head's breadth x length x height above the eyes; below them the face comes forward to the chin
 * point of the skeleton, the jaw narrows and the back of the skull stays round to the nape), then cut in two along the jaw line: from the mouth at the front up to the hinge
 * (the jaw joint of the skeleton, the temporomandibular joint in front of the ear), and behind the hinge down the back of the jaw. The jaw is the only separate part; both halves are
 * cut from the same surface so they join with no step.
 */
export const createFace = (input: FaceInput) => {
  const { measures: m, eye, chin, hinge } = input
  const top = m.headAboveJoint
  const height = m.headHeight
  const semiH = height / 2
  const bottom = top - height
  const cy = top - semiH
  const semiLow = (cy - bottom) / UNDERSIDE
  const semiB = m.headBreadth / 2
  const semiL = m.headDepth / 2
  const R = eye.radius
    /** The rounded closing of the head at height y: an ellipse above the middle, a flatter superellipse below it (a plate under the chin, not a point). */
  const closing = (y: number): number => {
    if (y >= cy) return Math.sqrt(Math.max(0, 1 - ((y - cy) / semiH) ** 2))
    return Math.max(0, 1 - ((cy - y) / semiLow) ** LOWER_ROUNDNESS) ** (1 / LOWER_ROUNDNESS)
  }
  const taper = (y: number): number => 1 - JAW_NARROWING * Math.min(1, Math.max(0, (cy - y) / semiH)) ** 1.5
  const halfBreadth = (y: number): number => semiB * closing(y) * taper(y)
  const yBrow = eye.y + 2.5 * R
  const yMouth = bottom + (eye.y - bottom) * MOUTH_ABOVE_CHIN
  const ellipsoidFront = (y: number): number => semiL * closing(y)
  const back = (y: number): number => -semiL * closing(y)
  /** Below the brow the front half of the rings squares up (a flatter face), so the eyes at the side of the face sit on it and not on the curve of an ellipse. */
  const frontPower = (y: number): number => 2 + FACE_SQUARENESS * smooth((yBrow - y) / (yBrow - eye.y))
  /** The ratio of the front depth at the eye's side to the depth at the middle of the ring, at height y. */
  const sideFall = (y: number, x: number): number => (1 - Math.min(0.99, Math.abs(x) / halfBreadth(y)) ** frontPower(y)) ** (1 / frontPower(y))
  /** The face at eye level, on the middle line: the eye's side of it lies a share of the eyeball's radius behind the front of the eyeball, so the eye is set into the face. */
  const facePlane = (() => {
    const target = eye.z + EYE_SUNK * R
    const k = sideFall(eye.y, eye.x)
    return (2 * target - back(eye.y) * (1 - k)) / (1 + k)
  })()
  /** The profile of the face below the brow: the groove of the eyes, the cheek, the mouth, the chin; above it the forehead is the ellipsoid. */
  const above = [0, 1, 2, 3, 4, 5].map((k) => yBrow + k * 0.05 * height)
  const faceProfile = monotone(
    [bottom, bottom + 0.06 * height, bottom + 0.12 * height, yMouth, eye.y - 2 * R, eye.y, ...above],
    [chin[2] - 0.004, chin[2], facePlane + 0.35 * (chin[2] - facePlane), facePlane + 0.07 * (chin[2] - facePlane), facePlane - 0.02 * R, facePlane, ...above.map(ellipsoidFront)],
  )
  const faceTop = above[5]!
  const front = (y: number): number => (y >= faceTop ? ellipsoidFront(y) : faceProfile(y))
  const ringAt = (y: number): Ring => ({ y, breadth: 2 * halfBreadth(y), depth: front(y) - back(y), cz: (front(y) + back(y)) / 2, frontPower: frontPower(y) })
  /** The surface in front at height y and `x` to the side (the head's middle line at x = 0). */
  const frontAt = (y: number, x: number): number => (front(y) + back(y)) / 2 + ((front(y) - back(y)) / 2) * sideFall(y, x)

  /**
   * Whether the point (x, z) at height y (the head joint's frame) lies inside the head's section there, `inset` metres in from its surface (the section's superellipse with
   * its semi-axes `inset` shorter: the front half of the ring's `frontPower`, the back half an ellipse). Below the chin plate nothing is inside.
   */
  const contains = (y: number, x: number, z: number, inset: number): boolean => {
    if (y <= bottom || y >= top) return false
    const r = ringAt(y)
    const cz = r.cz ?? 0
    const a = r.breadth / 2 - inset
    const b = r.depth / 2 - inset
    if (a <= 0 || b <= 0) return false
    const p = z > cz ? r.frontPower ?? 2 : 2
    return Math.abs(x / a) ** p + Math.abs((z - cz) / b) ** p <= 1
  }

  /** The rings of the whole head, crown first: the top of the ellipsoid, then every 5 mm of the face down to the chin plate. */
  const headRings = (): Ring[] => {
    const ys = new Set<number>([bottom])
    const up = Math.ceil((Math.PI / 2 - 0.1) / (0.005 / semiH))
    for (let k = 0; k <= up; k++) ys.add(cy + semiH * Math.cos(0.1 + ((Math.PI / 2 - 0.1) * k) / up))
    const steps = Math.max(8, Math.round((cy - bottom) / 0.005))
    for (let k = 1; k < steps; k++) ys.add(cy - ((cy - bottom) * k) / steps)
    // the ring of the mouth: the lips part along it
    ys.add(yMouth)
    return [...ys].sort((a, b) => b - a).filter((y, i, all) => i === 0 || all[i - 1]! - y > 1e-5).map((y) => ringAt(y))
  }
  /** The jaw line in the side view: through the hinge (the jaw joint) and the mouth line. */
  const mouthZ = front(yMouth)
  const mouthHalf = m.sections.head.face.mouthWidth / 2
  const drop = hinge[1] - yMouth
  const jawLine = (z: number): number => hinge[1] + ((yMouth - hinge[1]) * (z - hinge[2])) / (mouthZ - hinge[2])
  /** 0 behind the back of the jaw (`HINGE_BEHIND` behind the hinge) to 1 in front of it, over `HINGE_FADE` of the hinge-to-mouth drop. */
  const inFrontOfHinge = (z: number): number => smooth((z - hinge[2] + HINGE_BEHIND) / (HINGE_FADE * drop))
  /** The share the lower lip takes of the jaw's motion where it parts from the upper one, `x` to the side: all of it in the middle, none at the corners (the mouth opens as an oval). */
  const lowerLip = (x: number): number => {
    const u = Math.abs(x)
    if (u <= mouthHalf) return 1 - (1 - CORNER_SHARE) * smooth((u - LIP_WHOLE * mouthHalf) / ((1 - LIP_WHOLE) * mouthHalf))
    return CORNER_SHARE * (1 - smooth((u - mouthHalf) / (CORNER_REACH * mouthHalf)))
  }
  /** Above the lips' parting: only round the corners, the share of the corner fading out up and out over `CORNER_REACH` mouth half widths, in to the middle over one (the upper lip's middle stays with the skull). */
  const aroundCorner = (x: number, y: number): number => CORNER_SHARE * (1 - smooth(Math.hypot(Math.abs(x) >= mouthHalf ? (Math.abs(x) - mouthHalf) / (CORNER_REACH * mouthHalf) : (mouthHalf - Math.abs(x)) / mouthHalf, (y - yMouth) / (CORNER_REACH * mouthHalf))))
  /**
   * How much a point of the skin follows the jaw, 0 (stays with the skull) to 1 (moves with the jaw whole), from its place in the head's frame at rest. One surface carries the
   * whole head, the jaw's skin included; only the lips part (the mouth's slit, `surface`). Below the mouth the part that follows whole fans out from the corners of the mouth
   * (`MOUTH_FAN`); beside it the cheek stretches from the jaw line down (`CHEEK_STRETCH` of the hinge-to-mouth drop); behind the back of the jaw nothing follows. Under the chin
   * plate the weight fades out over `under` metres down (the skin under the chin and the throat, which the opening jaw stretches; the neck is drawn by its own piece). Before,
   * the jaw was a separate half of the head cut along a plane (the cut slivers stretched into shards, the jaw's cut edges showed it hollow) and the neck stayed behind when
   * the chin went down.
   */
  const follow = (x: number, y: number, z: number, under = 0): number => {
    // the chin plate's own ring and cap are on it (to rounding)
    const reach = y >= bottom - 1e-6 ? 1 : under > 0 ? smooth((y - bottom + under) / under) : 0
    if (reach === 0) return 0
    const cheek = smooth((jawLine(z) - y) / (CHEEK_STRETCH * drop))
    // the mouth's ring itself (to the float's rounding) is the upper lip's edge
    const lips = y < yMouth - 1e-6 ? lowerLip(Math.max(0, Math.abs(x) - MOUTH_FAN * (yMouth - y))) : aroundCorner(x, y)
    return reach * inFrontOfHinge(z) * Math.max(cheek, lips)
  }
  /**
   * The head's surface, crown to chin plate, with the mouth's slit: along the mouth's ring, between the corners of the mouth, the triangles below take a copy of each vertex,
   * so the lower lip's edge can leave the upper one. `userData.follow` is each vertex's share of the jaw's motion (`follow`; the copies the lower lip's, `lowerLip`).
   */
  const surface = (THREE: Three): THREE_NS.BufferGeometry => {
    const rings = headRings()
    const whole = loftGeometry(THREE, rings, { start: true, end: true }, SEGMENTS)
    const at = rings.findIndex((r) => Math.abs(r.y - yMouth) < 1e-9)
    const position = whole.getAttribute('position')
    const index = Array.from(whole.getIndex()!.array as ArrayLike<number>)
    const points = Array.from(position.array as ArrayLike<number>)
    const weights = Array.from({ length: position.count }, (_, v) => follow(position.getX(v), position.getY(v), position.getZ(v)))
    // the chin plate's cap: its centre (after the crown's cap, a centre and a ring) goes as the mean of its rim, so the fan between them turns with the rim and does not fold
    const plate = rings.length * SEGMENTS + 1 + SEGMENTS
    let rim = 0
    for (let k = 1; k <= SEGMENTS; k++) rim += weights[plate + k]!
    weights[plate] = rim / SEGMENTS
    const copies = new Map<number, number>()
    for (let k = 0; k < SEGMENTS; k++) {
      const v = at * SEGMENTS + k
      const x = position.getX(v)
      if (Math.abs(x) >= mouthHalf || position.getZ(v) <= (rings[at]!.cz ?? 0)) continue
      copies.set(v, points.length / 3)
      points.push(x, position.getY(v), position.getZ(v))
      weights.push(lowerLip(x))
    }
    // the side's triangles between the mouth's ring and the ring below it: six indices a quad, in ring order
    for (let i = at * SEGMENTS * 6; i < (at + 1) * SEGMENTS * 6; i++) index[i] = copies.get(index[i]!) ?? index[i]!
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
    geometry.setIndex(index)
    for (const group of whole.groups) geometry.addGroup(group.start, group.count, group.materialIndex)
    geometry.computeVertexNormals()
    geometry.userData.follow = Float32Array.from(weights)
    whole.dispose()
    return geometry
  }

  const hairAnchors = (): HairAnchor[] => {
    const anchors: HairAnchor[] = []
    for (let ring = 0; ring < STRANDS_RINGS; ring++) {
      const theta = ((ring + 1) / (STRANDS_RINGS + 1)) * (Math.PI / 2)
      for (let k = 0; k < STRANDS_AROUND; k++) {
        const phi = (k / STRANDS_AROUND) * TAU
        const n: V3 = [(Math.sin(theta) * Math.sin(phi)) / semiB, Math.cos(theta) / semiH, (Math.sin(theta) * Math.cos(phi)) / semiL]
        const nl = Math.hypot(...n)
        anchors.push({
          id: `hair${ring}-${k}`,
          position: [semiB * Math.sin(theta) * Math.sin(phi), cy + semiH * Math.cos(theta), semiL * Math.sin(theta) * Math.cos(phi)],
          normal: [n[0] / nl, n[1] / nl, n[2] / nl],
        })
      }
    }
    return anchors
  }

  /** Draws the cranium (the head surface above the jaw line), brows, nose, upper lip, ears and the dark of the mouth under the head node; returns the eyelid groups. */
  const drawHead = (THREE: Three, kit: MannequinKit, node: THREE_NS.Object3D, eyeSides: readonly { x: number; name: string }[]): THREE_NS.Group[] => {
    // its inside is the dark of the mouth: through the parted lips the inner side of the skin shows dark, never the light skin nor the room through the head
    const skin = kit.mesh(node, surface(THREE), 'body', [0, 0, 0], 'cranium')
    skin.material = kit.lined('body', 'dark')
    skin.userData.rings = headRings()
    skin.userData.follow = skin.geometry.userData.follow
    drawCavity(THREE, kit, node)
    const lids: THREE_NS.Group[] = []
    for (const side of eyeSides) {
      const browY = eye.y + 1.9 * R
      kit.ellipsoid(node, [side.x, browY, Math.max(frontAt(browY, side.x) + 0.2 * R, eye.z + 0.7 * R)], [1.25 * R, 0.2 * R, 0.35 * R], 'hair', 'brow')
      // the eyelid: a front hemisphere over the eyeball and the pupil (`lidRadius`), turned up and back when open (see setEyelids)
      const lid = new THREE.Group()
      lid.name = `lid${side.name}`
      lid.position.set(side.x, eye.y, eye.z)
      const shell = new THREE.Mesh(new THREE.SphereGeometry(lidRadius(R), LID_AROUND, LID_DOWN, 0, TAU, 0, Math.PI / 2), kit.material('lid'))
      shell.rotation.x = Math.PI / 2
      lid.add(shell)
      node.add(lid)
      lids.push(lid)
      const earSemi: V3 = [0.022 * height, 0.136 * height, 0.077 * height]
      const sign = side.x >= 0 ? 1 : -1
      kit.ellipsoid(node, [sign * (halfBreadth(0) + 0.2 * earSemi[0]), 0, -0.07 * height], earSemi, 'body', 'ear')
    }
    const noseTip = eye.y - (eye.y - yMouth) * 0.5
    const noseTop = eye.y + 0.3 * R
    kit.ellipsoid(node, [0, (noseTop + noseTip) / 2, facePlane + 0.35 * R], [0.55 * R, (noseTop - noseTip) / 2 + 0.3 * R, 0.95 * R], 'body', 'nose-bridge')
    kit.ellipsoid(node, [0, noseTip, facePlane + 1.35 * R], [0.85 * R, 0.7 * R, 0.9 * R], 'body', 'nose-tip')
    for (const sign of [1, -1]) kit.ellipsoid(node, [sign * 0.75 * R, noseTip + 0.1 * R, facePlane + 0.5 * R], [0.5 * R, 0.55 * R, 0.7 * R], 'body', 'nose-wing')
    weigh(THREE, kit.ellipsoid(node, [0, yMouth + 0.32 * R, facePlane + 0.1 * R], [1.7 * R, 0.32 * R, 0.6 * R], 'lid', 'lip-upper'), (q) => follow(q.x, yMouth, mouthZ))
    // each lip goes as the skin's edge it lies on, at its own place across the mouth (its weight from x alone)
    // the lower lip is on the head's surface too, and parts from the upper one as the skin under it does (`follow`): it never leaves the chin's skin
    weigh(THREE, kit.ellipsoid(node, [0, yMouth - 0.36 * R, facePlane + 0.1 * R], [1.5 * R, 0.36 * R, 0.6 * R], 'lid', 'lip-lower'), (q) => follow(q.x, yMouth - 1e-5, mouthZ))
    return lids
  }
  /** Each vertex's share of the jaw's motion (`userData.follow`) from its place in the head's frame at rest (the mesh hangs from the head node). */
  const weigh = (THREE: Three, mesh: THREE_NS.Mesh, share: (q: THREE_NS.Vector3) => number): THREE_NS.Mesh => {
    mesh.updateMatrix()
    const position = mesh.geometry.getAttribute('position')
    const q = new THREE.Vector3()
    mesh.userData.follow = Float32Array.from({ length: position.count }, (_, v) => share(q.fromBufferAttribute(position, v).applyMatrix4(mesh.matrix)))
    return mesh
  }
  /**
   * The mouth's cavity: a dark shell inside the head behind the lips, from the hinge's plane forward to as near the face as it stays the clearance inside the skin everywhere,
   * as wide as the mouth and centred on its line. Its upper half stays with the skull and its lower half goes with the jaw, so the parted lips always show the dark of the mouth,
   * never the inside of the head nor through it.
   */
  const drawCavity = (THREE: Three, kit: MannequinKit, node: THREE_NS.Object3D): THREE_NS.Mesh => {
    const high = CAVITY_HIGH * drop
    const depth = mouthZ - hinge[2]
    const geometry = new THREE.SphereGeometry(1, 24, 14)
    const position = geometry.getAttribute('position')
    // each vertex of a sphere about the hinge's plane at the mouth's height, its front half reaching forward until it is the clearance inside the face (so the dark lies
    // right behind the lips everywhere across the mouth, the corners too), its back half a share of that behind the plane
    for (let v = 0; v < position.count; v++) {
      const x = CAVITY_WIDE * mouthHalf * position.getX(v)
      const y = yMouth + high * position.getY(v)
      const z = position.getZ(v)
      let reach = 0
      // a vertex turned to the side reaches the face at a longer way along its own direction
      let beyond = z > 0 ? (2 * semiL) / z : 0
      for (let n = 0; n < 30 && beyond > 0; n++) {
        const t = (reach + beyond) / 2
        if (contains(y, x, hinge[2] + t * Math.max(z, 0), CAVITY_CLEARANCE)) reach = t
        else beyond = t
      }
      position.setXYZ(v, x, y, hinge[2] + (z > 0 ? reach * z : CAVITY_BACK * depth * z))
    }
    geometry.computeVertexNormals()
    const cavity = kit.mesh(node, geometry, 'dark', [0, 0, 0], 'mouth')
    // dark from both sides: its fitted front, turning with the face, has faces seen from behind
    cavity.material = kit.lined('dark', 'dark')
    // its lower half goes as the lower lip's edge, its upper half as the upper's, at the same place across the mouth (it spans the parted lips everywhere); its back
    // stays (the jaw turning about the hinge folded the back of the cavity over)
    return weigh(THREE, cavity, (q) => smooth((q.z - hinge[2] + CAVITY_BACK * depth) / depth) * (q.y < yMouth - 1e-6 ? lowerLip(q.x) : aroundCorner(q.x, yMouth)))
  }

  return { cy, bottom, semi: [semiB, semiH, semiL] as V3, cz: 0, facePlane, yMouth, front, back, contains, follow, drawHead, hairAnchors: hairAnchors() }
}
export type Face = ReturnType<typeof createFace>
