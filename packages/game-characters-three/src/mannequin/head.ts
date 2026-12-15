import type { skeleton as pure } from '@adatechnology/game-characters'

import type { THREE_NS, Three } from '../three'
import type { MannequinKit, V3 } from './kit'
import { loftGeometry, monotone, smooth } from './loft'
import type { Ring } from './loft'
import { cutSurface } from './split'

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
const CHEEK_STRETCH = 0.5
const SEGMENTS = 48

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
    return [...ys].sort((a, b) => b - a).filter((y, i, all) => i === 0 || all[i - 1]! - y > 1e-5).map((y) => ringAt(y))
  }
  /** The jaw line in the side view: through the hinge (the jaw joint) and the mouth line, a plane across the head. */
  const mouthZ = front(yMouth)
  const jawLine = (z: number): number => hinge[1] + ((yMouth - hinge[1]) * (z - hinge[2])) / (mouthZ - hinge[2])
  const belowJawLine = (v: readonly number[]): number => jawLine(v[2]!) - v[1]!
  const inFrontOfHinge = (v: readonly number[]): number => v[2]! - hinge[2] + HINGE_BEHIND
  const halves = (THREE: Three): { cranium: THREE_NS.BufferGeometry; jaw: THREE_NS.BufferGeometry } => {
    const whole = loftGeometry(THREE, headRings(), { start: true, end: true }, SEGMENTS)
    return {
      cranium: cutSurface(THREE, whole, [[(v) => -belowJawLine(v)], [belowJawLine, (v) => -inFrontOfHinge(v)]]),
      jaw: cutSurface(THREE, whole, [[belowJawLine, inFrontOfHinge]]),
    }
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

  let cut: { cranium: THREE_NS.BufferGeometry; jaw: THREE_NS.BufferGeometry } | undefined
  const halvesOf = (THREE: Three): { cranium: THREE_NS.BufferGeometry; jaw: THREE_NS.BufferGeometry } => (cut ??= halves(THREE))

  /** Draws the cranium (the head surface above the jaw line), brows, nose, upper lip, ears and the dark of the mouth under the head node; returns the eyelid groups. */
  const drawHead = (THREE: Three, kit: MannequinKit, node: THREE_NS.Object3D, eyeSides: readonly { x: number; name: string }[]): THREE_NS.Group[] => {
    kit.mesh(node, halvesOf(THREE).cranium, 'body', [0, 0, 0], 'cranium').userData.rings = headRings()
    // the inside of the mouth, seen when the jaw opens: a dark volume inside the skin
    const drop = hinge[1] - yMouth
    kit.ellipsoid(node, [0, hinge[1] - 0.55 * drop, hinge[2] + 0.3 * (mouthZ - hinge[2])], [0.42 * halfBreadth(yMouth), 0.45 * drop, 0.55 * (mouthZ - hinge[2])], 'dark', 'mouth')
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
    kit.ellipsoid(node, [0, yMouth + 0.32 * R, facePlane + 0.1 * R], [1.7 * R, 0.32 * R, 0.6 * R], 'lid', 'lip-upper')
    return lids
  }
  /**
   * How much each vertex of the jaw's surface follows the jaw, 0 (stays with the skull) to 1, from its place in the head's frame. Only the lips part: between the corners of
   * the mouth (the measured mouth width) the jaw's edge leaves the upper lip; beside them the cheek's skin is one surface over the bone, so the edge stays on the skull's
   * (and so is the edge of the cut behind the hinge), and the skin stretches in to where it follows the jaw whole (`CHEEK_STRETCH` of the drop below the jaw line). Before, the jaw was a rigid half of the head cut along a
   * plane from the hinge to the mouth: opening it split the cheeks open from the ear to the mouth, the cut faces and the inside of the head showing.
   */
  const jawWeight = (x: number, y: number, z: number): number => {
    const mouthHalf = m.sections.head.face.mouthWidth / 2
    const lips = 1 - smooth((Math.abs(x) - mouthHalf) / mouthHalf)
    // how far inside the jaw's cut the vertex is: below the jaw line, and in front of the cut behind the hinge
    const inside = Math.min(jawLine(z) - y, z - hinge[2] + HINGE_BEHIND)
    const cheek = smooth(inside / (CHEEK_STRETCH * (hinge[1] - yMouth)))
    return Math.max(lips, cheek)
  }
  /** The jaw under its node: the lower face and the lower lip. Returns the jaw's surface, with `userData.follow` (one weight per vertex, `jawWeight`). */
  const drawJaw = (THREE: Three, kit: MannequinKit, node: THREE_NS.Object3D): THREE_NS.Mesh => {
    // the jaw node is at the hinge: the head's surface, cut in the head's frame, is set back by it
    const jaw = kit.mesh(node, halvesOf(THREE).jaw, 'body', [-hinge[0], -hinge[1], -hinge[2]], 'jaw')
    const position = jaw.geometry.getAttribute('position')
    jaw.userData.follow = Float32Array.from({ length: position.count }, (_, v) => jawWeight(position.getX(v), position.getY(v), position.getZ(v)))
    kit.ellipsoid(node, [-hinge[0], yMouth - 0.36 * R - hinge[1], facePlane + 0.1 * R - hinge[2]], [1.5 * R, 0.36 * R, 0.6 * R], 'lid', 'lip-lower')
    return jaw
  }

  return { cy, bottom, semi: [semiB, semiH, semiL] as V3, cz: 0, facePlane, yMouth, front, back, contains, drawHead, drawJaw, hairAnchors: hairAnchors() }
}
export type Face = ReturnType<typeof createFace>
