import { skeleton as pure } from '@adatechnology/game-characters'

import type { THREE_NS, Three } from '../three'
import type { MannequinKit, V3 } from './kit'
import { loftGeometry, monotone, ringPoint, smooth } from './loft'
import { drawMouthInside } from './teeth'
import type { Ring } from './loft'

/** Where a hair strand roots on the head, in the head joint's frame: the simulated chain of the hair comes later and hangs from these. */
export type HairAnchor = { readonly id: string; readonly position: readonly [number, number, number]; readonly normal: readonly [number, number, number] }

/**
 * What the head is drawn from, all in the head joint's frame (metres): the eye of the skeleton and the chin point of the jaw. The face's own sizes and profile come from the
 * measures (`sections.head.face`, by sex and age); the jaw's chin point is where the jaw turns the skin to, not where the drawn chin stands (that is the profile's pogonion).
 */
export type FaceInput = {
  readonly measures: pure.BodyMeasures
  readonly eye: { readonly x: number; readonly y: number; readonly z: number; readonly radius: number }
  readonly chin: V3
  /** The jaw's joint, the temporomandibular joint (the skeleton's `jaw`), in front of the ear: the hinge the jaw turns about, and the jaw node's origin. */
  readonly hinge: V3
  /** The jaw's widest opening (the skeleton's limit), in radians: how far the skin that follows turns about the hinge, which sets how gently the following can fade out (`inFrontOfHinge`). */
  readonly jawMax: number
}

const STRANDS_RINGS = 3
const STRANDS_AROUND = 10
const TAU = Math.PI * 2

/**
 * Ratios of the drawing, not anatomy: how far the lower face narrows, how deep the eye sits in the face (the share of its radius that is inside), how flat the underside of
 * the jaw is, where the jaw's cut leaves the skull behind the hinge. The sizes themselves (breadth, length, height of the head, the eye and the chin point) come from the
 * measures and the skeleton.
 */
const EYE_SUNK = 0.84
const UNDERSIDE = 0.97
const LOWER_ROUNDNESS = 2.4
const HINGE_BEHIND = 0.02
/** The brows (and the glabella between them, the profile's high point over the nasion) stand this many eye radii over the eye's centre (a drawing ratio). */
const BROW_OVER_EYE = 1.9
/** The zygion, the widest point of the face (bizygomatic breadth), on the cheekbone under the orbit: this many eye radii under the eye's centre (a drawing ratio). */
const ZYGION_UNDER_EYE = 1
/** The pogonion, the chin's most prominent point, this share of the chin's height (sublabiale to gnathion) over the gnathion; the gnathion stands this far behind it (drawing ratios). */
const POGONION_OF_CHIN = 0.45
const GNATHION_BEHIND = 0.004
/** A lip's half depth (front to back) in its vermilion's heights (a drawing ratio: the lip is a roll about as deep as it is high, half of it inside the face). */
const LIP_DEPTH = 0.64
/** The lips' width, a share of the mouth's (cheilion to cheilion): they thin out to nothing at its corners; the lower lip is a little narrower (drawing ratios). */
const LIP_WIDTH = { upper: 0.96, lower: 0.92 } as const
/** How a lip thins out to its corner (`full`: how far out it keeps its height; `ends`: how sharp the corner is) and the dip of the upper one's bow, a share of its height, and its half breadth (drawing ratios). */
const LIP_SHAPE = { full: 1.9, ends: 1.1, bow: 0.2, bowHalf: 0.14 } as const
/** The lip's mesh: `inside` how deep it goes into the mouth, in its own depths; `corner`: the last column stops this near the corner. */
const LIP_MESH = { columns: 23, rows: 8, inside: 0.5, corner: 0.985, clear: 0.0025 } as const
const FACE_SQUARENESS = 0.72
/** The share of the hinge-to-mouth drop below the jaw line over which the cheek's skin goes from staying with the skull to following the jaw (a drawing ratio). */
const CHEEK_STRETCH = 0.75
/**
 * The skin goes from staying (behind the back of the jaw) to following it over this many times the jaw's widest opening, as an angle about the hinge. Turning about the hinge a
 * skin point goes along the circle it is on, `w` of the opening's angle; two points a little apart along that circle are `dw` of their separation nearer for it, the smooth
 * step's steepest slope being 1.5 over the fade. The fade is as wide as that slope times the opening needs to keep `dw` under 1: at 1.5 the skin is just not compressed to
 * nothing (a fold), so the width stands a quarter wider (a drawing ratio). Along z the same fade was a fixed length, steeper on a small face, and folded the chin plate's fan.
 */
const HINGE_FADE = 1.5 * 1.25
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
/** How far in from its corner the upper lip goes down with it, in mouth half widths. */
const CORNER_IN = 0.9
/**
 * The fairing of the face's sides (`fairSides`): it starts at this share of the row's half breadth (the nose's wings and the lips' corners are inside it) and is whole `FAIR_OVER`
 * further out; `FAIR_PASSES` pairs of Taubin's steps, λ and μ his values for a low-pass filter that keeps the surface's size (k_PB 0.1). Drawing choices.
 */
const FAIR_FROM = 0.3
/** The softness of the orbit's hold on the skin over the eye, in eye radii (a drawing choice). */
const ORBIT_SOFT = 0.15
const FAIR_OVER = 0.35
const FAIR_PASSES = 12
const TAUBIN = { lambda: 0.5, mu: -0.53 } as const
/** The mouth's cavity at rest is this share of the hinge-to-mouth drop high (it fits just behind the lips; opening, its lower half goes down with the jaw). */
const CAVITY_HIGH = 0.2
/** The cavity reaches this share of the mouth's half width to each side, past the corners (they part too, `CORNER_SHARE`). */
const CAVITY_WIDE = 1.3
/** Behind the lips the cavity's front is drawn in this far, in the mouth's half widths, inside this share of that width and of its own half height: the teeth stand in it. */
const CAVITY_OPEN = 1.1
/** Never as deep as the neck's skin, which goes up inside the head some 30 mm behind the lips. */
const CAVITY_IN = 0.6
/** The cavity's back stands this share of the hinge-to-mouth depth behind the hinge's plane. */
const CAVITY_BACK = 0.25
/** The mouth's cavity stands this far inside the face's surface: CLAUDE.md §13 (two surfaces nearer than 2 mm fight in the depth buffer). */
const CAVITY_CLEARANCE = 0.002
/**
 * The cavity's sides go straight in from the lips' edges, this far past the cavity's own front: along the look, never along the skin. Sides that spread up and down behind the
 * skin stood nearer to it than the depth buffer tells apart, and the shut mouth showed a dark line across the cheeks.
 */
const WALL_DEEP = 0.004
/** A column of the mouth's slit, its end columns the corners: the skin's vertex the two lips' edges rest on and each edge's share of the jaw's motion. */
type SlitColumn = { readonly at: V3; readonly upper: number; readonly lower: number }
const SEGMENTS = 64

/** The pupil on the eyeball: its centre this share of the eyeball's radius in front of the eye's centre, its radius this share of it (a drawing ratio). */
export const PUPIL = { forward: 0.83, radius: 0.32 } as const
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
 * The head: ONE surface from the crown to the chin plate (an ellipsoid of the head's breadth x length x height above the eyes; below them the face's sourced profile and
 * breadths of the body's sex and age, and the back of the skull stays round to the nape), then cut in two along the jaw line: from the mouth at the front up to the hinge
 * (the jaw joint of the skeleton, the temporomandibular joint in front of the ear), and behind the hinge down the back of the jaw. The jaw is the only separate part; both halves are
 * cut from the same surface so they join with no step.
 */
export const createFace = (input: FaceInput) => {
  const { measures: m, eye, hinge } = input
  const adultFemale = m.sex === 'female' && m.age >= 18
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
  const F = m.sections.head.face
  // the face's heights from the gnathion up (K16S): the lower face and the lips, the chin under them, the nasion, the brow's glabella
  const ySn = bottom + F.lowerHeight
  const yMouth = ySn - F.upperLip
  const ySl = yMouth - F.lowerLip
  const yN = bottom + F.height
  const yBrow = eye.y + 2.5 * R
  const yG = eye.y + BROW_OVER_EYE * R
  const yZy = eye.y - ZYGION_UNDER_EYE * R
  // the gonion, the jaw's angle, at the mouth's height (the occlusal plane): no opened source
  const yGo = yMouth
  /**
   * The breadth of the head at height y: the skull's ellipse closing, its share narrowing from the full skull at the glabella's height down to the face's sourced breadths, the
   * bizygomatic at the zygion and the bigonial at the gonion (the soft tissue, as the calliper reads them), held below it so the chin plate closes as the skull's ellipse does.
   */
  const skullBreadth = (y: number): number => semiB * closing(y)
  const taper = monotone([yGo, yZy, yG], [F.mandibular / 2 / skullBreadth(yGo), F.bizygomatic / 2 / skullBreadth(yZy), 1])
  const halfBreadth = (y: number): number => skullBreadth(y) * (y >= yG ? 1 : taper(Math.max(yGo, y)))
  const ellipsoidFront = (y: number): number => semiL * closing(y)
  const back = (y: number): number => -semiL * closing(y)
  /** Below the brow the front half of the rings squares up (a flatter face), so the eyes at the side of the face sit on it and not on the curve of an ellipse. */
  const squareness = (y: number): number => 2 + FACE_SQUARENESS * smooth((yBrow - y) / (yBrow - eye.y))
  /**
   * The face beside the nose at the eye's side (x = the eye's): over the eye a share of the eyeball's radius behind its front, so the eye is set into the face; going up or down
   * off the eye it may come forward as fast (a drawing ratio).
   */
  const eyeSide = (y: number): number => eye.z + EYE_SUNK * R + Math.max(0, Math.abs(y - eye.y) - R)
  /**
   * The profile on the middle line (y up, z ahead), from the sourced lengths and the adult soft-tissue angles (AM08). The nasion, the subnasale and the gnathion are the
   * skeleton's (`faceLandmarksOf`: the K16S depths from the tragion), so the chin drawn is the jaw's tip. The nose's tip is where its bridge (nasion-pronasale) and its
   * protrusion (subnasale-pronasale) meet; the lips' fronts stand their sourced distances in front of the subnasale-soft pogonion line (LB80; the nasolabial angle is left to check); the
   * glabella stands over the nasion at the nasofrontal angle from the dorsum; the mentolabial sulcus is as deep as the mentolabial angle between the lower lip and the pogonion asks.
   */
  const marks = pure.faceLandmarksOf(m)
  const zN = marks.nasion[1]
  const zSn = marks.subnasale[1]
  // the pronasale: on the circle of the bridge's length round the nasion and of the protrusion round the subnasale, the one in front
  const nToSn = Math.hypot(yN - ySn, zN - zSn)
  const alongBridge = (F.noseBridge ** 2 - F.noseProtrusion ** 2 + nToSn ** 2) / (2 * nToSn)
  const outOfLine = Math.sqrt(Math.max(0, F.noseBridge ** 2 - alongBridge ** 2))
  const [uy, uz] = [(ySn - yN) / nToSn, (zSn - zN) / nToSn]
  // of the two normals to the nasion-subnasale line, the one ahead (+z)
  const [vy, vz] = -uy >= 0 ? [uz, -uy] : [-uz, uy]
  const prn: readonly [number, number] = [yN + alongBridge * uy + outOfLine * vy, zN + alongBridge * uz + outOfLine * vz]
  // the dorsum's direction (from straight ahead towards up)
  const dorsum = Math.atan2(prn[0] - yN, prn[1] - zN)
  const deg = Math.PI / 180
  const lips = { upper: LIP_DEPTH * F.upperVermilion, lower: LIP_DEPTH * F.lowerVermilion }
  const yLs = yMouth + F.upperVermilion / 2
  const yLi = yMouth - F.lowerVermilion / 2
  const yPg = bottom + POGONION_OF_CHIN * (ySl - bottom)
  const zPg = marks.gnathion[1] + GNATHION_BEHIND
  /** The lips' fronts stand their sourced distance in front of the subnasale-soft pogonion line (LB80), read square to the line: ahead by the distance over the line's cosine. */
  const lipFront = (y: number, protrusion: number): number => {
    const [dy, dz] = [ySn - yPg, zSn - zPg]
    return zSn - (dz * (ySn - y)) / dy + (protrusion * Math.hypot(dy, dz)) / dy
  }
  const zLs = lipFront(yLs, F.lipProtrusion.upper)
  const zLi = lipFront(yLi, F.lipProtrusion.lower)
  const glabellaLine = dorsum + F.angles.nasofrontal * deg
  const zG = zN + (yG - yN) / Math.tan(glabellaLine)
  /** The depth of the sulcus at the sublabiale for which the lower lip's front, the sublabiale and the pogonion make the mentolabial angle (bisection: the angle opens as the sulcus fills). */
  const zSl = (() => {
    const angleAt = (z: number): number => {
      const a = [yLi - ySl, zLi - z]
      const b = [yPg - ySl, zPg - z]
      return Math.acos((a[0]! * b[0]! + a[1]! * b[1]!) / (Math.hypot(a[0]!, a[1]!) * Math.hypot(b[0]!, b[1]!)))
    }
    // behind the lower lip's front and, the angle under 180 degrees, behind the chord from it to the pogonion: the hollow under the lip's roll
    let lo = Math.min(zLi, zPg) - (yLi - yPg)
    let hi = zLi
    for (let n = 0; n < 40; n++) {
      const mid = (lo + hi) / 2
      if (angleAt(mid) < F.angles.mentolabial * deg) lo = mid
      else hi = mid
    }
    return (lo + hi) / 2
  })()
  /** The skin under each lip, at the lip's centre: at the roll's own centre (the roll sits on the skin, its front the sourced one), so the lip is a roll on the skin and the sulcus stays the deepest point under it. */
  const skinUnder = { upper: zLs - lips.upper, lower: zLi - lips.lower }
  /**
   * The lower lip's lower edge: the skin leaves the roll there on the straight line from the lip's front to the sublabiale and falls into the sulcus, so the profile under the
   * lip is one curve and the sulcus its deepest point (a step under the roll was deeper than a woman's shallow sulcus).
   */
  const yLipEdge = yLi - F.lowerVermilion / 2
  const zLipEdge = zLi + ((zSl - zLi) * (yLi - yLipEdge)) / (yLi - ySl)
  /** The profile of the face below the brow: the chin, the lips (the skin under each lip at the lip's centre), the nose's floor, the nasion and the glabella; above it the forehead rises from the glabella, never ahead of it, back to the skull's ellipsoid. */
  const above = [1, 2, 3, 4, 5].map((k) => yG + k * 0.05 * height)
  const faceProfile = monotone(
    [bottom, yPg, ySl, yLipEdge, yLi, yMouth, yLs, ySn, yN, yG, ...above],
    [zPg - GNATHION_BEHIND, zPg, zSl, zLipEdge, skinUnder.lower, (skinUnder.lower + skinUnder.upper) / 2, skinUnder.upper, zSn, zN, zG, ...above.map((y) => Math.min(zG, ellipsoidFront(y)))],
  )
  const faceTop = above[4]!
  const chinSpan = (y: number): number => {
    const t = Math.max(0, (yPg - y) / (yPg - bottom))
    return Math.sqrt(Math.max(0, 1 - t * t))
  }
  const front = (y: number): number => {
    if (y >= faceTop) return ellipsoidFront(y)
    if (y >= yPg) return faceProfile(y)
    return zPg - 0.55 * (ySl - bottom) * (1 - chinSpan(y))
  }
  /** The front of the ring at height y, `x` to the side, for the front half's power `p`. */
  const fallAt = (y: number, x: number, p: number): number => {
    const half = (front(y) - back(y)) / 2
    return front(y) - half + half * (1 - Math.min(0.99, Math.abs(x) / halfBreadth(y)) ** p) ** (1 / p)
  }
  /**
   * The front half's power at height y: the face's squareness, or less where that would stand the face at the eye's side in front of `eyeSide` (the nasion and the nose's
   * root, the skeleton's, stand well in front of the eyes: the ring narrows to them as a ridge between the eyes). Bisection: the front at the side grows with the power.
   */
  const frontPower = (y: number): number => {
    const natural = squareness(y)
    const limit = eyeSide(y)
    if (fallAt(y, eye.x, natural) <= limit) return natural
    let lo = 1
    let hi = natural
    if (fallAt(y, eye.x, lo) >= limit) return lo
    for (let n = 0; n < 30; n++) {
      const mid = (lo + hi) / 2
      if (fallAt(y, eye.x, mid) > limit) hi = mid
      else lo = mid
    }
    return lo
  }
  /** The ratio of the front depth at the eye's side to the depth at the middle of the ring, at height y. */
  const sideFall = (y: number, x: number): number => (1 - Math.min(0.99, Math.abs(x) / halfBreadth(y)) ** frontPower(y)) ** (1 / frontPower(y))
  const ringAt = (y: number): Ring => {
    const anterior = front(y)
    const posterior = back(y)
    // Keep the chin low and let its underside rise toward the skull base.
    const jawHeight = yGo - bottom
    const rise = Math.max(0, 1 - (y - bottom) / jawHeight) ** 2
    // Round the front in profile while preserving the jaw's bearing surface.
    // Narrowing the entire ring here pinches the neck as the head turns.
    const underJaw = posterior + Math.max(0, -0.065 * m.headDepth - posterior) * rise
    return {
      y,
      breadth: 2 * halfBreadth(y) * (1 - (adultFemale ? 0.34 : 0.20) * rise),
      depth: anterior - underJaw,
      cz: (anterior + underJaw) / 2,
      frontPower: frontPower(y),
    }
  }
  /** The surface in front at height y and `x` to the side (the head's middle line at x = 0). */
  const frontAt = (y: number, x: number): number => (front(y) + back(y)) / 2 + ((front(y) - back(y)) / 2) * sideFall(y, x)

  /**
   * Whether the point (x, z) at height y (the head joint's frame) lies inside the drawn head there, `inset` metres in from its surface. The section is the drawn skin's own
   * (`drawnRings`, the rings `surface` lofts, the nose and the cheeks included), interpolated between the two rows about y as the loft is: every piece fitted inside the face
   * (the mouth's cavity, the neck under the chin) is fitted to the skin that is drawn, never to a profile the drawing has since moved (owner's print dono-boca-preta.png: the
   * cheeks drawn back over the corners of the mouth left the cavity, fitted to the older profile, standing out of them as two black blocks). Below the rounded chin nothing is inside.
   */
  const contains = (y: number, x: number, z: number, inset: number): boolean => {
    if (y <= bottom || y >= top) return false
    const rings = drawnRings()
    // rows run crown first (y going down)
    let k = 1
    while (k < rings.length - 1 && rings[k]!.y > y) k++
    const above = rings[k - 1]!.outline!
    const below = rings[k]!.outline!
    const span = rings[k - 1]!.y - rings[k]!.y
    const t = span > 0 ? (rings[k - 1]!.y - y) / span : 0
    let inside = false
    let nearest = Infinity
    for (let i = 0, j = SEGMENTS - 1; i < SEGMENTS; j = i++) {
      const xi = above[i]![0] + (below[i]![0] - above[i]![0]) * t
      const zi = above[i]![1] + (below[i]![1] - above[i]![1]) * t
      const xj = above[j]![0] + (below[j]![0] - above[j]![0]) * t
      const zj = above[j]![1] + (below[j]![1] - above[j]![1]) * t
      if (zi > z !== zj > z && x < xi + ((z - zi) * (xj - xi)) / (zj - zi)) inside = !inside
      // the distance to the edge (i, j) of the section
      const ex = xj - xi
      const ez = zj - zi
      const along = Math.max(0, Math.min(1, ((x - xi) * ex + (z - zi) * ez) / (ex * ex + ez * ez || 1)))
      nearest = Math.min(nearest, Math.hypot(x - xi - along * ex, z - zi - along * ez))
    }
    return inside && nearest >= inset
  }

  // One surface from the nasion through the tip and alae, with the rise confined to the medial face.
  const noseFloor = ySn - 0.14 * F.noseProtrusion
  const noseTip = monotone([noseFloor, ySn, prn[0]], [front(noseFloor), zSn + 0.38 * F.noseProtrusion, prn[1]])
  const noseRidge = (y: number): number => y < prn[0]
    ? noseTip(y)
    : prn[1] + ((y - prn[0]) / (yN - prn[0])) * (zN - prn[1])
  // The midline's lips and philtrum do not make horizontal ridges at the sides of the mouth.
  const cheekLine = monotone(
    [bottom, yPg, yMouth, yZy, yG],
    [front(bottom), front(yPg), (skinUnder.upper + skinUnder.lower) / 2, front(yZy), front(yG)],
  )
  const noseRing = (r: Ring): Ring => {
    const hasNose = r.y > noseFloor && r.y < yN
    const height = smooth((r.y - ySn) / (yN - ySn))
    const halfWidth = F.noseBreadth * (adultFemale ? 0.56 - 0.22 * height : 0.65 - 0.24 * height)
    const ridge = Math.max(0, noseRidge(r.y) - front(r.y))
    // Ease the bridge into a rounded tip without moving the eye sockets.
    const tip = 1 - smooth(Math.abs(r.y - prn[0]) / (0.65 * F.noseProtrusion))
    const projection = adultFemale ? 1 - (0.32 - 0.12 * tip) * smooth(((yN - r.y) / (yN - prn[0]) - 0.54) / 0.4) : 1
    const alae = 0.20 * F.noseProtrusion * (1 - smooth(Math.abs(r.y - ySn - 0.14 * F.noseProtrusion) / (0.45 * F.noseProtrusion)))
    return { ...r, outline: Array.from({ length: SEGMENTS }, (_, k): [number, number] => {
      const a = (k / SEGMENTS) * TAU
      // Sample the bridge and nasal wings more closely while keeping the extremities of every section.
      const [x, z] = ringPoint(r, a - 0.16 * Math.sin(2 * a))
      if (Math.cos(a) <= 0) return [x, z]
      // Keep the detail of the midline while the cheeks read as one curved surface.
      const lateral = Math.abs(x) / (r.breadth / 2)
      const across = smooth(lateral / 0.50)
      const behind = (r.cz ?? 0) - r.depth / 2
      // above the glabella the line is the middle profile's own (the forehead and the crown): held at the glabella's front, the blend (faded out only 12 cm above it) drew
      // the small rows of the crown forward to the forehead's front, a fold at the top of the head that read the hair over it as under the skin (tests/mannequin-hair-skull.test.ts)
      const cheekFront = r.y > yG ? front(r.y) : cheekLine(r.y)
      const round = Math.sqrt(Math.max(0, 1 - lateral * lateral))
      const cheek = (cheekFront + behind + (cheekFront - behind) * round) / 2
      const faceShare = 1 - smooth((r.y - yG) / (0.12 * height))
      const cheekShare = smooth((r.y - yPg) / (ySl - yPg))
      const blend = across * faceShare * cheekShare * (1 - smooth((lateral - 0.70) / 0.30))
      const relief = 1 - smooth(Math.hypot((Math.abs(x) - eye.x) / (1.55 * R), (r.y - eye.y) / (1.35 * R)))
      const skin = z + (cheek - z) * blend
      // the skin over the eye held back to the eye's front, by a soft step (a hard max put a crease along the orbit's rim, row after row)
      const over = skin - (eye.z + 0.76 * R)
      const orbit = skin - ORBIT_SOFT * R * Math.log1p(Math.exp(over / (ORBIT_SOFT * R))) * relief
      if (!hasNose) return [x, orbit]
      const medial = 1 - smooth(Math.abs(x) / halfWidth)
      const wing = 1 - smooth(Math.abs(Math.abs(x) - 0.29 * F.noseBreadth) / (0.22 * F.noseBreadth))
      const edge = 1 - smooth(Math.abs(x) / (0.54 * F.noseBreadth))
      return [x, orbit + ridge * projection * medial + alae * wing * edge]
    }) }
  }

  /** The rings of the whole head, crown first: the top of the ellipsoid, then every 5 mm of the face down to the chin plate. */
  const headRings = (): Ring[] => {
    // the rows that must be there: the chin plate, the mouth's (the lips part along it), and one at each turn of the profile, so the drawn surface has its nasion, glabella,
    // sulcus and chin where the profile does (between rows it is straight)
    const chin = [1, 2, 3, 4, 5].map((k) => yPg - (yPg - bottom) * Math.sin((k * Math.PI) / 12))
    const kept = [bottom, yMouth, yN, yG, ySn, yLs, yLi, yLipEdge, ySl, yPg, noseFloor, prn[0], ...chin]
    // the even rows between them: every 5 mm down the face, every 2.5 mm over the nose (its ridge and wings turn faster), and the crown's at 5 mm of arc
    const even: number[] = []
    const up = Math.ceil((Math.PI / 2 - 0.1) / (0.005 / semiH))
    for (let k = 0; k <= up; k++) even.push(cy + semiH * Math.cos(0.1 + ((Math.PI / 2 - 0.1) * k) / up))
    const steps = Math.max(8, Math.round((cy - bottom) / 0.005))
    for (let k = 1; k < steps; k++) {
      const y = cy - ((cy - bottom) * k) / steps
      if (y <= noseFloor || y >= yN) even.push(y)
    }
    const noseSteps = Math.ceil((yN - noseFloor) / 0.0025)
    for (let i = 1; i < noseSteps; i++) even.push(noseFloor + ((yN - noseFloor) * i) / noseSteps)
    // an even row nearer a kept one than this is dropped: a sliver of a strip between two rows a fraction of a millimetre apart turns the shading's normals at once (the
    // horizontal bands of the owner's print dono-boca-preta.png on the forehead and the nose)
    const gap = (y: number): number => (y < yN && y > noseFloor ? 0.0025 : 0.005) * 0.4
    const ys = [...kept, ...even.filter((y) => kept.every((k) => Math.abs(k - y) >= gap(y)))]
    return ys.sort((a, b) => b - a).filter((y, i, all) => i === 0 || all[i - 1]! - y > 1e-5).map(ringAt)
  }
  /**
   * Fairs the sides of the face down its rows (owner's print dono-boca-preta.png: "o rosto ainda não está melhor", horizontal bands on the forehead and the cheeks, the lips like
   * stacked rings). Each row is the head's section at its height, its front the middle line's profile (`front`) carried to the sides by `sideFall`: so the turns of the middle
   * line (the glabella, the lips' rolls, the mental sulcus) were drawn across the whole face, as ridges along the rows out to the temples and the cheeks, where the face has none.
   * Down each column of the rows the point is moved towards the mean of the rows above and below (Taubin's λ|μ, which does not shrink the surface: Taubin 1995, "A signal
   * processing approach to fair surface design", SIGGRAPH), by a share that is none on the middle line and its features (the nose, the lips, within `FAIR_FROM` of the half
   * breadth) and all of it at the sides. The caps' rows (the crown's first, the chin plate's last) do not move.
   */
  const fairSides = (rings: Ring[]): Ring[] => {
    const outlines = rings.map((r) => r.outline!.map(([x, z]) => [x, z] as [number, number]))
    const share = rings.map((r) => r.outline!.map(([x]) => smooth((Math.abs(x) / (r.breadth / 2) - FAIR_FROM) / FAIR_OVER)))
    const pass = (factor: number): void => {
      const next = outlines.map((row) => row.map(([x, z]) => [x, z] as [number, number]))
      for (let i = 1; i < rings.length - 1; i++) {
        // the neighbours weighed by their nearness (the rows are not evenly spaced)
        const up = 1 / (rings[i - 1]!.y - rings[i]!.y)
        const down = 1 / (rings[i]!.y - rings[i + 1]!.y)
        for (let k = 0; k < SEGMENTS; k++) {
          const w = factor * share[i]![k]!
          if (w === 0) continue
          for (const c of [0, 1] as const) {
            const mean = (outlines[i - 1]![k]![c] * up + outlines[i + 1]![k]![c] * down) / (up + down)
            next[i]![k]![c] = outlines[i]![k]![c] + w * (mean - outlines[i]![k]![c])
          }
        }
      }
      outlines.splice(0, outlines.length, ...next)
    }
    for (let n = 0; n < FAIR_PASSES; n++) {
      pass(TAUBIN.lambda)
      pass(TAUBIN.mu)
    }
    return rings.map((r, i) => ({ ...r, outline: outlines[i]! }))
  }
  /** The rows the skin is lofted through (`surface`), crown first: the head's rings with the nose and the cheeks drawn on them. Made once. */
  let drawn: Ring[] | undefined
  const drawnRings = (): Ring[] => (drawn ??= fairSides(headRings().map(noseRing)))
  /** The jaw line in the side view: through the hinge (the jaw joint) and the mouth line. */
  const mouthZ = front(yMouth)
  const mouthHalf = m.sections.head.face.mouthWidth / 2
  const drop = hinge[1] - yMouth
  const jawLine = (z: number): number => hinge[1] + ((yMouth - hinge[1]) * (z - hinge[2])) / (mouthZ - hinge[2])
  /** 0 behind the back of the jaw (`HINGE_BEHIND` behind the hinge, as seen from the mouth's drop below it) to 1 in front of it, over `HINGE_FADE` of the jaw's widest opening, in the angle about the hinge from straight down. */
  const behind = -Math.atan2(HINGE_BEHIND, drop)
  const inFrontOfHinge = (y: number, z: number): number => smooth((Math.atan2(z - hinge[2], hinge[1] - y) - behind) / (HINGE_FADE * input.jawMax))
  /** The share the lower lip takes of the jaw's motion where it parts from the upper one, `x` to the side: all of it in the middle, none at the corners (the mouth opens as an oval). */
  const lowerLip = (x: number): number => {
    const u = Math.abs(x)
    if (u <= mouthHalf) return 1 - (1 - CORNER_SHARE) * smooth((u - LIP_WHOLE * mouthHalf) / ((1 - LIP_WHOLE) * mouthHalf))
    return CORNER_SHARE * (1 - smooth((u - mouthHalf) / (CORNER_REACH * mouthHalf)))
  }
  /** Above the lips' parting: only round the corners, the share of the corner fading out up and out over `CORNER_REACH` mouth half widths, in to the middle over `CORNER_IN` (the upper lip's middle stays with the skull: the mouth opens round, not as a tent). */
  const aroundCorner = (x: number, y: number): number => CORNER_SHARE * (1 - smooth(Math.hypot(Math.abs(x) >= mouthHalf ? (Math.abs(x) - mouthHalf) / (CORNER_REACH * mouthHalf) : (mouthHalf - Math.abs(x)) / (CORNER_IN * mouthHalf), (y - yMouth) / (CORNER_REACH * mouthHalf))))
  /**
   * How much a point of the skin follows the jaw, 0 (stays with the skull) to 1 (moves with the jaw whole), from its place in the head's frame at rest. One surface carries the
   * whole head, the jaw's skin included; only the lips part (the mouth's slit, `surface`). Below the mouth the part that follows whole fans out from the corners of the mouth
   * (`MOUTH_FAN`); beside it the cheek stretches from the jaw line down (`CHEEK_STRETCH` of the hinge-to-mouth drop); behind the back of the jaw nothing follows. Under the chin
   * plate the weight fades out over `under` metres down (the skin under the chin and the throat, which the opening jaw stretches; the neck is drawn by its own piece). Before,
   * the jaw was a separate half of the head cut along a plane (the cut slivers stretched into shards, the jaw's cut edges showed it hollow) and the neck stayed behind when
   * the chin went down.
   */
  const follow = (x: number, y: number, z: number, under = 0): number => {
    const reach = under > 0 ? smooth((y - bottom + under) / under) : y >= bottom - 1e-6 ? 1 : 0
    if (reach === 0) return 0
    const cheek = smooth((jawLine(z) - y) / (CHEEK_STRETCH * drop))
    // the mouth's ring itself (to the float's rounding) is the upper lip's edge
    const lowerFace = lowerLip(Math.max(0, Math.abs(x) - MOUTH_FAN * Math.max(0, yMouth - y)))
    // the slit is the head surface's alone: a piece inside the head (the neck's top rings, `under` > 0) has none, and its weight falls off smoothly over the corners' reach above the
    // mouth instead of from 1 to 0 across the lips' level, which stretched the rings that stood either side of it
    const half = (CORNER_REACH * mouthHalf) / 2
    const lips = under > 0 ? Math.max(lowerFace * (1 - smooth((y - yMouth + half) / (2 * half))), aroundCorner(x, y)) : y < yMouth - 1e-6 ? lowerFace : aroundCorner(x, y)
    return reach * inFrontOfHinge(y, z) * Math.max(cheek, lips)
  }
  /**
   * The head's surface, crown to chin plate, with the mouth's slit: along the mouth's ring, between the corners of the mouth, the triangles below take a copy of each vertex,
   * so the lower lip's edge can leave the upper one. `userData.follow` is each vertex's share of the jaw's motion (`follow`; the copies the lower lip's, `lowerLip`).
   */
  const surface = (THREE: Three): THREE_NS.BufferGeometry => {
    const rings = drawnRings()
    const whole = loftGeometry(THREE, rings, { start: true, end: true, smoothEnd: true }, SEGMENTS)
    const at = rings.findIndex((r) => Math.abs(r.y - yMouth) < 1e-9)
    const position = whole.getAttribute('position')
    const index = Array.from(whole.getIndex()!.array as ArrayLike<number>)
    const points = Array.from(position.array as ArrayLike<number>)
    const weights = Array.from({ length: position.count }, (_, v) => follow(position.getX(v), position.getY(v), position.getZ(v)))
    // the chin plate's cap: the field is read at its centre like at any vertex (the plate is one plane, its weight a smooth function of where on it, so the fan's triangles shear no more than the rim's
    // neighbours do); a mean of the rim, which reaches back past the hinge where nothing follows, dragged the centre behind its neighbours and turned the fan's front triangles over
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
    // the slit from corner to corner: the ring's front vertices the lips part at, and the unsplit one past each end
    const ring = Array.from({ length: SEGMENTS }, (_, k) => at * SEGMENTS + k).filter((v) => position.getZ(v) > (rings[at]!.cz ?? 0)).sort((a, b) => position.getX(a) - position.getX(b))
    const slit: SlitColumn[] = ring
      .slice(ring.findIndex((v) => copies.has(v)) - 1, ring.reduce((last, v, i) => (copies.has(v) ? i : last), 0) + 2)
      .map((v) => ({ at: [position.getX(v), position.getY(v), position.getZ(v)], upper: weights[v]!, lower: weights[copies.get(v) ?? v]! }))
    geometry.userData.slit = slit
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
    // the body's own material, drawn from outside only: through the parted lips the cavity behind them (`drawCavity`) shows, never the light skin nor the room through the head
    const skin = kit.mesh(node, surface(THREE), 'body', [0, 0, 0], 'cranium')
    skin.userData.rings = drawnRings()
    skin.userData.follow = skin.geometry.userData.follow
    skin.userData.landmarks = landmarks
    drawCavity(THREE, kit, node, skin.geometry.userData.slit)
    drawMouthInside(THREE, kit, node, { y: yMouth, half: mouthHalf, front: frontAt(yMouth, 0), high: CAVITY_HIGH * drop })
    const lids: THREE_NS.Group[] = []
    for (const side of eyeSides) {
      const browY = eye.y + 1.9 * R
      const brow = kit.ellipsoid(node, [side.x, browY, frontAt(browY, side.x) - 0.025 * R], [1.25 * R, 0.11 * R, 0.15 * R], 'hair', 'brow')
      brow.rotation.y = Math.sign(side.x) * 0.30
      brow.rotation.z = Math.sign(side.x) * -0.10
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
    // the lips: each of its vermilion's height (K16S), its front at the profile's labrale. They meet along one line from corner to corner, thin out to nothing there and go round the face with its
    // skin; the upper one has its bow. Each goes as the skin's edge it lies on, at its own place across the mouth (its weight from x alone), and parts from the other as the skin under it does.
    const drawLip = (name: 'upper' | 'lower', y: number, z: number, height: number): void => {
      const up = name === 'upper' ? 1 : -1, depth = lips[name], wide = LIP_WIDTH[name] * mouthHalf
      const { columns, rows } = LIP_MESH, points: number[] = [], index: number[] = []
      // from inside the mouth (the first row), over the line they meet on (0), to the vermilion's border (1)
      for (let row = 0; row < rows; row++) {
        const share = Math.max(0, row - 1) / (rows - 2), out = row === 0 ? -LIP_MESH.inside : Math.sqrt(1 - (2 * share - 1) ** 2)
        for (let k = 0; k < columns; k++) {
          const u = LIP_MESH.corner * Math.sin(((k / (columns - 1)) * 2 - 1) * (Math.PI / 2)), x = u * wide
          const tapers = (1 - Math.abs(u) ** LIP_SHAPE.full) ** LIP_SHAPE.ends
          const bow = up > 0 ? 1 - LIP_SHAPE.bow * Math.exp(-((u / LIP_SHAPE.bowHalf) ** 2)) : 1
          const rise = up * share * height * tapers * bow
          // inside the mouth it goes behind the cavity's wall, which runs straight back from the line they meet on, and off it
          const off = row === 0 ? up * LIP_MESH.clear * tapers : 0
          // on the skin at its border, wherever that lies there
          points.push(x, rise + off, frontAt(yMouth + rise, x) - frontAt(y, 0) + out * depth * tapers)
        }
      }
      for (let row = 0; row + 1 < rows; row++) for (let k = 0; k + 1 < columns; k++) {
        const a = row * columns + k, b = a + columns
        if (up > 0) index.push(a, a + 1, b, a + 1, b + 1, b)
        else index.push(a, b, a + 1, a + 1, b, b + 1)
      }
      const geometry = new THREE.BufferGeometry()
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
      geometry.setIndex(index)
      geometry.computeVertexNormals()
      const mesh = kit.mesh(node, geometry, 'lip', [0, yMouth, z - depth], `lip-${name}`)
      weigh(THREE, mesh, (q) => follow(q.x, name === 'upper' ? yMouth : yMouth - 1e-5, mouthZ))
    }
    drawLip('upper', yLs, zLs, F.upperVermilion)
    drawLip('lower', yLi, zLi, F.lowerVermilion)
    return lids
  }
  /** Each vertex's share of the jaw's motion (`userData.follow`) from its place in the head's frame at rest (the mesh hangs from the head node). */
  const weigh = (THREE: Three, mesh: THREE_NS.Mesh, share: (q: THREE_NS.Vector3, v: number) => number): THREE_NS.Mesh => {
    mesh.updateMatrix()
    const position = mesh.geometry.getAttribute('position')
    const q = new THREE.Vector3()
    mesh.userData.follow = Float32Array.from({ length: position.count }, (_, v) => share(q.fromBufferAttribute(position, v).applyMatrix4(mesh.matrix), v))
    return mesh
  }
  /**
   * The mouth's cavity: a dark shell inside the head behind the lips, from the hinge's plane forward to as near the face as it stays the clearance inside the skin everywhere,
   * as wide as the mouth and centred on its line. Its upper half stays with the skull and its lower half goes with the jaw, so the parted lips always show the dark of the mouth,
   * never the inside of the head nor through it. Its sides are sewn to the lips' edges (`slit`) and meet at the corners: standing only behind the skin, the cavity left a
   * shell between the two that a look through the corners of the parted lips followed out through the cheek.
   */
  const drawCavity = (THREE: Three, kit: MannequinKit, node: THREE_NS.Object3D, slit: readonly SlitColumn[]): THREE_NS.Mesh => {
    const high = CAVITY_HIGH * drop
    const depth = mouthZ - hinge[2]
    const sphere = new THREE.SphereGeometry(1, 24, 14)
    const position = sphere.getAttribute('position')
    /** The farthest `t` up to `limit` whose point, `t * z` in front of the hinge's plane, is still the clearance inside the face. */
    const reachIn = (y: number, x: number, z: number, limit: number): number => {
      let reach = 0
      let beyond = limit
      for (let n = 0; n < 30 && beyond > 0; n++) {
        const t = (reach + beyond) / 2
        if (contains(y, x, hinge[2] + t * z, CAVITY_CLEARANCE)) reach = t
        else beyond = t
      }
      return reach
    }
    // each vertex of a sphere about the hinge's plane at the mouth's height, its front half reaching forward until it is the clearance inside the face (so the dark lies
    // right behind the lips everywhere across the mouth, the corners too), its back half a share of that behind the plane
    for (let v = 0; v < position.count; v++) {
      // the sphere's disc seen from the front, spread over the square (Fong's elliptical grid mapping): the cavity is as wide as the mouth at every height of the parted lips, not an
      // ellipse that narrows to a point at the corners, where the lips part too and a look in from aside passed beside it
      const [u, w] = [position.getX(v), position.getY(v)]
      const root = (q: number): number => Math.sqrt(Math.max(0, q))
      const across = (root(2 + u * u - w * w + 2 * Math.SQRT2 * u) - root(2 + u * u - w * w - 2 * Math.SQRT2 * u)) / 2
      const up = (root(2 - u * u + w * w + 2 * Math.SQRT2 * w) - root(2 - u * u + w * w - 2 * Math.SQRT2 * w)) / 2
      const x = CAVITY_WIDE * mouthHalf * across
      const y = yMouth + high * up
      const z = position.getZ(v)
      // a vertex turned to the side reaches the face at a longer way along its own direction
      const reach = z > 0 ? reachIn(y, x, z, (2 * semiL) / z) : 0
      position.setXYZ(v, x, y, hinge[2] + (z > 0 ? reach * z : CAVITY_BACK * depth * z))
    }
    // behind the lips its front is drawn in, past the teeth: the dark they stand before. It goes with the jaw as it did where it stood (`stood`): drawn in, it would stay
    // behind and stand up before the lower teeth
    const stood = Array.from({ length: position.count }, (_, v) => position.getZ(v))
    for (let v = 0; v < position.count; v++) {
      const [x, y, z] = [position.getX(v), position.getY(v), position.getZ(v)]
      if (z < hinge[2] + depth / 3) continue
      const rim = Math.max(Math.abs(x) / (CAVITY_OPEN * mouthHalf), Math.abs(y - yMouth) / (CAVITY_OPEN * high))
      if (rim < 1) position.setZ(v, Math.max(hinge[2], z - CAVITY_IN * mouthHalf * smooth((1 - rim) * 6)))
    }
    const points = Array.from(position.array as ArrayLike<number>)
    const index = Array.from(sphere.getIndex()!.array as ArrayLike<number>)
    sphere.dispose()
    // the sides: for each column of the slit the skin's vertex and the point straight behind it, once for the upper lip's edge and once for the lower's, each going with its edge.
    // At the corners the two edges are one, so the sides meet there and close the mouth
    const mouthSides: number[] = []
    const first = points.length / 3
    for (const { at: [x, y, z], upper, lower } of slit) {
      const behind = hinge[2] + reachIn(y, x, 1, z - hinge[2]) - WALL_DEEP
      for (const share of [upper, lower]) {
        points.push(x, y, z, x, y, behind)
        mouthSides.push(share, share)
      }
    }
    // four vertices a column: the upper edge and its point behind, the lower edge and its own; the upper wall faces down and the lower one up
    for (let k = 0; k + 1 < slit.length; k++) {
      const up = first + 4 * k
      const low = up + 2
      index.push(up, up + 1, up + 5, up, up + 5, up + 4, low, low + 5, low + 1, low, low + 4, low + 5)
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
    geometry.setIndex(index)
    geometry.computeVertexNormals()
    // the joints' dark material, shared (no material of its own), drawn from both sides: its front folds a little as the jaw opens
    const cavity = kit.mesh(node, geometry, 'dark', [0, 0, 0], 'mouth')
    // its lower half goes as the lower lip's edge, its upper half as the upper's, at the same place across the mouth (it spans the parted lips everywhere); its back
    // stays (the jaw turning about the hinge folded the back of the cavity over)
    weigh(THREE, cavity, (q, v) => smooth(((stood[v] ?? q.z) - hinge[2] + CAVITY_BACK * depth) / depth) * (q.y < yMouth - 1e-6 ? lowerLip(q.x) : aroundCorner(q.x, yMouth)))
    ;(cavity.userData.follow as Float32Array).set(mouthSides, first)
    return cavity
  }

  /**
   * The thyroid cartilage's prominence on the throat (T20, over puberty; none for a woman or a child, whose throat is the reference): an ellipsoid on the neck's node at the
   * C4-C5 disc (`THYROID_AT` of the way down the neck's front from the chin, at `chin`, to the sternal notch, at `notch`, both in the neck node's frame), its front
   * `F.thyroid.prominence` out of the neck's front there (`frontAt`).
   */
  /** The heights of the face's landmarks in the head joint's frame (Farkas' names): what the drawing put where, for the checks. */
  const landmarks = { v: top, g: yG, n: yN, zy: yZy, sn: ySn, sto: yMouth, go: yGo, sl: ySl, gn: bottom }

  return { cy, bottom, semi: [semiB, semiH, semiL] as V3, cz: 0, yMouth, landmarks, front, back, contains, follow, drawHead, hairAnchors: hairAnchors() }
}
export type Face = ReturnType<typeof createFace>
