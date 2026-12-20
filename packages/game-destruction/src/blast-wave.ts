import { DEFAULT_BLAST_IMPULSE, outlineArea, reflectedLoad, waveWork } from '@adatechnology/game-contracts'
import type { WaveLoad, WaveWork, WaveWorkInput } from '@adatechnology/game-contracts'
import type { BlastCasing } from '@adatechnology/game-contracts'
import { sidesOf } from './math'
import type { PartShape, Vec3 } from './types'

export { reflectedLoad, waveWork }
export type { WaveLoad, WaveWork, WaveWorkInput }

/**
 * The physics of a blast on a part and of the fragments of its case. Pure functions in SI units (kg, m, s, Pa, J).
 *
 * Wave: the charge is a TNT equivalent `W` (kg); the scaled distance is `Z = R / W^(1/3)` (Hopkinson-Cranz). Peak overpressure and positive impulse of the side-on wave are Kinney and
 * Graham's fits (1985), the wall reflects them (Rankine-Hugoniot for the pressure, the Kingery-Bulmash ratio for the impulse). A part is loaded over the area it shows the charge,
 * and the energy it takes is the smaller of the two asymptotes of its pressure-impulse diagram (Baker et al. 1983, Smith and Hetherington 1994): the impulsive one, `J^2 / 2m`
 * (the load is over before the part moves), and the quasi-static one, `P A d` (the pressure holds while the part moves through its own thickness `d`).
 * Fragments: Mott's distribution of the case mass, Gurney's first speed, drag of a tumbling piece (see `casingFragments`).
 */

/** kg/m3 */
const AIR_DENSITY = 1.2
/** Presentation area of a tumbling irregular fragment over the area of the sphere of the same volume, times its drag coefficient (about 1.5 x 1.0; Held, Mott fragments). */
const DRAG_AREA_FACTOR = 1.5
/** kg/m3 */
const STEEL_DENSITY = 7850
/** m/s: a fragment slower than this does nothing the wave did not (a steel piece of 0.2 g at 30 m/s carries 0.1 J). */
export const FRAGMENT_MIN_SPEED = 30
/** Large-deflection stiffening of a glass plate over the linear plate theory (the membrane takes load once it bends past its thickness): windows break at 1 to 7 kPa, not at 1. */
const GLASS_STIFFENING = 2.5
/** Roark, table 11.4 case 10a: maximum stress of a square plate simply supported on its edges under uniform pressure `q`, `0.287 q b^2 / t^2` (Poisson 0.3). */
const PLATE_COEFFICIENT = 0.2874
/** Maximum stress of a simply supported beam under uniform load `q` per unit width: `M = q L^2 / 8` over `t^2 / 6`, `0.75 q L^2 / t^2`. */
const BEAM_COEFFICIENT = 0.75
/** Roark, table 11.4 case 10a: maximum deflection of that plate, `0.0444 q b^4 / (E t^3)`, at its failure stress `0.0444 / 0.2874 sigma b^2 / (E t)`. */
const PLATE_DEFLECTION = 0.0444 / PLATE_COEFFICIENT
/** Midspan deflection of that beam, `5 q L^4 / (384 E I)`, at its failure stress `(5 / 24) sigma L^2 / (E t)`. */
const BEAM_DEFLECTION = 5 / 24
/** Under this ductility a material breaks at its elastic limit, with no plastic range (the crack threshold of the destruction world): glass, ceramic, cast iron, masonry, MDF. */
const BRITTLE_DUCTILITY = 0.3
/** Biggs 1964, table 5.5 (UFC 3-340-02 table 3-12): load-mass factor of a square plate simply supported on four edges under uniform load, elastic range (K_L 0.45, K_M 0.31). */
const PLATE_LOAD_MASS_ELASTIC = 0.68
/** Biggs 1964, table 5.1 (UFC 3-340-02 table 3-12): simply supported beam under uniform load, elastic range (K_L 0.64, K_M 0.50). */
const BEAM_LOAD_MASS_ELASTIC = 0.78

/** Kilograms of TNT per joule of the blast `energy`, when the charge does not say its TNT equivalent: the arsenal's scale (the M67 is 0.24 kg for 200 kJ). */
export const TNT_PER_JOULE = DEFAULT_BLAST_IMPULSE.tntPerJoule

/** Area in m2 that a shape shows to a charge in the direction `toward` (a unit vector from the part to the charge, in the part's frame). */
export function projectedArea(shape: PartShape, toward: Vec3): number {
  const [dx, dy, dz] = [Math.abs(toward[0]), Math.abs(toward[1]), Math.abs(toward[2])]
  if (shape.kind === 'box') return dx * shape.size[1] * shape.size[2] + dy * shape.size[0] * shape.size[2] + dz * shape.size[0] * shape.size[1]
  if (shape.kind === 'cylinder') return Math.PI * shape.radius ** 2 * dy + 2 * shape.radius * shape.height * Math.sqrt(Math.max(0, 1 - dy * dy))
  // a convex solid shows half the sum of its faces, each by how square it stands to the charge
  if (shape.kind === 'prism') return dy * outlineArea(shape.outline) + (shape.height / 2) * sidesOf(shape.outline).reduce((t, side) => t + Math.abs(side.nx * toward[0] + side.nz * toward[2]) * side.length, 0)
  return Math.PI * shape.radius ** 2
}

/** What a part takes of the wave to fail: the pressure it holds (Pa) and the work to break it (J). */
export interface FailureWork {
  readonly pressure: number
  readonly work: number
}

export interface FailureInput {
  /** `MaterialDef.failureMPa` */
  readonly failureMPa: number
  readonly ductility: number
  /** A stick (a leg, a rod, a handle) loaded across its length, not a plate: `sigma = 0.75 q L^2 / t^2` (simply supported beam under uniform load) instead of the plate's 0.287. */
  readonly isBeam?: boolean
  /** Glass-like plates stiffen once they bend past their thickness. */
  readonly isGlass: boolean
  /** m */
  readonly thickness: number
  /** m: the short span of the part. */
  readonly span: number
  /** m2: the area the wave loads (`WaveWork.loaded`). */
  readonly loaded: number
  /** GPa: the material's modulus (`MaterialDef.failureGPa`): how far the part bends at its failure stress, at most its thickness. Without it the part bends through its thickness. */
  readonly elasticGPa?: number | undefined
}

/**
 * When a part fails under the blast, as a plate (or, long and thin, as a beam): linear plate theory gives the pressure `q = sigma t^2 / (0.287 b^2)` (Roark; large-deflection stiffening of glass x2.5) with `t` the
 * thickness and `b` the short span. Below `q` the part does not fail however long the load lasts (the vertical asymptote of the pressure-impulse diagram). A 4 mm pane 1 m wide fails at
 * 6.3 kPa, as windows do (under 3.4 kPa to 14 kPa in the blast trials); a 13 cm brick wall 3 m wide at 2 kPa.
 *
 * Above it the part fails when the wave's work (`waveWork`: the kinetic energy `J^2 / 2m` the impulse gives the part as a rigid body) reaches what the part takes to fail, through Biggs'
 * equivalent single-degree-of-freedom system (Biggs 1964, ch. 5; UFC 3-340-02 ch. 3): mass `K_M m`, load `K_L F`, stiffness `K_L k`. An impulse `J` gives it `(K_L J)^2 / (2 K_M m)`.
 * A brittle material (ductility under 0.3) breaks at its elastic limit, `mu = 1`: it stores `K_L R x_el / 2` (`R = q A`), `K_L` falls out and the work is `K_LM R x_el / 2`, `K_LM = K_M / K_L`
 * of the elastic range. `x_el` is the deflection at the failure stress, `0.1545 sigma b^2 / (E t)` for the plate (Roark 11.4 case 10a), `0.208 sigma L^2 / (E t)` for the beam, at most the
 * thickness: past it the plate carries the load as a membrane and small-deflection theory no longer holds (Roark 11.11), so a thin pane and a material with no `elasticGPa` (masonry) take
 * `x_el = t`. A 2 cm cast-iron stove plate 45 cm wide fails at 1.03 MPa and bends 2.35 mm: it takes 167 J, which C4 half a metre away gives it (242 J).
 *
 * A ductile material keeps `(0.5 + 0.5 ductility) q A x_el (1 + 25 ductility^2)`, no load-mass factor: a mild steel plate fails only after twenty times its thickness, and its dents and
 * the chairs a blast hurts are calibrated on it.
 */
export function failureWork(input: FailureInput): FailureWork {
  const ratio = input.thickness / Math.max(input.span, input.thickness)
  const stiffening = input.isGlass ? GLASS_STIFFENING : 1
  const pressure = (stiffening * input.failureMPa * 1e6 * ratio * ratio) / (input.isBeam ? BEAM_COEFFICIENT : PLATE_COEFFICIENT)
  const span = Math.max(input.span, input.thickness)
  const elastic = input.elasticGPa === undefined ? input.thickness : Math.min(input.thickness, ((input.isBeam ? BEAM_DEFLECTION : PLATE_DEFLECTION) * input.failureMPa * 1e6 * span * span) / (input.elasticGPa * 1e9 * input.thickness))
  if (input.ductility < BRITTLE_DUCTILITY) return { pressure, work: ((input.isBeam ? BEAM_LOAD_MASS_ELASTIC : PLATE_LOAD_MASS_ELASTIC) * pressure * input.loaded * elastic) / 2 }
  const deflection = elastic * (1 + 25 * input.ductility * input.ductility)
  return { pressure, work: (0.5 + 0.5 * input.ductility) * pressure * input.loaded * deflection }
}

/** The numbers of the fragments a case throws. */
export interface CasingFlight {
  /** Mott's scale in kg: the case breaks into `mass / (2 scale)` pieces whose mean mass is `2 scale`. */
  readonly mottScale: number
  /** First speed in m/s (Gurney). */
  readonly speed: number
}

/** Mott's scale and Gurney's first speed of a case. `v = sqrt(2E) / sqrt(M/C + k)` with `k` 3/5 for a sphere and 1/2 for a cylinder (Gurney 1943, Kennedy 1970). */
export function casingFlight(casing: BlastCasing): CasingFlight {
  const k = casing.geometry === 'cylinder' ? 0.5 : 0.6
  return {
    mottScale: casing.mass / (2 * Math.max(1, casing.fragments)),
    speed: casing.gurneyVelocity / Math.sqrt(casing.mass / Math.max(casing.chargeMass, 1e-6) + k),
  }
}

/**
 * Mass in kg of one fragment drawn with `u` (0..1) from Mott's distribution `N(m) = N0 exp(-sqrt(m / mu))`: `m = mu ln(1/u)^2`. The heaviest piece of the case is the one with
 * `N(m) = 1`, so `u` is not taken under `1 / fragments`.
 */
export function mottMass(u: number, scale: number, fragments: number): number {
  const lowest = 1 / Math.max(1, fragments)
  return scale * Math.log(1 / Math.max(u, lowest)) ** 2
}

/** Diameter in mm of the sphere of the volume of a fragment of `mass` kg: the calibre of the hole it makes. */
export function fragmentCaliberMm(mass: number): number {
  return 2000 * Math.cbrt((3 * mass) / (4 * Math.PI * STEEL_DENSITY))
}

/** 1/m: the speed of a fragment falls as `exp(-k d)`, `k = rho_air C_d A / 2m` (the slowing of a piece against the air in front of it). */
export function fragmentDrag(mass: number): number {
  const sphereArea = Math.PI * Math.cbrt((3 * mass) / (4 * Math.PI * STEEL_DENSITY)) ** 2
  return (AIR_DENSITY * DRAG_AREA_FACTOR * sphereArea) / (2 * mass)
}

/** Nose factor of the modified NDRC formula for a blunt, irregular steel fragment (0.72 flat, 0.84 blunt, 1.0 round, 1.14 very sharp): the default of `BlastCasing.noseFactor`. */
const BLUNT_FRAGMENT_NOSE = 0.84
/** The modified NDRC constant in SI units: `G = 3.8e-5 N M / (d sqrt(f'c)) (V / d)^1.8`, M in kg, d in m, V in m/s, f'c in Pa. */
const NDRC_CONSTANT = 3.8e-5

export interface ConcretePerforationInput {
  /** kg */
  readonly mass: number
  /** m: the diameter of the projectile (for a fragment, the sphere of its volume). */
  readonly caliber: number
  /** m/s: its speed when it reaches the face. */
  readonly speed: number
  /** MPa: the concrete's compressive strength (`MaterialDef.strength.compressiveMPa`). */
  readonly compressiveMPa: number
  /** Nose factor (`BlastCasing.noseFactor`); 0.84, a blunt irregular fragment, when not given. */
  readonly nose?: number | undefined
}

/** Depth a projectile goes into concrete and the thickness it goes through, in metres. */
export interface ConcretePerforation {
  readonly depth: number
  readonly perforation: number
}

/**
 * NDRC modificado (Kennedy 1976), conhecimento geral, não conferido em norma. With `G = 3.8e-5 N M / (d sqrt(f'c)) (V / d)^1.8` (SI: M kg, d m, V m/s, f'c Pa; N the nose
 * factor, 0.84 for a blunt irregular fragment) the depth of penetration is `x / d = 2 sqrt(G)` for `G <= 1` and `x / d = G + 1` above, and the thickness the projectile goes
 * through is `e / d = 3.19 (x / d) - 0.718 (x / d)^2` for `x / d <= 1.35` and `e / d = 1.32 + 1.24 (x / d)` above (fitted up to `x / d = 13.5`; past it the line is extended).
 * In C25 a 0.19 g piece of an M67 at 2073 m/s goes 32 mm in and through 45 mm; a 49 g piece of a pipe bomb at 1184 m/s 119 mm in and through 178 mm.
 */
export function concretePerforation(input: ConcretePerforationInput): ConcretePerforation {
  const { mass, caliber, speed } = input
  if (!(mass > 0) || !(caliber > 0) || !(speed > 0)) return { depth: 0, perforation: 0 }
  const g = (NDRC_CONSTANT * (input.nose ?? BLUNT_FRAGMENT_NOSE) * mass) / (caliber * Math.sqrt(input.compressiveMPa * 1e6)) * (speed / caliber) ** 1.8
  const relative = g <= 1 ? 2 * Math.sqrt(g) : g + 1
  const through = relative <= 1.35 ? 3.19 * relative - 0.718 * relative * relative : 1.32 + 1.24 * relative
  return { depth: relative * caliber, perforation: through * caliber }
}

/** m per ft, lb per kg, psi per MPa: the UFC's spall curves are in US units. */
const FOOT = 0.3048
const POUND = 0.45359237
const PSI_PER_MPA = 145.0377
/** kg/m3: cast TNT, for the radius of the sphere a charge is (the range of a charge in contact is from the face to its centre). */
const TNT_DENSITY = 1600
/** UFC 3-340-02 (2008) §4-55, Eq. 4-181a: the burst configuration factor of a charge in free air (1.0 is a charge on the ground, a surface burst). */
const FREE_AIR_BURST = 0.5
/**
 * UFC 3-340-02 §4-55: the spall parameter's fitted span (0.5 <= Ψ <= 14). Closer in than its low end (a large charge on the face) the curves are held at it; farther out than
 * its high end nothing spalls: no test there to say otherwise, and the curves fall fast toward it (at Ψ = 14 the spall threshold is a few centimetres).
 */
const SPALL_PARAMETER_MIN = 0.5
const SPALL_PARAMETER_MAX = 14

export interface ConcreteSpallInput {
  /** kg of TNT. */
  readonly tnt: number
  /** m from the charge's centre to the nearest point of the face (0 for a charge on it or in it). */
  readonly standoff: number
  /** MPa: the concrete's compressive strength (`MaterialDef.strength.compressiveMPa`). */
  readonly compressiveMPa: number
}

/** The thickest concrete (m) a charge spalls the far face of, and the thickest it breaches; 0 for none. */
export interface ConcreteSpall {
  readonly spall: number
  readonly breach: number
}

/**
 * UFC 3-340-02, "Structures to Resist the Effects of Accidental Explosions" (US DoD, 5 Dec 2008), §4-55 "Prediction of Concrete Spalling", Eq. 4-178 to 4-181a: the
 * threshold curves of spall and breach drawn as upper bounds of the test data (Fig. 4-65a). With R the range from the face to the charge's centre (ft), f'c in psi and the
 * adjusted charge `Wadj = Bf W` (lb; `Bf` 0.5 in free air, `Cf` 1, no case counted, `Wc = 0`), the spall parameter is `Ψ = R^0.926 f'c^0.266 Wadj^-0.353` (Eq. 4-180a) or, for a
 * charge in contact, `Ψ = 0.527 R^0.972 f'c^0.308 Wadj^-0.341` (Eq. 4-180b); the far face spalls up to `h = R / (-0.02511 + 0.01004 Ψ^2.5 + 0.13613 Ψ^0.5)` (Eq. 4-178)
 * and is breached up to `h = R / (0.028205 + 0.144308 Ψ + 0.049265 Ψ^2)` (Eq. 4-179). Ψ under 0.5 is held at 0.5, over 14 is no spall (`SPALL_PARAMETER_MAX`). In C25
 * a 0.76 kg block of C4 on the face (R its radius, 4.8 cm) breaches up to 0.18 m and spalls up to 0.35 m; an M67 (0.24 kg) 0.12 m and 0.24 m.
 */
export function concreteSpall(input: ConcreteSpallInput): ConcreteSpall {
  const { tnt, compressiveMPa } = input
  if (!(tnt > 0) || !(compressiveMPa > 0)) return { spall: 0, breach: 0 }
  const radius = Math.cbrt((3 * tnt) / (4 * Math.PI * TNT_DENSITY))
  const contact = !(input.standoff > radius)
  const range = (contact ? radius : input.standoff) / FOOT
  const fc = compressiveMPa * PSI_PER_MPA
  const w = (FREE_AIR_BURST * tnt) / POUND
  const raw = contact ? 0.527 * range ** 0.972 * fc ** 0.308 * w ** -0.341 : range ** 0.926 * fc ** 0.266 * w ** -0.353
  if (raw > SPALL_PARAMETER_MAX) return { spall: 0, breach: 0 }
  const psi = Math.max(SPALL_PARAMETER_MIN, raw)
  return {
    spall: (range / (-0.02511 + 0.01004 * psi ** 2.5 + 0.13613 * Math.sqrt(psi))) * FOOT,
    breach: (range / (0.028205 + 0.144308 * psi + 0.049265 * psi * psi)) * FOOT,
  }
}
