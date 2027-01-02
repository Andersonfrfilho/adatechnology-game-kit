import { SUPPORT_TOLERANCE, distributeLoads, restsOver, solveSupports } from '@adatechnology/game-load-path'
import type { PlanePoint, SupportGraph } from '@adatechnology/game-load-path'
import { evaluateObjectTruss } from './truss-stability'
import type { ObjectTrussEvaluation } from './truss-stability'
import { failureWork, FRAGMENT_MIN_SPEED, TNT_PER_JOULE, casingFlight, concretePerforation, concreteSpall, fragmentCaliberMm, fragmentDrag, mottMass, projectedArea, waveWork } from './blast-wave'
import { chainDelayOf, drawChainDelay, FIRE_PRIME_C, shotDamageFractionOf } from './chain'
import type { ChainTrigger } from './chain'
import { planFragments } from './fracture'
import type { PlannedFragment } from './fracture'
import { BREACH_GRID_CAP, boxMinus, cellsOutside, cellsWithin, clumpPieces, clumpUnits, holeInBox, marksInBox, planeAxes, unitGrid, unitRowsWithin, unsupportedCells } from './breach'
import type { LocalHole, UnitCell } from './breach'
import { buildPartGrid, PART_GRID_MIN_PARTS } from './part-grid'
import type { PartGrid } from './part-grid'
import { faceAxis, faceOfNormal, layersEnergy, layersThickness, MAX_SPALLS, outerLayer, resolveLayer, thinAxisOf, thinSidesOf, tornPatchAt } from './layers'
import type { LayerRT, TornPatch } from './layers'
import type { BowedStretch } from './rebar'
import { bendBar, clipBarsToBox, clipBarsToDisc, clipBarsToVolume, isMember, memberStirrups, mergeBars, barAxis, REBAR_COVER, rebarBars, rebarMass, ringArea, ringSectionOf, STEEL_DENSITY, stretchBow, tearBarsByDisc, TORN_BAR_CURL } from './rebar'
import type { Bar, RingSection } from './rebar'
import { bondBreaks, impactDuration, sharedFaceArea, stopDeceleration } from './bond-impact'
import {
  GRAVITY, bendGeometry, blastImpulse, isReinforced, isSlender, elasticEnergy, impulseEnergy, isFlexural, lineLoad, momentOfEnergy, resolveFlexure, resolveMasonry, sectionMoments, sectionWidth,
  spanMoment, spanOf, tensionSteel,
} from './flexure'
import type { BendGeometry } from './flexure'
import { buriedTransmission, tntKilogramsOf } from './buried-charge'
import { footingSoil, pileCapacity, pileStiffness, profileOf, resolveSoil, soilAt, solveFoundation, stiffnessCentre, subgradeModulus, yieldSprings } from './soil'
import type { SoilSpring } from './soil'
import { judgeBeam, judgePlate } from './foundation-span'
import type { VoidRun } from './foundation-span'
import { BEND_MIN, BEND_MAX, plasticBend, plateHinge, pressedAgainstFloor, snapRatio } from './bending'
import { BEAM_SPREAD, DISTORTION_BASE, distortionOf, FOOTPRINT_MAX_SAMPLES, FOOTPRINT_STEP, mergeSettlement, relativeToChord, resolveGroundLoss, SETTLEMENT_POINTS, settlementAt, settlementProfile, shaftEmbedmentAfter, shaftHolds, smoothProfile, undercutAt } from './ground-loss'
import { analyzeWind, damperTuning, exposureOf, gustAt, makeGust, meanHeightFactor, resolveWind, shapeAt, stepSway, tensionCapacity } from './wind'
import type { Gust, ResolvedWind, SwayState, SwaySystem, WindAnalysis, WindCase, WindPartInput } from './wind'
import { JOINT_DEFAULTS, inferJoints, MATERIALS, partCapacity, partMass, partThickness, partVolume, fragility, DMG_PER_J } from './materials'
import { fineFuelBurnFraction } from './fine-fuel'
import { aabbOf, createRng, distanceToShape, quat, quatFromEuler, rayShape, rotateVec, shapeArea, shapeBound, shapeDims, surfacePoint, toLocal, toWorld, vec } from './math'
import { rayShapeInto, rotateVecInto } from './ray-into'
import { placeProxy, PROXY_PART, rayProxyInto } from './proxy-ray'
import type { PlacedProxy, ProxyHit } from './proxy-ray'
import type { ShapeRayInto } from './ray-into'
import type { DestructibleImpl } from './contracts'
import { assemblyFlex } from './assembly-flex'
import type { FlexJoint, FlexPart } from './assembly-flex'
import { boundsInFrame, boundsTouch, grownBy, rayMissesBounds, sphereTouchesBounds, SWEEP_BROAD_SLACK, sweptBounds } from './sweep-broad-phase'
import type { SweepBounds } from './sweep-broad-phase'
import { hostedPieces, hostedSolids, hostedStandIns } from './hosted-solids'
import type { HostedSolid } from './hosted-solids'
import type {
  AddOptions, Crack, DamageType, DebrisKind, DestructibleSpec, Dent, DestructionEvent, DestructionEventType, DestructionOptions, DestructionSnapshot,
  DamageStage, DestructionWorld, RayBroadPhase, PartSurfaceTracer, Fragment, FractureStyle, Hit, HitResult, Hole, JointSpec, JointState, MaterialDef, MaterialId, ObjectRuntime, ObjectState, PartRuntime, PartSpec, RaycastOptions,
  PartState, Quat, RayHit, ToolKind, Vec3, SoilProfile, SoilState, WindOptions, WindState, GroundLoss, PartSettlement,
  BlastCharge, BlastOptions, BlastReport, ConfinementOptions, FragmentHitOptions, ShelterOptions,
  BallisticExtras, ExplosionJob, SweepProbe, CarryHands,
} from './types'
import { bodyImpulse, chargeFireball, DEFAULT_BLAST_IMPULSE, fireballDose, fuelFireball, ignitionChance, ignitionDose, resolveIgnitionRules, sideOnOverpressure, sparkTargetFactor } from '@adatechnology/game-contracts'
import type { Fireball, LumpCast, ProxyBox } from '@adatechnology/game-contracts'

/** Hit points removed per joule (before the material's `damageScale`). */
/** Metres: a ductile part this thin or thinner dishes around a bullet hole. */
const THIN_SHEET_DISHING = 0.005
/** Viscosity (mPa·s) past which the flow out of a small hole is laminar and falls with the viscosity (Reynolds of a 9 mm jet about 10): honey and shampoo ooze, oil still runs. */
const LAMINAR_VISCOSITY = 800
/** Radius of the patch a round tears out of a coat that tears (cloth, paper), in calibres: a ragged hole a little wider than the round. */
export const TEAR_CALIBERS = 1.1
/**
 * Strain at break from which a sheet lets a round through by parting round it (`MaterialDef.elongation`): the measured families sit far apart (paper 1–3 %, woven cloth
 * 15–30 %, leather 30–60 %, rubber 300–700 %), and any value in that gap splits them the same way.
 */
const ROUND_PASS_ELONGATION = 0.1
/** Share of a thin tube's perimeter the holes of one stretch take before its section yields there: a plastic hinge forms and what stands above leans on it (`wearsShell`). */
const SHELL_YIELD_SHARE = 0.5
/** Diameters of bar a tear stretches at least: the gauge NBR 7480 measures a bar's elongation on (10 Φ). */
const TEAR_GAUGE_BARS = 10
/** Yield of a steel whose material says none (MPa): mild steel. */
const STEEL_YIELD_MPA = 250
/** Rays of a box sweep start this far inside its face, so that a box touching a wall still sees it. */
const SWEEP_BACK = 0.01
/** Metres past the ends of a ray's span the blocks out of a part are still looked at (`pastChips`): its points lie a few tenths of a millimetre past them at most. */
const SPAN_SLACK = 1e-3
/** Metres past a joint's contact region at which it takes half of a blunt blow to its part: the blow is taken where it lands, not along the whole part. */
const BLUNT_JOINT_FALLOFF = 0.5

/** Where the rays of a box sweep leave from: a grid on each face the box moves toward. */
function sweepOrigins(box: { readonly min: Vec3; readonly max: Vec3 }, d: Vec3, spacing: number): Vec3[] {
  const origins: Vec3[] = []
  const line = (from: number, to: number): number[] => {
    const n = Math.max(1, Math.ceil((to - from) / spacing))
    return Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n)
  }
  for (const axis of [0, 1, 2] as const) {
    if (Math.abs(d[axis]) < 1e-3) continue
    const lead = d[axis] > 0 ? box.max[axis] - SWEEP_BACK : box.min[axis] + SWEEP_BACK
    const u = ((axis + 1) % 3) as 0 | 1 | 2
    const v = ((axis + 2) % 3) as 0 | 1 | 2
    for (const a of line(box.min[u], box.max[u])) {
      for (const b of line(box.min[v], box.max[v])) {
        const point: Vec3 = [0, 0, 0]
        point[axis] = lead
        point[u] = a
        point[v] = b
        origins.push(point)
      }
    }
  }
  return origins
}
/** Metres: a ductile part this thin or thinner is a foil-like sheet (a drink can, a food tin): a blow folds it where it lands, a blade cuts through it. */
const THIN_SHEET_CRUSH = 0.0005
/** Metres: the widest dent a blow leaves on such a sheet; the sheet folds under the fist, the shoe or the corner it lands on, not under the whole reach of the blow. */
const THIN_SHEET_CONTACT = 0.025
/** Metres: a ductile metal wall this thin or thinner (a casing, a slat, a tube of sheet) rips under blows that add up to its work of tearing; a plate only dents. */
const SHEET_TEAR_MAX = 0.002
/** Metres of tear a blow loads (the patch of sheet it pulls on) and the strain the sheet is pulled to before it rips: the work of tearing is stress x wall x span x strain. */
const SHEET_TEAR_SPAN = 0.2
const SHEET_TEAR_STRAIN = 0.1
/** How far across the blow (per unit along it) the fragments of a part it broke are spread, by where each lay from the point struck. */
const THROW_SPREAD = 0.6
/** Most fragment rays cast by one blast when the charge does not say. */
const FRAGMENT_RAYS = 256
/**
 * The most pieces of a case one ray may stand for past the cap (`throwCasing`; `DestructionOptions.fragmentMaxWeight`). With half the default cap kept for the pieces not at a
 * registered body, the largest case in the data (the M67's 1000 pieces) stands at most 1000 / 128 = 7.8 a ray; past the bound the excess is dropped, not piled on a few rays
 * whose weighted damage would go into one part each.
 */
const FRAGMENT_MAX_WEIGHT = 8
/**
 * Blast options (all off until asked for). Shelter: a part the line from the blast to the target crosses lets through `exp(-r / k)`, `r` being the
 * hit points of the slab it crosses per square metre (`hpPerKg * density * path * damageScale.shelter`). Fragment hits: up to 24 fragments, half their
 * kinetic energy lands as a blunt hit, thrown at most 6 m (and `speed * 0.4 s`) within 10 degrees of their aim. Confinement: 26 rays reaching
 * `1.5 * radius`, multiplier `1 + 1.5 * closedShare^2 * clamp(radius / meanDistance, 0, 2)` up to 3.
 */
export const SHELTER_DEFAULTS: Required<ShelterOptions> = { k: 2800, brokenTransmission: 0.5, minPath: 0.005 }
export const FRAGMENT_HIT_DEFAULTS: Required<FragmentHitOptions> = { max: 24, energyFactor: 0.5, hitType: 'blunt', range: 6, flightTime: 0.4, spread: 10, aim: 40 }
export const CONFINEMENT_DEFAULTS: Required<ConfinementOptions> = { rays: 26, reach: 1.5, gain: 1.5, power: 2, max: 3 }
const FLAMMABLE_FLUIDS = ['gas', 'fuel']
/** kg/L of liquefied petroleum gas and of petrol. */
const LPG_KG_PER_L = 0.51
const PETROL_KG_PER_L = 0.75
/** Share of its ignition dose under which the heat of a fireball is not worth a part's notice (and its line of sight is not cast). */
const MIN_HEAT_SHARE = 0.05
/** Diameter in metres of the opening `vent` makes when none is given: a cylinder valve (about 8 mm). */
const VENT_DIAMETER = 0.008
/** A flame lights a flammable leak when it reaches this temperature (the auto-ignition of propane in air is about 470 °C; a lighter flame is above 1000 °C). */
const FLAME_LIGHTS_LEAK_C = 470
/** Cosine of the tilt past which a `resting` joint lets go: what only lies on a part (a book on a shelf) slides off once it leans past about 30°. */
const RESTING_HOLD_COS = Math.cos(Math.PI / 6)
/** Staged parts: default breach radius (m), blast multiplier on the breach area, area a part must lose to open (m²), and the share of capacity the bare cage keeps. */
const BREACH_RADIUS = 0.55
const BREACH_BLAST_FACTOR = 6
const BREACH_AREA = 0.25
/** Metres of reach per cube root of kilojoule for a blast to open a breach. */
const BREACH_BLAST_REACH = 0.12
/** Share of the breach reach within which a blast cuts a reinforced wall through (a charge at or near contact opens a breach); further off it blows its concrete out block by block. */
const MEMBER_CUT_REACH = 0.5
/** Kilograms of TNT that cut a square inch of section of mild steel at contact (FM 5-250, steel cutting charges, structural steel: P = 3/8 A pounds, A in in²). */
const STEEL_CUT_TNT_KG_PER_IN2 = 0.4536 * 0.375
/** Metres in an inch. */
const INCH = 0.0254
/** Density of cast TNT (kg/m³): the size of the sphere a charge of it makes. */
const TNT_DENSITY = 1600
/** Young's modulus of steel (GPa) when its material does not give one. */
const STEEL_ELASTIC_GPA = 200
/** Effective length factor of a bar bared across a cut bowing on its own: both ends held fast in the concrete, the block above one for all bars (Euler, fixed-fixed). */
const BAR_BUCKLING_K = 0.5
/**
 * Effective length factor of the whole cage swaying over a cut under the weight above: both ends held fast against turning (the bars run on into the concrete under the
 * cut and into the block above, and the block cannot turn on bars that push and pull either side of it), the top free to move sideways: AISC 360-16 Commentary
 * table C-A-7.1, case (d), K = 1.0.
 */
const BAR_SWAY_K = 1
/** Share of its hit points a blast leaves a reinforced member with: the wave loads it whole, so it weakens it only where it knocks the concrete out (`blastUnits`). */
const FAR_MEMBER_HP_FLOOR = 0.25
/**
 * What a wall resists a blast with, J/m² (joules per kg that knock a unit out, times its density and thickness), for which `BREACH_BLAST_REACH` holds:
 * the houses' 13 cm brick wall (200 J/kg, 1900 kg/m³). A stronger wall breaks over less, by the cube root (the scaled distance of a blast).
 */
const BLAST_REFERENCE_RESISTANCE = 200 * 1900 * 0.13
/** The edge of what a blast knocks out of a wall of units is ragged: its radius varies by this share around the hole and from unit to unit. */
const BLAST_EDGE_RAGGED = 0.3
/** Out to this many times the radius of the hole, the units are loosened: they take `BLAST_EDGE_WEAR` of what knocks them out, so the next blow finishes them. */
const BLAST_EDGE_LOOSE = 1.35
/**
 * Pressure-impulse curve at which an unreinforced infill panel (the masonry between two pillars and under the bond beam) fails as a whole:
 * `(P - PANEL_PRESSURE) * (I - PANEL_IMPULSE) >= PANEL_PI` with the reflected peak pressure P (Pa) and the reflected impulse I (Pa·s) the face takes at the middle
 * of the panel. Read from the iso-damage curves of brick walls (UFC 3-340-02, Glasstone and Dolan table 5.139: heavy damage from about 70 kPa when the
 * load lasts): 4.8 kg of TNT 4 m off brings the panel down, a grenade 2 m off or the same 4.8 kg 6 m off only cracks it.
 */
const PANEL_PRESSURE = 70_000
const PANEL_IMPULSE = 150
const PANEL_PI = 6e6
/** Where the panel is read, as shares of its span and height from its middle, and how many of them must pass `PANEL_PI` for the panel to fail. */
const PANEL_POINTS: readonly (readonly [number, number])[] = [[0, 0], [-0.3, 0], [0.3, 0], [0, -0.3], [0, 0.3]]
const PANEL_POINTS_LOADED = 4
/**
 * Shots on a reinforced member (a pillar, a beam) wear its section at the height they hit, band by band (`MEMBER_BAND` along its length). Each round takes out
 * the crater of its face (a cone `ROUND_CRATER_CALIBRES` deep and `MEMBER_CRATER_CALIBRES` calibres across, never wider than the round goes in), the tunnel of its
 * calibre as deep as it goes into concrete (its `penetration.concrete`, or its energy over the material's resistance; at most the depth of the member along the
 * shot) and, when it goes through, the scab of the far face: about 15 cm³ for a 7.62x51 into a pillar, 23 cm³ for one through the wall of a spun pole. Craters past
 * the cover add up in the block they land in until they dug across it and it breaks off and bares its bars (`PartRuntime.cellDug`), and the member is cut there
 * past `MEMBER_CUT_LOSS`.
 */
const MEMBER_BAND = 0.1
const MEMBER_CRATER_CALIBRES = 3.4
const MEMBER_CUT_LOSS = 0.9
/**
 * How far past the band a cut through a member went the concrete of its face breaks out with it (`breakRagged`), as a share of the section's depth: a section that fails
 * in shear and bending cracks on an incline of about 45° across it (the diagonal crack of the truss analogy, Mörsch; EN 1992-1-1 6.2.3 takes cot θ = 1 at most 2.5, and 1
 * is the steepest), so the crack runs a section's depth `h` along the member from one face to the other, and its two ends lie `h/2` either side of where it is cut. A block
 * of the face that far out breaks with it fewer the farther (the share falls straight to none at `h/2`): a 15 cm pillar breaks a hand's width either side, a 38 cm pole
 * a span. A fixed count of bands broke a pillar as far out as a pole.
 */
const CUT_CRACK_REACH = 0.5
/**
 * Depth of the crater a round breaks out of the face of concrete, in calibres: the cratering region of the penetration models is about two calibres deep, past it the
 * round only bores a tunnel of its own calibre (Forrestal, Altman, Cargile and Hanchak, "An empirical equation for penetration depth of ogive-nose projectiles into
 * concrete targets", Int. J. Impact Eng. 15(4), 1994; Li, Reid, Wen and Ahmad, "Local impact effects of hard missiles on concrete targets", Int. J. Impact Eng. 32,
 * 2005, §2). A round that goes through takes a scab of the same cone out of the far face (the scabbing of the modified NDRC, Kennedy 1976, cited from Li et al. 2005).
 * On a reinforced part (its cage holds the concrete between the bars) a round takes only that: a unit comes out when the craters of the rounds in it dug across it
 * (`PartRuntime.cellDug`): a 7.62 (1.5 cm) through the 5 cm wall of a spun pole breaks a block out at the second round in the same place, a 5.56 (1.1 cm) at the third,
 * the 15 cm block of a pillar after ten rifle rounds.
 */
const ROUND_CRATER_CALIBRES = 2
/**
 * Share of a unit of a reinforced member (a block of its concrete between the bars) the craters of the pieces of a case (a grenade, a pipe bomb) take before it breaks
 * off: the pieces of a blast come in a storm on one place, and a blast keeps the wear it had (a gun's round digs its own crater, `ROUND_CRATER_CALIBRES`).
 */
const MEMBER_UNIT_LOSS = 0.12
/**
 * How far into a part (metres, along the ray) the cells a ray enters are looked up (`insideChip`): the face it meets lies on the side of the cells there, so the
 * point on it falls in or out of a cell by the rounding of where the part stands (a pole at z = 5 m, not at the origin), and a round through a cut band missed its bars.
 */
const CHIP_PROBE_DEPTH = 1e-4
/** Share of a long joint's length blasts must have broken before it gives way: below it the wall stands on the rest of its bed. */
const JOINT_OPEN_SHARE = 0.6
const BLAST_EDGE_WEAR = 0.6
const RESIDUAL_CAPACITY = 0.15
/** Long wooden parts break where they are hit: band length along the part (m) and how much longer than wide a part must be. */
const SEVER_BAND = 0.1
/** Metres either side of a part's shape along a ray where its drawn surface may still lie (a coat drawn over the box, rounding). */
const SURFACE_SLACK = 0.01
/** Metres within which the drawn surface is the shape's own face. */
const SURFACE_SAME = 5e-4
const SEVER_ASPECT = 3
/** A round that goes through wood tears its exit out in splinters: its damage counts this many times over in the band it crosses. */
const SEVER_BALLISTIC = 2
/**
 * Width of the wood a round tears around its track, in hole diameters (the splintered exit): the share of a band's section one round takes is this width over the
 * width of the part it crosses, times the share of the depth it got through. A leg is mostly torn through by one round; a wide board only holed.
 */
const SEVER_TRACK = 4
/** Joules per piece a blow tears out of a material that tears (`MaterialHit.tearJoules` default): a round leaving wood tears 2 to 7 splinters. */
const TEAR_JOULES = 150
/** Thickest a strip of torn cloth is (m): the cloth itself, about 1.5 mm. */
const STRIP_THICKNESS = 0.0015
/** Unit-sized fragments of a whole wall: at most this many times `maxFragments`. A breach picks its units from a grid of up to `BREACH_GRID_CAP`. */
const UNIT_FRAGMENT_FACTOR = 4
/** How fast (m/s) the bricks of a wall that lost its support leave it: they come down where they stand, not thrown. */
const MASONRY_CRUMBLE_SPEED = 0.6
/** Share of the speed at the ground of a panel turning over about its foot that its crumbled units leave with, and the lowest masonry (m) that goes over. */
const MASONRY_TOPPLE = 0.4
const MASONRY_TOPPLE_MIN_HEIGHT = 0.5
/**
 * A fragment is born spinning by how fast its tip may move, not by a fixed rate (CLAUDE.md §12): `chipSpin` is the spin per axis (rad/s) of a chip up to
 * `SPIN_REACH` metres from its centre to its corners, so its tip moves at most `chipSpin · SPIN_REACH` per axis; a longer one keeps that tip speed and
 * spins slower in proportion. A chip that small draws exactly what it always drew (the factor is 1), from the same three draws of `rnd`.
 */
const SPIN_REACH = 0.1
const bornSpin = (size: readonly number[], chipSpin: number, rnd: () => number): Vec3 => {
  const reach = Math.hypot(size[0] ?? 0, size[1] ?? 0, size[2] ?? 0) / 2
  const scale = reach <= SPIN_REACH ? 1 : SPIN_REACH / reach
  return [(rnd() - 0.5) * chipSpin * scale, (rnd() - 0.5) * chipSpin * scale, (rnd() - 0.5) * chipSpin * scale]
}
/** The pieces a fallen roof of tiles breaks into: a roof of 70 m² comes down as handfuls of a few tiles, not as plates. */
const TILE_CLUMPS = 160
/** Thickness (m) of a clay or concrete roof tile. */
const TILE_THICKNESS = 0.018
/** The most units of masonry a failed panel leaves against a pillar (a course), over the ground beam and under the bond beam (a column of units). */
const PANEL_EDGE_PILLAR = 2
const PANEL_EDGE_BASE = 4
const PANEL_EDGE_BEAM = 3
/** Face area (m²) of plaster per flake it breaks into when the units under it are knocked out, and the most flakes one blow throws. */
const PLASTER_FLAKE_AREA = 0.25
const MAX_PLASTER_FLAKES = 24
/** Joules per kilogram of a masonry unit that knock it out of its wall, for a material with no value of its own (`hits.*.unitJoules`); there, a 4 kg brick: two 9 mm rounds, one rifle round. */
const CHIP_ENERGY = 200
/** Share of a hit's energy the units next to the one hit take, at the edge of the unit hit (falls to 0 at the hit's radius). */
const CHIP_SPLASH = 0.5
/** The least and the most share of a block's side a crack across it falls at (`shardsOfCell`). */
const SHARD_CUT: readonly [number, number] = [0.3, 0.7]
/** Metres of mortar between two laid units (a 10 mm bed and head joint): the grid of a wall of units is unit plus joint, the unit that comes out is the unit alone. */
const MORTAR_JOINT = 0.01
/** The least share of a cell a laid unit keeps once its joint is taken off (a cell smaller than a joint or two is all unit). */
const MIN_UNIT_SHARE = 0.8
/** How much more a unit knocked out goes along the blow than out from where it struck (`cellFragments`). */
const CHIP_DRIVE = 0.6
/** The same for a blast's wave (`awayFromCharge`): the units of a wall breached at its face fly out of the far side, within about 20° of straight across. */
const BLAST_DRIVE = 2.5
/** Share of a unit's face the craters of shots take before the rest of the unit comes out. */
const CRATER_SPENT = 0.6
/** Joints that hold trim by its back, all along it (`bondedPlate`): a tile in its adhesive or mortar, a board nailed or screwed to the wall. */
const BONDING_JOINTS: ReadonlySet<string> = new Set(['glue', 'mortar', 'nail', 'screw'])
/** A plate is at most this thick for its width: thicker, it is a block, and breaks as one. */
const PLATE_ASPECT = 0.25
/** Share of each side of a plate's face its carrier must cover for the plate to lie on it by its back (`backOn`). */
const PLATE_BACK_SHARE = 0.5
/** Share of its face a bonded plate keeps on its carrier before the rest of it comes off too, broken. */
const BONDED_REMNANT = 0.25
/** Crater widths from a free edge of a wall (its ends, its top) within which a shot tears the corner off out to the edge. */
const EDGE_REACH = 1.5
/** Metres a bar of an exposed cage bows out of the part's plane at full overload (stress 1.5 and up), per metre of bar. */
const BAR_BOW = 0.08
/** Energy ratio (kinetic over elastic at yield) under which a bar a blast pushes springs back straight (N. Jones, Structural Impact, 1989: rigid-plastic holds above ~3). */
const BAR_BOW_ENERGY_RATIO = 3
/** Metres of a bowed bar drawn straight: the bend shows as a chain of pieces this long. */
const BOW_STEP = 0.04
/** Radians a curled bar turns over one piece drawn straight (`mouthCurls`), at most: a tight curl is drawn in shorter pieces than `BOW_STEP` (drawing, not physics). */
const CURL_STEP = Math.PI / 16

/**
 * The free end of a bar a cut parted (`mouthCurls`), part frame: a point of the bar's line, the axis it runs along, the level (along it) where the concrete still grips it,
 * the way to the mouth (`sign`), the free length, the curvature the blast left on it (1/m) and the way it bent (unit, across the bar).
 */
interface MouthCurl {
  readonly line: Vec3
  readonly along: number
  readonly grip: number
  readonly sign: 1 | -1
  readonly length: number
  readonly kappa: number
  readonly bend: Vec3
}

/** Share of a blow's energy that goes into the speed of what it knocks out of a wall (`knockOutUnits`): the rest crushes, heats and rings the concrete. */
const KNOCK_SHARE = 0.02
/** Bond of a bar in concrete (fib Model Code 2010 6.1.1, table 6.1-1, unconfined, good bond): peak stress 2.0·√fck MPa, reached at a slip of 1 mm (m). */
const BOND_STRESS = 2.0
const BOND_SLIP = 0.001
/**
 * Fracture energy of concrete (fib Model Code 2010 5.1.5.2, eq. 5.1-9): G_F = 73·fcm^0.18 N/m, with the mean strength fcm = fck + 8 MPa (eq. 5.1-1). Two blocks a blow
 * knocks out next to each other on one bar part only where it drives them apart with more than G_F over the face they share (`grippedByBars`).
 */
const FRACTURE_ENERGY = 73
const FRACTURE_ENERGY_POWER = 0.18
const MEAN_STRENGTH_MARGIN = 8
/** How far (m) a block a bar grips (`PartRuntime.clinging`) is drawn in from its cell: off the faces of the blocks that stand and of the next lump (CLAUDE.md §13). */
const LUMP_INSET = 0.002
/** Metres of a joint one bullet shakes loose: a joint longer than this takes only its share of the wear. */
const BULLET_JOINT_SPAN = 0.3
/** Half the stretch of a long joint a blow breaks where it lands (m), beyond its contact: the bricks of one or two courses either side of the knock. */
const BLOW_JOINT_SPAN = 0.25
/** A wall laid in units with no cage (brick, block): the beds it is laid on and the bond beam on it are mortar along its whole length. */
const laidInUnits = (spec: PartSpec): boolean => !!spec.units && !spec.reinforcement
/** Metres a part has to go down for the ground loss to report it again (a `subside` event). */
const SUBSIDE_MIN = 0.001
/** A foundation part at least this many times taller than wide is a shaft (a bored pile, a stake) held along its length; a ground beam, a footing or a raft is not. */
const SHAFT_SLENDERNESS = 2
/** A part cracks again from settlement only when the distortion grows past this times what it already took. */
const DISTORTION_GROWTH = 1.2
/** Most cracks settlement opens in one part, and their length (m) at the cracking distortion, growing with the square root of it past that. */
const MAX_SETTLEMENT_CRACKS = 4
const SETTLEMENT_CRACK_LENGTH = 0.3
/** Metres between the starts of the cracks settlement opens in one wall. */
const SETTLEMENT_CRACK_SPACING = 0.4
/**
 * Metres of wall over which an angular distortion opens one crack: its width is the distortion times this (1/300 opens 1 mm, 1/30 a centimetre), kept
 * between a hairline and 2 cm.
 */
const SETTLEMENT_CRACK_OPENING = 0.3
const MIN_CRACK_WIDTH = 0.0005
const MAX_CRACK_WIDTH = 0.02
/** Metres from a settled pillar into the wall beside it where the crack it opens starts. */
const BESIDE_CRACK_OFFSET = 0.8
/** One unit of a wall whose spec draws none: a ceramic brick of 19 x 9 cm with its joint. */
const BRICK_STEP: readonly [number, number] = [0.2, 0.1]
/** Rings of parts that follow a settled bearer: what rests on it, and what hangs on that. */
const SETTLEMENT_FOLLOW_DEPTH = 2
/** Share of the stiffness of a concrete section left once it has cracked (the cracked inertia of a lightly reinforced beam, NBR 6118 17.3.2.1.1). */
const CRACKED_STIFFNESS = 0.4
/** Metres between a pillar's foot and the top of a ground beam for the two to be one casting (the pillar holds the beam). */
const PILLAR_SEAT = 0.05
/** Share of the concrete's characteristic tensile strength it takes in punching shear on the critical perimeter (no shear reinforcement). */
const PUNCHING_SHARE = 0.5
/** Angle from the horizontal of the sides of the masonry triangle that falls out under a relieving arch over an opening. */
const ARCH_ANGLE = Math.PI / 3

/** A cut only goes through a slice of the part, so a part longer than `CUT_SLICE` costs no more to cut than a 1 m piece of the same section. */
const CUT_SLICE = 1
/** Metres a cast member must reach into a wall's box to take the units out of it there, and in from its faces a point must be to be in it. */
const CAST_TOLERANCE = 1e-3
/** Metres around a cast member's box (past the wall's coat over it) a point on the wall's face still counts as on the member (the faces of the two coincide). */
const CAST_REACH = 2e-3
/** A box, or a slab cut to a convex outline (a prism), which bends, rests and spans as the plate of its bounding box. */
const isPlated = (shape: PartSpec['shape']): boolean => shape.kind === 'box' || shape.kind === 'prism'

const cutFactorOf = (shape: PartSpec['shape']): number => clamp(Math.max(...shapeDims(shape)) / CUT_SLICE, 1, 50)

/** A resumable explosion of the world (`beginExplosion`): its steps, the events it emitted, and its results once it ended (or what a step threw). */
interface ExplosionRT {
  readonly steps: Generator<'ray' | 'wave' | 'part', HitResult[]>
  readonly mine: DestructionEvent[]
  isStarted: boolean
  result: HitResult[] | undefined
  /** Set when a step threw: the explosion is over (`isDone`), `result()` throws it again. */
  failure: { readonly error: unknown } | undefined
}

/** A charge as it reaches a part it opens: where it went off (world), how far from the part, and how far its blast opens a wall of units (`breachReach`). */
interface BlastTear {
  readonly charge: Vec3
  readonly dist: number
  readonly breachReach: number
}

/** How a part that lies on another stands (`restingStance`): half its height and its level axes (in the object's frame) with their half-widths. */
interface RestingStance {
  readonly halfHeight: number
  readonly across: ReadonlyArray<{ readonly x: number; readonly z: number; readonly half: number }>
}

/** How an object leans: the cosine of its up axis to the world's, and the level direction (its own frame) its top leans toward. */
interface ObjectTilt {
  readonly upY: number
  readonly towardX: number
  readonly towardZ: number
}

interface PartRT {
  spec: PartSpec
  mat: MaterialDef
  st: PartState
  q: Quat
  /** Current object-local position (the spec's, unless moved by `setPartPose`). */
  pos: Vec3
  mass0: number
  fuel0: number
  /** Kilograms per second a bed of thin fuel burns through at (0 for other parts). */
  fineBurn: number
  /** Outer surface that burns as a solid (m^2): the whole surface, or the share a bed of thin fuel fills of it. */
  burnArea: number
  area: number
  thickness: number
  /** Slash damage multiplier: longest dimension / 1 m (1..50). */
  cutFactor: number
  dims: Vec3
  bound: number
  rt: PartRuntime
  /** Structural role other than `none`. */
  structural: boolean
  anchored: boolean
  cap: number
  /** Hosted by a part (`PartSpec.hostedIn`) and wholly inside its box: the host shelters it, so the blast, and what shakes joints loose, leave it be until a hole reaches it. */
  embedded?: boolean
  /**
   * Boxes (part-local) of the cast members the spec lays in this part's box (a pillar at the end of a wall, a lintel or bond beam in it): the concrete is cast
   * between the units, so no unit is laid there (`gridOf`), and a blow that lands there lands on the member (`locate`, the ray).
   */
  castIn?: { min: Vec3; max: Vec3; part: PartRT }[]
  /** Structural part that never had a support path (the spec itself leaves it floating): it is held by its joints like a non-structural part and does not collapse by itself. */
  orphan: boolean
  /** The part has layers, units, reinforcement or a breach: it goes through damage stages. */
  staged: boolean
  /** Axis the part is thinnest along (the wall's depth). */
  thin: number
  layers: LayerRT[]
  /** Bending geometry, for parts in the bending model (`structure.flexure`). */
  bend?: BendGeometry
  /** Span in metres between the supports it rests on now (0: it rests along its whole length, or on nothing). */
  span: number
  /** Supports the span was measured for (indices joined), to measure it again only when they change. */
  spanKey: string
  /** Moment at rest in N m of the section that bends under its weight. */
  restMoment: number
  /** Load in kg that bends it: its own mass and what rests on it away from its supports. */
  bendLoad: number
  /** Overloaded in bending without steel that holds: when it fails it snaps in two instead of crumbling. */
  snap: boolean
  /** A slab or roof the spec lays over supports a resting slab could not stand on (it holds by what the spec does not model): `standsOver` leaves it be. */
  heldAsDesigned?: boolean
  /** Moved by `setPartPose`: `pos` and `q` are no longer the spec's, so what was measured from the spec does not hold for it. */
  posed?: boolean
}

/** What `build` makes of a part's spec and material alone (`derivedOf`). */
interface PartDerived {
  readonly mat: MaterialDef
  readonly mass0: number
  readonly q: Quat
  readonly area: number
  readonly thickness: number
  readonly cutFactor: number
  readonly dims: Vec3
  readonly bound: number
  readonly cap: number
  readonly thin: number
  readonly bend?: BendGeometry
}

/** A cast member found in a wall's box (`markCastMembers`), by the member's part id: the box is part-local to the wall, and a function of the two specs only. */
interface CastEntry {
  readonly member: string
  readonly min: Vec3
  readonly max: Vec3
}

/** A crater in the unit `cell` of `p`, along its axis `a` (`b` is the other axis of the plane), from the hit at `at` (part-local). */
interface TornToEdgeOptions {
  readonly p: PartRT
  readonly cell: UnitCell
  readonly a: number
  readonly b: number
  readonly at: number
  readonly crater: [number, number]
  readonly reach: number
  /** The unit at this index of the part's grid was knocked out. */
  readonly gone: (index: number) => boolean
}

interface JointRT {
  spec: Required<JointSpec>
  st: JointState
  ia: number
  ib: number
  bears: boolean | 'a_on_b' | 'b_on_a'
  /** Object-local position. */
  pos: Vec3
  step: number
}

interface ObjRT {
  id: string
  spec: DestructibleSpec
  st: ObjectState
  parts: PartRT[]
  byId: Map<string, PartRT>
  idx: Map<string, number>
  joints: JointRT[]
  jointMap: Map<string, JointRT>
  byPart: Map<string, JointRT[]>
  /** Local bounding sphere. */
  bc: Vec3
  br: number
  active: boolean
  tmp: number[]
  hasStructure: boolean
  /** Set only while `build` solves the structure for the first time. */
  seeding?: boolean
  dirty: boolean
  maxStress: number
  collapsed: Set<string>
  /** Parts anchored by the spec that lost the ground under them (`groundLoss`). */
  unanchored: Set<string>
  /** Structural parts with no support path to an anchored part (they fall). */
  unsup: boolean[]
  anyAnchor: boolean
  /** Creation order of the object in this world: breaks ties between parts that go off at the same time. */
  order: number
  /** The last short ray that gathered the object from the ray grid (`objectsNear`): an object in several cells is asked once. */
  rayStamp: number
  /** The object's place in `objects`' order (`slots`), as the ray grid last read it: what it sorts what it gathered by. */
  raySlot: number
  /** The object moved since the ray grid last placed it (`markMoved`). */
  rayMoved: boolean
  /** The pose the host gave (`add`, `setTransform`); `st.position`/`st.rotation` are this with the soil's settlement and tilt on top. */
  base: { pos: Vec3; rot: Quat }
  /** The ground under the object (`DestructibleSpec.soil`), when it has foundations on it. */
  soil?: SoilRT
  /** The wind on the object (`DestructionOptions.wind`), when the world has wind and the object is a structure. */
  wind?: WindRT
  /** A piece `splitGroup` cut from another object (`RaycastOptions.skipLoose`). */
  loose: boolean
  /** Parts hosted by another part (`PartSpec.hostedIn`) that no hole of it has reached yet. */
  hosted?: PartRT[]
  /** Ids of parts that currently host at least one entry in `hosted`. */
  hostedHosts?: Set<string>
  /** The cast members of each wall (`markCastMembers`), by wall id: what the halves of a split read instead of looking again (theirs are among these). */
  cast: Map<string, readonly CastEntry[]>
  /** The spec before a member of it was parted at a cut (`partAtCut`): what `reset` builds again. */
  origin?: DestructibleSpec
  /** The part of `origin` each part a cut parted off came from, by the new part's id (`partAtCut`). */
  cutFrom?: Map<string, string>
}

interface WindRT {
  /** The wind of the world with this object's `DestructibleSpec.wind` over it, as of the last analysis. */
  cfg: ResolvedWind
  gust: Gust
  /** What the gust was made for (speed, terrain), to make it again when the wind changes. */
  gustKey: string
  analysis: WindAnalysis | null
  /** Parts of the object that went into the analysis, by input index. */
  parts: number[]
  sys: SwaySystem | null
  /** Mass ratio of the damper and its modal weight in the system (0 without one). */
  mu: number
  dyn: SwayState & { peak: number }
  /** Tension capacity of each wall and column, by part index. */
  tension: Map<number, number>
  /** Time and values of the last `sway` event. */
  emitted: { t: number; peak: number; status: WindState['status'] }
}

interface SoilRT {
  profile: SoilProfile
  s: number
  a: number
  b: number
  /** Out-of-plumb of the building, as slopes along x and z. */
  imp: [number, number]
  /** Pivot of the tilt: the centre of stiffness at the level of the base, object-local. */
  pivot: Vec3
  /** The structure changed since the soil was last solved. */
  dirty: boolean
  /** Permanent settlement of the soil under each spring (by `SoilSpring` key) from yielding. */
  sets: Map<string, number>
  /** Time and values of the last `settle` event. */
  emitted: { t: number; s: number; tilt: number; status: SoilState['status'] }
}

/** A part that bears on the ground: anchored, or resting on a terrain part over `ground`; `embed` is how deep under the surface it bears. */
interface Bearer {
  p: PartRT
  i: number
  embed: number
  ground: JointRT[]
  /** A vertical shaft (a bored pile, a stake): a foundation part at least `SHAFT_SLENDERNESS` times taller than wide. The soil round its length holds it, not the soil under its tip: `length` is what of it is in the ground, `head` how deep its top is under the surface (0 when it stands out of it). */
  shaft?: { length: number; head: number }
}

/** What a ground loss left under a bearer: by slice along its long axis, whether it is void and how far it sank (m). */
interface Footprint {
  long: number
  step: number
  slices: Array<{ void: boolean; drop: number; cut: number }>
  /** The void part of the footprint as a box in the part's long and across axes, metres from its corner (null without a void). */
  voidBox: { long: [number, number]; across: [number, number] } | null
  /** Share of the footprint with no ground under it. */
  share: number
  /** Mean settlement, metres. */
  drop: number
  /** World point over the deepest cut. */
  deepest: Vec3
}

interface Carry {
  parts: Map<string, { st: PartState; rt: PartRuntime }>
  joints: Map<string, { st: JointState; step: number }>
  collapsed?: string[]
  unanchored?: string[]
  soil?: SoilState
  soilSets?: Record<string, number>
  wind?: [number, number, number, number, number]
  loose?: boolean
  /** The cast members of the object split (`ObjRT.cast`): each half has a subset of its parts, so its walls hold a subset of these. */
  cast?: ReadonlyMap<string, readonly CastEntry[]>
}


interface Loc {
  p: PartRT
  point: Vec3
  normal: Vec3
  dir: Vec3
  pathLen: number
}

interface ImplRT {
  impl: DestructibleImpl
  position: Vec3
  rotation: Quat
  /** Part pose overrides set by `setPartPose` (object-local). */
  poses: Map<string, { pos: Vec3; q: Quat }>
  /** Bumped by every `setPartPose`, so the bounds cached for the body (`implBoundsOf`) know a part moved. */
  posesVersion: number
}

interface Blast {
  point: Vec3
  energy: number
  radius: number
  /** Kilograms of fuel the part burst with (the gas of a cylinder): its fireball is the heat of the blast. */
  fuel?: number
  lethalRadius?: number
  source?: string
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
/** Millimetres of this material a round goes through: the entry of `Hit.penetration` for its `penetrationClass` (else its id) times the material's `penetrationScale`; undefined when the round has none. */
const penetrationOf = (mat: MaterialDef, table: Readonly<Record<string, number>> | undefined): number | undefined => {
  if (!table) return undefined
  const v = table[mat.penetrationClass ?? mat.id] ?? table[mat.id]
  return v === undefined ? undefined : v * (mat.penetrationScale ?? 1)
}
/** Share of its capacity a structural part still has: a bare rebar cage keeps the reinforcement's residual, a breached part loses what left it. */
/** Metres from a buried part of the foundation (a footing, a ground beam) within which a blast still reaches it: a charge laid against it. */
const BURIED_BLAST_REACH = 0.5
/** Share of its hit points a part that gave at its cut keeps: it stands, as damaged as the shots left it. */
const GIVE_AT_CUT_HP = 0.5
/** Where the line through `o` along the unit `d` comes nearest the segment `a`-`b`: the point on the segment and the distance (null for a bar of no length). */
const lineToSegment = (o: Vec3, d: Vec3, a: Vec3, b: Vec3): { point: Vec3; distance: number } | null => {
  const ab = vec.sub(b, a)
  const ao = vec.sub(a, o)
  const abab = vec.dot(ab, ab)
  const abd = vec.dot(ab, d)
  const denom = abab - abd * abd
  if (abab < 1e-12) return null
  // a line along the bar meets it end on: the nearest of its ends
  if (denom < 1e-12) {
    const end = vec.dot(ao, d) <= vec.dot(vec.sub(b, o), d) ? a : b
    return { point: end, distance: vec.distance(end, vec.madd(o, d, vec.dot(vec.sub(end, o), d))) }
  }
  const s = clamp((abd * vec.dot(ao, d) - vec.dot(ao, ab)) / denom, 0, 1)
  const point = vec.madd(a, ab, s)
  const t = vec.dot(vec.sub(point, o), d)
  return { point, distance: vec.distance(point, vec.madd(o, d, t)) }
}

/**
 * The wall of a part cast as a tube round its axis (`RingSection`: a spun concrete pole, reinforced and cast in blocks), remembered by the spec; undefined for a solid part
 * and for any other hollow cylinder (a tank, a pipe: a shell, as before).
 */
const ringsBySpec = new WeakMap<PartSpec, RingSection | null>()
const ringOf = (p: PartRT): RingSection | undefined => {
  let ring = ringsBySpec.get(p.spec)
  if (ring === undefined) ringsBySpec.set(p.spec, (ring = (p.spec.reinforcement && p.spec.units ? ringSectionOf(p.spec.shape, p.spec.thickness) : undefined) ?? null))
  return ring ?? undefined
}

/** A piece a cut parted off a member (`partAtCut`), by its spec: the member's dims, and where the middle of the piece is along it (metres from the member's middle). */
const cutPieces = new WeakMap<PartSpec, { readonly whole: Vec3; readonly offset: number }>()
/** The dims a part is classed by (`isMember`, its cage): a piece cut off a member is of the member, however short it is. */
const memberDims = (p: PartRT): Vec3 => cutPieces.get(p.spec)?.whole ?? p.dims
/** The axis a part runs along: its longest, or the member's a piece of it was cut from. */
const alongOf = (p: PartRT): number => {
  const dims = memberDims(p)
  return dims.indexOf(Math.max(...dims))
}
/** The bars of a part's cage (`rebarBars`): a piece cut off a member has the member's, each the stretch of it inside the piece, so the bars run on across the cut. */
const barsOf = (p: PartRT, spacing: number): Bar[] => {
  const piece = cutPieces.get(p.spec)
  if (!piece) return rebarBars(p.dims, p.thin, spacing, p.spec.structure?.role, ringOf(p))
  const along = alongOf(p)
  const half = p.dims[along] / 2
  const inPiece = (x: Vec3): Vec3 => {
    const out: Vec3 = [x[0], x[1], x[2]]
    out[along] = Math.min(half, Math.max(-half, x[along] - piece.offset))
    return out
  }
  return rebarBars(piece.whole, p.thin, spacing, p.spec.structure?.role, ringOf(p)).map(([a, b]): Bar => [inPiece(a), inPiece(b)])
}

/** Distance of a point (part frame) from the axis of a tube (its y). */
const offAxis = (lp: Vec3): number => Math.hypot(lp[0], lp[2])

/**
 * Share of the bars of a reinforced part that still carry: not cut through (`PartRuntime.severedBars`), and in a member that stands (its axis up: its cage carries the load
 * down pressed) not kinked either (`PartRuntime.bentBars`: a buckled bar takes no compression). A lying member's kinked bars still hold in tension what hangs on them.
 */
const cageLeft = (p: PartRT): number => {
  const r = p.spec.reinforcement
  if (!r) return 1
  const total = barsOf(p, r.spacing).length
  const cut = p.rt.severedBars ?? []
  const bent = standsUp(p) ? (p.rt.bentBars ?? []).filter((i) => !cut.includes(i)).length : 0
  return total > 0 ? Math.max(0, total - cut.length - bent) / total : 1
}
/** A member whose axis runs up (a pillar, a pole standing): what it carries presses along it. */
const standsUp = (p: PartRT): boolean => {
  const axis: Vec3 = [0, 0, 0]
  axis[alongOf(p)] = 1
  return Math.abs(rotateVec(p.q, axis)[1]) >= Math.SQRT1_2
}
/**
 * Share of its capacity a structural part still has. `bareHolds` is the share the bars of its cage hold standing bare where its concrete is gone (`cageHolds` in the world:
 * by their slenderness over the length they stand bare), asked only where the concrete left carries less than the reinforcement's residual share.
 */
const capacityScaleWith = (p: PartRT, bareHolds: () => number, borne?: BorneAt, through?: ThroughAt): number => {
  let residual = p.spec.reinforcement?.residualCapacity ?? RESIDUAL_CAPACITY
  // a bare cage holds by the bars it has left: each one a round or a case piece cut through takes its share (`cutCageBars`), and no more than they hold bare
  if (p.st.stripped) return Math.min(residual * cageLeft(p), bareHolds())
  let asked = false
  const floor = (): number => {
    if (!asked && p.spec.reinforcement) residual = Math.min(residual, bareHolds())
    asked = true
    return residual
  }
  const kept = Math.min(p.rt.removed ? 1 - p.rt.removed / p.mass0 : 1, sectionKept(p, floor, borne, through))
  // the cage keeps its share where the concrete is gone, as far as its bars hold bare there
  return Math.max(p.spec.reinforcement ? (kept < residual ? floor() : residual) : 0.05, kept)
}
/**
 * Largest share of the cross-section the units knocked out of a part took at one place along its length (`PartState.chipped`): a column with half its
 * width shot away at one height carries half. A wall, a partition or a column carries its load down, so its section is across at one height (a wall
 * with a slot shot along its base stands on what is left of it); any other part's length runs along the longer of the two axes of its face. Where `borne`
 * says a lying part rests on what is under it (a bond beam on its wall), its load goes straight down there and a section shot away at that place takes
 * nothing from what it carries.
 */
type BorneAt = (local: Vec3, along: number) => boolean
/** Share of a standing part's load that goes through the place `local` along `along` (part space): what rests on it, and its own weight above that place. */
type ThroughAt = (local: Vec3, along: number) => number
/**
 * The section a part still has for what it carries: at each place a shot took units out, what is left of the section over the share of the load that
 * goes through there (`through`; a column cut just under its top carries the little that is above the cut), the cage's `residual` at least where the
 * concrete is gone. The smallest of them; 1 when nothing was taken out.
 */
const sectionKept = (p: PartRT, residual: () => number, borne?: BorneAt, through?: ThroughAt): number => {
  let kept = 1
  forEachSection(p, borne, (c, along, gone) => {
    const share = through?.(c.center, along) ?? 1
    if (share <= 0) return
    kept = Math.min(kept, sectionCarries(p, gone, share, residual))
  })
  return kept
}
/**
 * What one section of a part carries for the load through it: the concrete left there, or the cage's `residual` where that is less (asked only then),
 * over the `share` of the load that goes through it. The one ratio both the capacity (`sectionKept`) and the place an overloaded member gives way
 * (`weakestCut`) read, so the section that fails is the one that governs.
 */
const sectionCarries = (p: PartRT, gone: number, share: number, residual: () => number): number => {
  const left = 1 - gone
  const r = p.spec.reinforcement
  return Math.max(r && left < (r.residualCapacity ?? RESIDUAL_CAPACITY) ? residual() : 0, left) / share
}
const sectionLoss = (p: PartRT, borne?: BorneAt): number => {
  let worst = 0
  forEachSection(p, borne, (_c, _along, gone) => {
    worst = Math.max(worst, gone)
  })
  return Math.min(1, worst)
}
/** The places `forEachSection` visits for a list of knocked-out units at the spec's pose: the units only grow (`push`), so their count and last cell say the list is the same. */
interface SectionsOf {
  readonly spec: PartSpec
  readonly count: number
  readonly last: object
  readonly along: number
  readonly lying: boolean
  readonly places: ReadonlyArray<{ readonly c: { readonly center: Vec3 }; readonly gone: number }>
}
const sectionsByCells = new WeakMap<object, SectionsOf>()

/** Calls `visit` with each place along a part's length where units were taken out, the axis of its length and the share of the section gone there. */
const forEachSection = (p: PartRT, borne: BorneAt | undefined, visit: (c: { readonly center: Vec3 }, along: number, gone: number) => void): void => {
  const cells = p.st.chipped
  if (!cells?.length) return
  if (p.posed) {
    measureSections(p, cells, borne, visit)
    return
  }
  let known = sectionsByCells.get(cells)
  const last = cells[cells.length - 1]!
  if (!known || known.spec !== p.spec || known.count !== cells.length || known.last !== last) {
    const places: Array<{ c: { readonly center: Vec3 }; gone: number }> = []
    let along = 0
    measureSections(p, cells, undefined, (c, a, gone) => {
      along = a
      places.push({ c, gone })
    })
    known = { spec: p.spec, count: cells.length, last, along, lying: sectionLying(p, along), places }
    sectionsByCells.set(cells, known)
  }
  for (const { c, gone } of known.places) {
    if (known.lying && borne?.(c.center, known.along)) continue
    visit(c, known.along, gone)
  }
}

/** Is the length of the part (`along`) not the upright one, so where it is borne a section shot away takes nothing from what it carries (`forEachSection`)? */
const sectionLying = (p: PartRT, along: number): boolean => {
  const [u, v] = planeAxes(p.thin)
  const up = rotateVec(p.q, [0, 0, 0].map((_, k) => (k === v ? 1 : 0)) as Vec3)
  const upright = Math.abs(up[1]) > 0.7 ? v : Math.abs(rotateVec(p.q, [0, 0, 0].map((_, k) => (k === u ? 1 : 0)) as Vec3)[1]) > 0.7 ? u : -1
  return along !== upright || upright < 0
}

const measureSections = (p: PartRT, cells: ReadonlyArray<{ readonly center: Vec3; readonly size: Vec3 }>, borne: BorneAt | undefined, visit: (c: { readonly center: Vec3 }, along: number, gone: number) => void): void => {
  const [u, v] = planeAxes(p.thin)
  const role = p.spec.structure?.role
  const up = rotateVec(p.q, [0, 0, 0].map((_, k) => (k === v ? 1 : 0)) as Vec3)
  const upright = Math.abs(up[1]) > 0.7 ? v : Math.abs(rotateVec(p.q, [0, 0, 0].map((_, k) => (k === u ? 1 : 0)) as Vec3)[1]) > 0.7 ? u : -1
  const along = (role === 'wall' || role === 'partition' || role === 'column') && upright >= 0 ? upright : p.dims[u] >= p.dims[v] ? u : v
  const across = along === u ? v : u
  const depth = 3 - along - across
  const lying = along !== upright || upright < 0
  const ring = ringOf(p)
  for (const c of cells) {
    if (lying && borne?.(c.center, along)) continue
    // the pieces whose span along the length overlaps this one's centre: what is gone across the section there (overlapping pieces count once)
    const level = cells.filter((d) => Math.abs(d.center[along] - c.center[along]) < d.size[along] / 2 + 1e-6)
    // a member cast in layers of blocks (a pillar, a pole: `unitDepth`) lost the area of its section the blocks out took, not the whole depth behind each: a block
    // of the cover off the face of a 20 cm pillar takes a quarter of its section, not the half the width of it would say (the core behind it still carries)
    if (ring || level.some((d) => d.size[depth] < p.dims[depth] - 1e-6)) {
      visit(c, along, Math.min(1, unionArea(level, across, depth) / (ring ? ringArea(ring) : p.dims[across] * p.dims[depth])))
      continue
    }
    const spans: Array<[number, number]> = []
    for (const d of level) spans.push([d.center[across] - d.size[across] / 2, d.center[across] + d.size[across] / 2])
    spans.sort((a, b) => a[0] - b[0])
    let gone = 0, end = -Infinity
    for (const [a, b] of spans) {
      if (b <= end) continue
      gone += b - Math.max(a, end)
      end = b
    }
    visit(c, along, Math.min(1, gone / Math.max(p.dims[across], 1e-6)))
  }
}
/** The area the boxes cover on the plane of the axes `a` and `b` (overlapping boxes count once). */
const unionArea = (boxes: ReadonlyArray<{ readonly center: Vec3; readonly size: Vec3 }>, a: number, b: number): number => {
  const edges = [...new Set(boxes.flatMap((x) => [x.center[a] - x.size[a] / 2, x.center[a] + x.size[a] / 2]))].sort((m, n) => m - n)
  let area = 0
  for (let k = 0; k + 1 < edges.length; k++) {
    const mid = (edges[k]! + edges[k + 1]!) / 2
    const spans = boxes.filter((x) => Math.abs(mid - x.center[a]) < x.size[a] / 2).map((x): [number, number] => [x.center[b] - x.size[b] / 2, x.center[b] + x.size[b] / 2]).sort((m, n) => m[0] - n[0])
    let covered = 0, end = -Infinity
    for (const [lo, hi] of spans) {
      if (hi <= end) continue
      covered += hi - Math.max(lo, end)
      end = hi
    }
    area += covered * (edges[k + 1]! - edges[k]!)
  }
  return area
}
/** How far (m) a hosted part's box may stand out of its host's and still be inside it: the cap of a slanted pipe cut at a face. */
const HOSTED_TOLERANCE = 0.02
/** How far (m) past the edge of a hole a hosted part still counts as in it: a pipe clamped a few centimetres off the wall is reached by the hole in the wall behind it. */
const HOLE_SLACK = 0.05

const GRAIN_AXIS = { x: 0, y: 1, z: 2 } as const
const isLost = (p: PartRT) => p.st.status === 'broken' || p.st.status === 'melted' || p.st.status === 'ashes'
const clone = <T>(v: T): T => structuredClone(v)
/**
 * Fraction of a structural part's hit points lost per second while its stress is above 1. A floor of 0.12 makes even a barely overloaded part
 * give way in about 8 s (a rate proportional to the excess alone never finishes: stress 1.02 would take two minutes), then it grows with the
 * excess and tops out at 0.6: stress 1.1 fails in ~4.5 s, 1.5 in ~1.9 s and anything above 1.7 in ~1.7 s. Deterministic: depends only on stress.
 */
const overloadRate = (stress: number) => Math.min(0.6, 0.12 + 0.8 * (stress - 1))
const updateBound = (o: ObjRT) => {
  if (!o.parts.length) return
  const c: Vec3 = [0, 0, 0]
  for (const p of o.parts) for (let k = 0; k < 3; k++) c[k] += p.pos[k] / o.parts.length
  let r = 0
  for (const p of o.parts) r = Math.max(r, vec.distance(c, p.pos) + p.bound)
  o.bc = c
  o.br = r
}
const AXIS = { x: 0, y: 1, z: 2 } as const

export const createDestruction = (options: DestructionOptions = {}): DestructionWorld => {
  const fragmentMaxWeight = options.fragmentMaxWeight ?? FRAGMENT_MAX_WEIGHT
  // NaN would make every weight past the cap NaN, Infinity would lift the bound: the option is checked once, here
  if (!(Number.isFinite(fragmentMaxWeight) && fragmentMaxWeight >= 1)) throw new RangeError(`fragmentMaxWeight must be a finite number of at least 1, got ${fragmentMaxWeight}`)
  const materials = new Map<MaterialId, MaterialDef>()
  for (const m of MATERIALS) materials.set(m.id, m)
  for (const m of options.materials ?? []) materials.set(m.id, m)
  const ambient = options.ambientC ?? 20
  const maxFragments = options.maxFragments ?? 24
  /** Pieces the units a blow knocks out of a wall make: a bay of bricks comes out as bricks and clumps of a few, not as a handful of slabs. */
  const unitClumps = maxFragments * UNIT_FRAGMENT_FACTOR
  const fallenClumps = Math.max(2, Math.round(unitClumps / 4))
  const maxDents = options.maxDents ?? 24
  const maxHoles = options.maxHoles ?? 32
  const fireSpread = options.fireSpread ?? 0.6
  const breachRadius = options.breach?.radius ?? BREACH_RADIUS
  const structureSafety = options.structure?.safetyFactor ?? 1
  const flexure = resolveFlexure(options.structure?.flexure)
  const masonry = resolveMasonry(options.structure?.masonry)
  /**
   * Pascals the bars of a reinforcement yield at: their grade's (`MaterialDef.rebar`, CA-50 for the steel of the cast members, NBR 7480), the tension steel's of the
   * bending model (`flexure.rebarYieldMPa`) when their material names none. One yield for every bar of a cage, whether it hinges, kinks or bows.
   */
  const rebarYield = (r: NonNullable<PartSpec['reinforcement']>): number => (materials.get(r.material)?.rebar?.yieldMPa ?? flexure.rebarYieldMPa) * 1e6
  /** The grade of the bars of a reinforcement (`MaterialDef.rebar`), when their material names one. */
  const steelGrade = (r: NonNullable<PartSpec['reinforcement']>): NonNullable<MaterialDef['rebar']> | undefined => materials.get(r.material)?.rebar
  const soilCfg = resolveSoil(options.soil)
  let windOpts: WindOptions | undefined = options.wind
  let windCfg: ResolvedWind | null = windOpts ? resolveWind(windOpts) : null
  const ignitionRules = resolveIgnitionRules(options.ignition)
  const breachBlastFactor = options.breach?.blastFactor ?? BREACH_BLAST_FACTOR
  const chipEnergy = options.breach?.chipEnergy ?? CHIP_ENERGY
  const broadPhase = options.broadPhase ?? true
  const chainLinkCap = options.chainLinksPerUpdate !== undefined && options.chainLinksPerUpdate >= 1 ? Math.floor(options.chainLinksPerUpdate) : Infinity
  const rng = createRng(options.seed ?? 1)
  const rnd = () => rng.next()

  let time = 0
  let counter = 0
  // running number of the torn pieces (their ids): the world's own, so two worlds with one seed tear the same pieces
  let tears = 0
  const objects = new Map<string, ObjRT>()
  // the place each object holds in `objects`' iteration order (a key set again keeps its place), for a ray that visits only some of them in that same order
  const slots = new Map<string, number>()
  let slotCounter = 0
  let objectsRevision = 0
  const putObject = (id: string, object: ObjRT): void => {
    if (!objects.has(id)) slots.set(id, ++slotCounter)
    // every swap of an `ObjRT` counts: `uncovered` holds the objects themselves, so a rebuilt object under an old id would leave the old one in it
    objectsRevision++
    objects.set(id, object)
  }
  const dropObject = (id: string): void => {
    if (objects.delete(id)) {
      slots.delete(id)
      objectsRevision++
    }
  }
  // the objects that moved (their pose, a part's pose) since the ray grid last placed them (`objectsNear`): a list and a flag, not a set, walked by index
  const movedObjects: ObjRT[] = []
  const markMoved = (o: ObjRT): void => {
    if (o.rayMoved) return
    o.rayMoved = true
    movedObjects.push(o)
  }
  // copy-on-write: `on`/`off` swap the array, so an `emit` walks the list it found even if a listener subscribes or leaves meanwhile
  const listeners = new Map<string, readonly ((e: DestructionEvent) => void)[]>()
  let cur: DestructionEvent[] = []
  const blasts: Blast[] = []
  /** Glass the blast front has not reached yet: the damage lands when it does (`blastFrontSpeed`). */
  const frontQueue: Array<{ o: ObjRT; p: PartRT; due: number; amount: number; fragEnergy: number; point: Vec3; src?: string }> = []
  const blastFrontSpeed = options.blastFrontSpeed ?? 0
  /** Explosive parts that were primed and wait for their delay. */
  const primed = new Map<PartRT, ObjRT>()
  let orderCounter = 0
  const impls = new Map<string, ImplRT>()
  let implsRevision = 0
  const taken = (id: string) => objects.has(id) || impls.has(id)

  // -------------------------------------------------------------------------------------------------------------------------------------------
  // Events
  // -------------------------------------------------------------------------------------------------------------------------------------------

  const emit = (e: DestructionEvent) => {
    cur.push(e)
    options.onEvent?.(e)
    const all = listeners.get('*')
    if (all) for (const fn of all) fn(e)
    const typed = listeners.get(e.type)
    if (typed) for (const fn of typed) fn(e)
  }
  // the kind of the hit being resolved now (`doHit`): every event it emits carries it as `blow`
  let blow: DamageType | undefined
  const base = (o: ObjRT, source?: string): { object: string; time: number; source?: string; blow?: DamageType } => ({
    object: o.id,
    time,
    ...(source === undefined ? {} : { source }),
    ...(blow === undefined ? {} : { blow }),
  })

  const pendingCollapse = new Map<ObjRT, string | undefined>()
  let runDepth = 0
  /** Changes to the structure of an object inside the operation being run (`loosened`) whose solution waits for `settleStructure`, in the order they happened. */
  const pendingStructure = new Map<ObjRT, Array<{ opened: JointRT[]; by: 'break' | 'tool' | 'part_lost'; src?: string; blow?: DamageType }>>()
  const dirtyHosted = new Set<ObjRT>()
  const markHostedDirty = (o: ObjRT, partId?: string) => {
    if (!o.hosted) return
    if (partId === undefined || o.hostedHosts?.has(partId)) dirtyHosted.add(o)
  }
  /** The detach events of the operation being run, in the order the joints opened: they come out at its end, with the groups it left (`emitDetaches`). */
  const pendingDetaches: Array<{ o: ObjRT; opened: JointRT[]; by: 'break' | 'tool' | 'part_lost'; src?: string; blow?: DamageType }> = []
  let structureSolves = 0
  let hostedRuns = 0
  let hostedObjects = 0

  // Scratch for `recomputeGroups` and `solveStructure`: sized by part count, grown when needed, rewritten on each call (neither runs inside the other)
  let ufParent = new Int32Array(0)
  let supportedRoot = new Uint8Array(0)
  let bendingScratch = new Float64Array(0)
  const edgeLists: Array<Array<{ on: number; directed: boolean; required: string | undefined }>> = []
  const edgePool: Array<{ on: number; directed: boolean; required: string | undefined }> = []
  const throughLists: Array<Array<{ at: Vec3; mass: number; over: number }>> = []
  const throughPool: Array<{ at: Vec3; mass: number; over: number }> = []
  const ufFind = (i: number): number => {
    while (ufParent[i] !== i) {
      ufParent[i] = ufParent[ufParent[i]]
      i = ufParent[i]
    }
    return i
  }
  const ufUnion = (a: number, b: number) => {
    ufParent[ufFind(a)] = ufFind(b)
  }

  /** Blasts queued by parts that exploded; each can prime or set off more parts. It ends: a part goes off once and is primed once, so the queue only grows by parts not yet lost. */
  const drainBlasts = () => {
    for (let blast = blasts.shift(); blast; blast = blasts.shift()) blastWorld(blast.point, blast.energy, blast.radius, blast.source, blast.fuel ? { charge: { fuel: blast.fuel } } : undefined, undefined, blast.lethalRadius)
  }

  const run = <T>(fn: () => T): { value: T; events: DestructionEvent[] } => {
    if (runDepth === 0) finishExplosions()
    const prev = cur
    const mine: DestructionEvent[] = []
    cur = mine
    runDepth++
    try {
      const value = fn()
      drainBlasts()
      if (runDepth === 1) {
        settleAllStructure()
        flushCollapse()
        settleAllStructure()
        if (revealHostedIn()) {
          settleAllStructure()
          flushCollapse()
          settleAllStructure()
        }
        emitDetaches()
      }
      return { value, events: mine }
    } finally {
      runDepth--
      cur = prev
      // an operation that threw must not hand its half-done structure and detaches to the next one
      if (runDepth === 0) {
        pendingStructure.clear()
        pendingDetaches.length = 0
      }
    }
  }

  // -------------------------------------------------------------------------------------------------------------------------------------------
  // Building objects
  // -------------------------------------------------------------------------------------------------------------------------------------------

  const nextId = () => {
    let id: string
    do id = `obj_${++counter}`
    while (taken(id))
    return id
  }

  const freshRuntime = (): PartRuntime => ({ meltEmitted: 0, dripT: 0, prevTemp: ambient, shockT: 0, jet: false })

  const resolveSpec = (spec: DestructibleSpec): DestructibleSpec => {
    const out = clone(spec)
    const joints = out.joints ?? inferJoints(out.parts, 0.01, materials)
    const structural = (id: string) => {
      const role = out.parts.find((p) => p.id === id)?.structure?.role
      return role !== undefined && role !== 'none'
    }
    out.joints = joints.map((j) => {
      const def = JOINT_DEFAULTS[j.kind]
      return {
        id: j.id ?? `${j.a}~${j.b}`, a: j.a, b: j.b, kind: j.kind, strength: j.strength ?? def.strength, tools: j.tools ?? [...def.tools], seconds: j.seconds ?? def.seconds,
        bears: j.bears ?? (structural(j.a) && structural(j.b)),
        tears: j.tears ?? false,
        ...(j.required !== undefined ? { required: j.required } : {}),
      }
    })
    return out
  }

  /** What a part's spec and its material alone give (`build`), remembered by the spec: the halves of a split, and an object built again, read it (a material is never written once the world has it). */
  const partDerived = new WeakMap<PartSpec, PartDerived>()
  const derivedOf = (ps: PartSpec, mat: MaterialDef): PartDerived => {
    const known = partDerived.get(ps)
    if (known && known.mat === mat) return known
    const dims = shapeDims(ps.shape)
    const d: PartDerived = {
      mat, mass0: partMass(ps, mat), q: quatFromEuler(...(ps.rotation ?? [0, 0, 0])), area: shapeArea(ps.shape), thickness: partThickness(ps), cutFactor: cutFactorOf(ps.shape),
      dims, bound: shapeBound(ps.shape), cap: ps.structure ? partCapacity(ps, mat, { masonry, flexure }) : 0, thin: thinAxisOf(dims),
      ...(isPlated(ps.shape) && isFlexural(ps, mat, flexure) ? { bend: bendGeometry(ps) } : {}),
    }
    partDerived.set(ps, d)
    return d
  }

  /** The centre of a joint's two parts' overlap at the spec's pose (`build`: the parts are new, posed as their specs), remembered by the joint's spec. */
  const jointCentres = new WeakMap<JointSpec, Vec3>()
  const jointCentre = (js: JointSpec, pa: PartRT, pb: PartRT): Vec3 => {
    const known = jointCentres.get(js)
    if (known) return [known[0], known[1], known[2]]
    const A = aabbOf(pa.spec.shape, pa.spec.position, pa.q)
    const B = aabbOf(pb.spec.shape, pb.spec.position, pb.q)
    const pos: Vec3 = [0, 0, 0]
    for (let k = 0; k < 3; k++) pos[k] = (Math.max(A.min[k], B.min[k]) + Math.min(A.max[k], B.max[k])) / 2
    jointCentres.set(js, [pos[0], pos[1], pos[2]])
    return pos
  }

  /** A part's runtime from its spec (`build`), with the state and runtime `c` carried over from the part it was (a split, a member parted at a cut). */
  const partOf = (ps: PartSpec, c?: { st: PartState; rt: PartRuntime }): PartRT => {
    const mat = materials.get(ps.material)
    if (!mat) throw new Error(`unknown material "${ps.material}" on part "${ps.id}"`)
    const d = derivedOf(ps, mat)
    const mass0 = d.mass0
    const maxHp = Math.max(1, ps.hp ?? mass0 * mat.hpPerKg)
    const fuel0 = mat.thermal.ignitionC !== undefined ? mass0 * (mat.thermal.fuelFraction ?? 0) : 0
    const staged = !!(ps.layers?.length || ps.reinforcement || ps.units || ps.breach)
    const layers = (ps.layers ?? []).map((l, i) => {
      const lm = materials.get(l.material)
      if (!lm) throw new Error(`unknown material "${l.material}" on layer ${i} of part "${ps.id}"`)
      return resolveLayer(l, i, lm)
    })
    if (ps.reinforcement && !materials.has(ps.reinforcement.material)) throw new Error(`unknown material "${ps.reinforcement.material}" on the reinforcement of part "${ps.id}"`)
    const pst: PartState = c?.st ?? {
      id: ps.id, material: ps.material, status: 'intact', hp: maxHp, maxHp, mass: mass0, temperature: ambient, burning: false, fuel: fuel0, char: 0, melt: 0,
      dents: [], holes: [], cracks: [], group: 0, ...(staged ? { stage: 0 as DamageStage } : {}),
    }
    if (!c && ps.contains) pst.liters = ps.contains.liters
    const p: PartRT = {
      spec: ps, mat, st: pst, q: [d.q[0], d.q[1], d.q[2], d.q[3]], pos: [ps.position[0], ps.position[1], ps.position[2]], mass0, fuel0, ...fineBurnOf({ ps, mat, mass0, fuel0, area: d.area }), area: d.area, thickness: d.thickness, cutFactor: d.cutFactor,
      dims: [d.dims[0], d.dims[1], d.dims[2]], bound: d.bound, rt: c?.rt ?? { ...freshRuntime(), prevTemp: pst.temperature },
      structural: !!ps.structure && ps.structure.role !== 'none', anchored: !!ps.anchored || ps.structure?.role === 'foundation', cap: d.cap, orphan: false,
      staged, thin: d.thin, layers, span: 0, spanKey: '', restMoment: 0, bendLoad: 0, snap: false,
      ...(d.bend ? { bend: d.bend } : {}),
    }
    return p
  }

  const build = (spec: DestructibleSpec, id: string, pos: Vec3, rot: Quat, carry?: Carry): ObjRT => {
    const st: ObjectState = { id, position: [pos[0], pos[1], pos[2]], rotation: [rot[0], rot[1], rot[2], rot[3]], parts: [], joints: [], groups: [], destroyed: false }
    if (spec.name !== undefined) st.name = spec.name
    const o: ObjRT = {
      id, spec, st, parts: [], byId: new Map(), idx: new Map(), joints: [], jointMap: new Map(), byPart: new Map(), bc: [0, 0, 0], br: 0, active: false, tmp: [], hasStructure: false, dirty: false, maxStress: 0, collapsed: new Set(carry?.collapsed ?? []), unanchored: new Set(carry?.unanchored ?? []), unsup: [], anyAnchor: false, order: ++orderCounter, rayStamp: 0, raySlot: 0, rayMoved: false, loose: carry?.loose ?? false, cast: new Map(),
      base: { pos: [pos[0], pos[1], pos[2]], rot: [rot[0], rot[1], rot[2], rot[3]] },
    }
    for (const ps of spec.parts) {
      if (o.byId.has(ps.id)) throw new Error(`duplicate part id "${ps.id}"`)
      const p = partOf(ps, carry?.parts.get(ps.id))
      if (p.structural) o.hasStructure = true
      if (p.rt.chainDue !== undefined && !isLost(p)) primed.set(p, o)
      o.idx.set(ps.id, o.parts.length)
      o.parts.push(p)
      o.byId.set(ps.id, p)
      o.st.parts.push(p.st)
      o.byPart.set(ps.id, [])
    }
    for (const js of spec.joints ?? []) {
      const r = js as Required<JointSpec>
      const ia = o.idx.get(r.a), ib = o.idx.get(r.b)
      if (ia === undefined || ib === undefined) throw new Error(`joint "${r.id}" references an unknown part`)
      if (o.jointMap.has(r.id)) throw new Error(`duplicate joint id "${r.id}"`)
      const pa = o.parts[ia], pb = o.parts[ib]
      const pos = jointCentre(r, pa, pb)
      const bears: JointRT['bears'] = r.bears ?? (pa.structural && pb.structural)
      const c = carry?.joints.get(r.id)
      const jst: JointState = c?.st ?? { id: r.id, a: r.a, b: r.b, kind: r.kind, hp: r.strength, maxHp: r.strength, progress: 0, open: false, ...(r.tears ? { tears: true } : {}) }
      const j: JointRT = { spec: r, st: jst, ia, ib, bears, pos, step: c?.step ?? 0 }
      o.joints.push(j)
      o.jointMap.set(r.id, j)
      o.byPart.get(r.a)!.push(j)
      o.byPart.get(r.b)!.push(j)
      o.st.joints.push(jst)
    }
    for (const id of o.unanchored) {
      const p = o.byId.get(id)
      if (p) p.anchored = false
    }
    const hosted = o.parts.filter((p) => p.spec.hostedIn !== undefined && o.byId.has(p.spec.hostedIn) && p.st.exposed !== true)
    for (const p of hosted) {
      const host = aabbOf(o.byId.get(p.spec.hostedIn!)!.spec.shape, o.byId.get(p.spec.hostedIn!)!.pos, o.byId.get(p.spec.hostedIn!)!.q)
      const box = aabbOf(p.spec.shape, p.pos, p.q)
      p.embedded = [0, 1, 2].every((k) => box.min[k]! >= host.min[k]! - HOSTED_TOLERANCE && box.max[k]! <= host.max[k]! + HOSTED_TOLERANCE)
    }
    if (hosted.length > 0) {
      o.hosted = hosted
      o.hostedHosts = new Set(hosted.map((p) => p.spec.hostedIn!))
      if (carry && hosted.some((p) => {
        const h = o.byId.get(p.spec.hostedIn!)!
        return isLost(h) || h.st.status === 'collapsed' || !!h.st.opening || !!h.st.chipped?.length
      })) dirtyHosted.add(o)
    }
    markCastMembers(o, carry?.cast)
    // open joints whose parts are no longer both here (left behind by `splitGroup`) stay listed, inert, so callers still see them open
    for (const [jid, c] of carry?.joints ?? []) if (c.st.open && !o.jointMap.has(jid)) o.st.joints.push(c.st)
    updateBound(o)
    o.anyAnchor = o.parts.some((p) => p.anchored)
    o.unsup = o.parts.map(() => false)
    if (windCfg && o.hasStructure && spec.wind !== false) o.wind = newWind(o, carry?.wind)
    const ground = spec.soil ?? soilCfg.site
    if (ground !== undefined && o.parts.some((p) => p.spec.structure?.role === 'foundation')) initSoil(o, profileOf(ground), carry?.soil, carry?.soilSets)
    o.seeding = true
    solveStructure(o)
    o.seeding = false
    if (o.soil && !carry?.soil) settleSoil(o, 0)
    if (o.soil) o.soil.dirty = false
    recomputeGroups(o)
    o.st.destroyed = o.parts.length > 0 && o.parts.every(isLost)
    o.active = o.maxStress > 0.8 || o.parts.some((p) => p.st.burning || p.st.temperature > ambient + 0.5 || (p.st.liters ?? 0) > 0)
    return o
  }

  /** A joint that `tears` holds its part `a` to `b` only while `b` stands (its group is anchored): a wire on a standing pole or on a wall hangs there, on a loose one it lets go. */
  const joinTornJoints = (o: ObjRT, find: (i: number) => number, union: (a: number, b: number) => void) => {
    const torn = o.joints.filter((j) => j.spec.tears && !j.st.open && !isLost(o.parts[j.ia]) && !isLost(o.parts[j.ib]) && !o.unsup[j.ia] && !o.unsup[j.ib])
    if (torn.length === 0) return
    let joined = true
    while (joined) {
      joined = false
      const held = new Set<number>()
      o.parts.forEach((p, i) => { if (p.anchored && !isLost(p)) held.add(find(i)) })
      for (const j of torn) {
        if (find(j.ia) === find(j.ib) || !held.has(find(j.ib))) continue
        union(j.ia, j.ib)
        joined = true
      }
    }
  }

  const recomputeGroups = (o: ObjRT) => {
    const n = o.parts.length
    if (ufParent.length < n) {
      ufParent = new Int32Array(n)
      supportedRoot = new Uint8Array(n)
    }
    for (let i = 0; i < n; i++) ufParent[i] = i
    const find = ufFind, union = ufUnion
    const live = (j: JointRT) => !j.st.open && !isLost(o.parts[j.ia]) && !isLost(o.parts[j.ib]) && !j.spec.tears
    if (o.unsup.some(Boolean)) {
      // parts that lost every support fall: cut them from the supported pieces; loose non-structural parts follow the part they hang on
      for (const j of o.joints) if (live(j) && !o.unsup[j.ia] && !o.unsup[j.ib]) union(j.ia, j.ib)
      supportedRoot.fill(0, 0, n)
      for (let i = 0; i < n; i++) if (!isLost(o.parts[i]) && !o.unsup[i] && (o.parts[i].structural || o.parts[i].anchored)) supportedRoot[find(i)] = 1
      for (const j of o.joints) {
        if (!live(j) || !(o.unsup[j.ia] || o.unsup[j.ib])) continue
        if (o.unsup[j.ia] && o.unsup[j.ib]) union(j.ia, j.ib)
        else {
          const u = o.unsup[j.ia] ? j.ia : j.ib
          const other = u === j.ia ? j.ib : j.ia
          if (!o.parts[other].structural && supportedRoot[find(other)] === 0) union(u, other)
        }
      }
    } else for (const j of o.joints) if (live(j)) union(j.ia, j.ib)
    joinTornJoints(o, find, union)
    const comps = new Map<number, number[]>()
    for (let i = 0; i < n; i++) {
      if (isLost(o.parts[i])) continue
      const r = find(i)
      const l = comps.get(r)
      if (l) l.push(i)
      else comps.set(r, [i])
    }
    const list = [...comps.values()].map((ix) => ({
      ix,
      anchored: ix.some((i) => o.parts[i].anchored),
      mass: ix.reduce((s, i) => s + o.parts[i].st.mass, 0),
    }))
    list.sort((a, b) => (a.anchored === b.anchored ? (b.mass - a.mass) || (a.ix[0] - b.ix[0]) : a.anchored ? -1 : 1))
    o.st.groups = list.map((g) => g.ix.map((i) => o.parts[i].spec.id))
    for (const p of o.parts) if (isLost(p)) p.st.group = -1
    list.forEach((g, gi) => g.ix.forEach((i) => (o.parts[i].st.group = gi)))
  }

  /**
   * Which part `r` rests on over joint `j` (index), or -1 when the joint does not let `r` rest on its other end. A `tie` is a rope: it only pulls,
   * so it holds `r` up only when `r` hangs below the part it is tied to (a lamp from a ceiling), never when that part is beside or under it
   * (a guy rope to a stake in the ground).
   */
  const restsOn = (o: ObjRT, j: JointRT, r: number): number => {
    const b = j.bears
    if (!b) return -1
    const k = b === true ? (j.ia === r ? j.ib : j.ia) : b === 'a_on_b' ? (j.ia === r ? j.ib : -1) : j.ib === r ? j.ia : -1
    // a stretch of member that hangs from `r` by its bars (below) holds nothing up: what it hangs from does not stand on it (a loop that would pour the beam's load
    // into the stretch with nothing under it)
    if (k >= 0 && hangsFrom(o, j, k) === r) return -1
    if (k >= 0) return j.spec.kind !== 'tie' || partXf(o, o.parts[k]).c[1] > partXf(o, o.parts[r]).c[1] + 1e-6 ? k : -1
    return hangsFrom(o, j, r)
  }

  /** The part a standing reinforced member `r` hangs from by its bars over joint `j` (the reinforced part over it, once nothing under it bears it), or -1. */
  const hangsFrom = (o: ObjRT, j: JointRT, r: number): number => {
    // a standing reinforced member cast into the reinforced part over it (a pillar into its ring beam, `rebar`) hangs from it by its bars when what it stood on is
    // gone: its bars run up into that part, anchored there, and pull (NBR 6118 9.4.2.4; 4 bars of 10 mm hold some 150 kN). The stretch of a pillar over a cut stays
    // on the beam. A beam's bars run along it, not up into the slab over it: a beam does not hang from its slab.
    const other = j.ia === r ? j.ib : j.ia
    const p = o.parts[r]!
    if (j.spec.kind !== 'rebar' || !p.spec.reinforcement || !o.parts[other]!.spec.reinforcement || !isMember(memberDims(p), p.spec.structure?.role)) return -1
    if (Math.abs(rotateVec(p.q, alongAt(alongOf(p), 1))[1]) < 0.9) return -1
    const y = partXf(o, p).c[1]
    if (partXf(o, o.parts[other]!).c[1] <= y + 1e-6) return -1
    // only once nothing under it bears it: a pillar that still stands on its footing (or on the stretch under it) sends its weight down, not up into the beam (which
    // would carry it twice and give way with nothing hitting it). Under it is what a cut asks too (`sideStillBorne`): one rule, `bearsFromBelow`
    if (p.anchored) return -1
    for (const q of o.byPart.get(p.spec.id) ?? []) if (q !== j && bearsFromBelow(o, p, q)) return -1
    return other
  }

  /**
   * Whether joint `j` bears `p` up from under it: closed, bearing, no rope (a tie only pulls), `p` not what holds the other end up (`holdsAbove`), and that end still
   * there with its top under `p`'s middle (the wall beside a pillar is not under it). What a member hangs from (`hangsFrom`) and which side of a cut still stands
   * (`sideStillBorne`) both ask this.
   */
  const bearsFromBelow = (o: ObjRT, p: PartRT, j: JointRT): boolean => {
    if (j.st.open || !j.bears || j.spec.kind === 'tie' || holdsAbove(o, p, j)) return false
    const other = o.parts[j.ia === o.idx.get(p.spec.id) ? j.ib : j.ia]!
    if (isLost(other)) return false
    const own = aabbOf(p.spec.shape, p.pos, p.q)
    return aabbOf(other.spec.shape, other.pos, other.q).max[1] < (own.min[1] + own.max[1]) / 2
  }

  // -------------------------------------------------------------------------------------------------------------------------------------------
  // Bending (`structure.flexure`): span from the supports, moment at rest, blast impulse on the span
  // -------------------------------------------------------------------------------------------------------------------------------------------

  /** Bumped when a part is posed again, which is what makes a remembered contact box stale. */
  let poseVersion = 0
  const contactMemo = new WeakMap<PartRT, Map<PartRT, { version: number; box: [Vec3, Vec3] }>>()

  /** Where `p` touches `support`, as a box in `p`'s own axes (remembered per pair: the solver asks for the same pairs again at every joint that breaks). */
  const contactBox = (p: PartRT, support: PartRT): [Vec3, Vec3] => {
    if (!p.posed && !support.posed) return specContactBox(p, support)
    let byTouching = contactMemo.get(p)
    if (!byTouching) contactMemo.set(p, (byTouching = new Map()))
    const known = byTouching.get(support)
    if (known && known.version === poseVersion) return known.box
    const box = measureContact(p, support)
    byTouching.set(support, { version: poseVersion, box })
    return box
  }

  /**
   * Where two parts at their spec's pose touch, remembered by the two specs: it is a function of them alone (`measureContact` reads the shape, `pos` and `q`, which
   * `build` takes from the spec), so the halves of a split, and the object built again, read it instead of measuring every pair again.
   */
  const specContacts = new WeakMap<PartSpec, Map<PartSpec, [Vec3, Vec3]>>()
  const specContactBox = (p: PartRT, support: PartRT): [Vec3, Vec3] => {
    let bySupport = specContacts.get(p.spec)
    if (!bySupport) specContacts.set(p.spec, (bySupport = new Map()))
    const known = bySupport.get(support.spec)
    if (known) return known
    const box = measureContact(p, support)
    bySupport.set(support.spec, box)
    return box
  }

  /**
   * The share of a standing part's load that goes through a place along its height: what rests on it plus its own weight above that place, over all it
   * carries. Undefined for a lying part (its length is across the load).
   */
  const throughOf = (p: PartRT): ThroughAt | undefined => {
    const load = p.st.load ?? 0
    if (load <= 0) return undefined
    const above = Math.max(0, load - p.st.mass)
    const up = rotateVec(p.q, [0, 1, 0])
    return (local, along) => {
      const axis: Vec3 = [0, 0, 0]
      axis[along] = 1
      const sign = Math.sign(rotateVec(p.q, axis)[1])
      // only an upright length carries its load down through a section
      if (Math.abs(up[1]) < 0.7 && Math.abs(rotateVec(p.q, axis)[1]) < 0.7) return 1
      const half = p.dims[along] / 2
      const share = standingAbove(p, local[along], along, sign) ?? clamp((half - sign * local[along]) / Math.max(p.dims[along], 1e-6), 0, 1)
      return (above + p.st.mass * share) / load
    }
  }

  /**
   * Share of its own weight a part cast in blocks has above the place `at` along `along` (`sign`: which way is up along it): the blocks still standing there, not
   * its length. A pillar whose top was crushed through stands with bare bars over that stretch and nothing of its concrete over them: they carry none of it, and
   * the bars' bound bared there (`cageHolds`, zero once they are kinked) takes nothing from the section below (a gate pillar crushed at its top was overloaded
   * at an infinite stress by its own weight and crumbled whole). Undefined for a part with no block knocked out of it (its length says it).
   */
  const standingAbove = (p: PartRT, at: number, along: number, sign: number): number | undefined => {
    const gone = p.rt.chips
    if (!p.spec.units || !gone || !Object.values(gone).includes(-1)) return undefined
    let total = 0
    let over = 0
    gridOf(p).forEach((cell, i) => {
      if (gone[i] === -1) return
      const volume = cell.size[0] * cell.size[1] * cell.size[2]
      total += volume
      if (sign * (cell.center[along] - at) > 1e-6) over += volume
    })
    return total > 0 ? over / total : 0
  }

  /**
   * Where `p` touches `support`, in `p`'s own axes, less the stretches where the support broke (`PartRuntime.broken`): one box, or the pieces left of it.
   */
  const contactsOf = (p: PartRT, support: PartRT): Array<[Vec3, Vec3]> => {
    const box = contactBox(p, support)
    const broken = support.rt.broken
    if (!broken?.length) return [box]
    let pieces: Array<[Vec3, Vec3]> = [box]
    for (const [axis, from, to] of broken) {
      // the stretch in p's axes: the local axis it runs along and its two ends there
      const a: Vec3 = [p.pos[0], p.pos[1], p.pos[2]]
      const b: Vec3 = [p.pos[0], p.pos[1], p.pos[2]]
      a[axis] = from
      b[axis] = to
      const la = toLocal(p.pos, p.q, a)
      const lb = toLocal(p.pos, p.q, b)
      const k = [0, 1, 2].reduce((best, c) => (Math.abs(lb[c]! - la[c]!) > Math.abs(lb[best]! - la[best]!) ? c : best), 0)
      const lo = Math.min(la[k]!, lb[k]!)
      const hi = Math.max(la[k]!, lb[k]!)
      pieces = pieces.flatMap(([min, max]): Array<[Vec3, Vec3]> => {
        if (hi <= min[k]! || lo >= max[k]!) return [[min, max]]
        const out: Array<[Vec3, Vec3]> = []
        if (lo > min[k]!) {
          const end: Vec3 = [max[0], max[1], max[2]]
          end[k] = lo
          out.push([min, end])
        }
        if (hi < max[k]!) {
          const start: Vec3 = [min[0], min[1], min[2]]
          start[k] = hi
          out.push([start, max])
        }
        return out
      })
    }
    return pieces
  }

  /** Joints that hold a moment: a part cast or welded to its support is fixed to it, one laid on mortar only rests. */
  const fixedJoint = (j: JointRT): boolean => j.spec.kind === 'rebar' || j.spec.kind === 'fused' || j.spec.kind === 'weld'

  /**
   * A horizontal slab or roof that only rests on its supports stands while its centre of mass is over the area they leave it (`restsOver`); a slab left
   * on one edge, or past the broken stretch of a bond beam, tips off. One cast with a support (a cantilever) is held by its fixity instead.
   */
  const standsOver = (o: ObjRT, p: PartRT, lower: readonly number[]): boolean => {
    const role = p.spec.structure?.role
    if ((role !== 'slab' && role !== 'roof') || !isPlated(p.spec.shape) || lower.length === 0) return true
    if (Math.abs(rotateVec(p.q, [0, 0, 0].map((_, k) => (k === p.thin ? 1 : 0)) as Vec3)[1]) < 0.9) return true
    const i = o.idx.get(p.spec.id)!
    for (const j of o.byPart.get(p.spec.id) ?? []) {
      if (j.st.open) continue
      // cast to a support it holds by fixity; guyed by ropes (a tent's canvas) the ropes hold it
      if ((fixedJoint(j) && lower.includes(restsOn(o, j, i))) || j.spec.kind === 'tie') return true
    }
    const corners: PlanePoint[] = []
    for (const k of lower) {
      for (const [lo, hi] of contactsOf(p, o.parts[k]!)) {
        for (let c = 0; c < 4; c++) {
          const local: Vec3 = [c & 1 ? hi[0] : lo[0], (lo[1] + hi[1]) / 2, c & 2 ? hi[2] : lo[2]]
          const at = toWorld(p.pos, p.q, local)
          corners.push([at[0], at[2]])
        }
      }
    }
    return restsOver([p.pos[0], p.pos[2]], corners, 0)
  }

  /** Where a part rests on its supports: a place along its length (part space) over the contact of one of them. */
  const borneOn = (p: PartRT, supports: readonly PartRT[]): BorneAt | undefined => {
    if (supports.length === 0) return undefined
    const boxes = supports.map((support) => contactBox(p, support))
    return (local, along) => boxes.some(([lo, hi]) => local[along] >= lo[along] - SUPPORT_TOLERANCE && local[along] <= hi[along] + SUPPORT_TOLERANCE)
  }

  const measureContact = (p: PartRT, support: PartRT): [Vec3, Vec3] => {
    const A = aabbOf(p.spec.shape, p.pos, p.q), B = aabbOf(support.spec.shape, support.pos, support.q)
    const lo: Vec3 = [0, 0, 0], hi: Vec3 = [0, 0, 0]
    for (let k = 0; k < 3; k++) {
      const a = Math.max(A.min[k], B.min[k]) - SUPPORT_TOLERANCE, b = Math.min(A.max[k], B.max[k]) + SUPPORT_TOLERANCE
      lo[k] = Math.min(a, b)
      hi[k] = Math.max(a, b)
    }
    const out: [Vec3, Vec3] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]]
    for (let c = 0; c < 8; c++) {
      const l = toLocal(p.pos, p.q, [c & 1 ? hi[0] : lo[0], c & 2 ? hi[1] : lo[1], c & 4 ? hi[2] : lo[2]])
      for (let k = 0; k < 3; k++) {
        out[0][k] = Math.min(out[0][k], l[k])
        out[1][k] = Math.max(out[1][k], l[k])
      }
    }
    return out
  }

  /** The centre of where `above` touches `p`, in object space. */
  const contactCentre = (p: PartRT, above: PartRT): Vec3 => {
    const [lo, hi] = contactBox(p, above)
    return toWorld(p.pos, p.q, [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2])
  }

  /**
   * The support of `p` (index into the object's parts, among `lower`) that a load standing at `at` (object space) is over: within one depth of `p` of
   * where `p` rests on it, so the load goes straight down by a strut instead of bending `p` (a load that near a support is not carried in bending,
   * EN 1992-1-1 6.2.2(6)). -1 when it is over none.
   */
  const overSupportAt = (o: ObjRT, p: PartRT, at: Vec3, lower: readonly number[]): number => {
    const g = p.bend!
    const local = toLocal(p.pos, p.q, at)
    const depth = g.gravity >= 0 ? g.dims[g.gravity] : Math.min(...g.depthAxes.map((a) => g.dims[a]))
    let best = -1
    let bestGap = depth
    for (const k of lower) {
      const [a, b] = contactBox(p, o.parts[k])
      let gap = 0
      for (const ax of g.spanAxes) gap = Math.max(gap, a[ax] - local[ax], local[ax] - b[ax])
      if (gap <= bestGap) {
        best = k
        bestGap = gap - 1e-9
      }
    }
    return best
  }

  /**
   * `spanOf` the part's bending geometry over where it touches `supports`, remembered by the specs while every contact is the spec's whole one (no part posed, no
   * support broken along a stretch): then it is a function of the specs alone. `g` is `bendGeometry(p.spec)` (or `p.bend`, made by it), the same numbers either way.
   */
  const specSpans = new WeakMap<PartSpec, Map<string, number>>()
  const spanOver = (p: PartRT, g: BendGeometry, supports: readonly PartRT[]): number => {
    if (p.posed || supports.some((k) => k.posed || k.rt.broken?.length)) return spanOf(g, supports.flatMap((k) => contactsOf(p, k)))
    let byKey = specSpans.get(p.spec)
    if (!byKey) specSpans.set(p.spec, (byKey = new Map()))
    const key = supports.map((k) => k.spec.id).join('\0')
    const known = byKey.get(key)
    if (known !== undefined) return known
    const span = spanOf(g, supports.flatMap((k) => contactsOf(p, k)))
    byKey.set(key, span)
    return span
  }

  /** The section of `p` that bends along `axis`, with its tension steel and moments (a bare cage keeps only the steel's residual). */
  const sectionOf = (p: PartRT, axis: number) => {
    const g = p.bend!
    const section = { b: sectionWidth(g, axis), h: g.dims[axis] }
    const rebar = tensionSteel(p.spec, g.dims, section, flexure)
    return { section, rebar, ...sectionMoments(p.mat, section, rebar, flexure) }
  }

  /** Moment at rest over the moment the section holds, for the supports `lower` (indices) `p` rests on now. Sets `p.span` and `p.restMoment`. */
  const restFlexure = (o: ObjRT, p: PartRT, lower: readonly number[]): number => {
    const g = p.bend!
    const key = lower.join(',')
    if (key !== p.spanKey) {
      p.spanKey = key
      p.span = spanOver(p, g, lower.map((k) => o.parts[k]))
    }
    p.restMoment = 0
    if (g.gravity < 0 || p.span <= 0) return 0
    const sec = sectionOf(p, g.gravity)
    p.restMoment = spanMoment(lineLoad(g, p.bendLoad) * Math.abs(g.up[g.gravity]), p.span)
    // once the tension face has cracked only the steel holds; a bare cage keeps its residual share
    const holds = (p.st.cracked ? sec.steel : sec.ultimate) * capacityScale(p)
    return (p.restMoment * structureSafety) / Math.max(holds, 1)
  }

  /**
   * A blast bends a beam or a slab: the reflected impulse over the span (`blastImpulse`, averaged over points of the face that takes it) gives the
   * span kinetic energy (`impulseEnergy`), which it takes as strain energy up to a peak moment (`momentOfEnergy`), added to or taken from the moment at
   * rest when the blast pushes along the weight. Past the cracking moment the tension face cracks; a section whose steel does not hold more than that
   * snaps; a reinforced one yields and fails when its plastic rotation (`(U(M) - U(Mu)) / (2 Mu)` per blast, added up) reaches `failRotationDeg`.
   */
  const bendByBlast = (o: ObjRT, p: PartRT, point: Vec3, energy: number, radius: number, reach: number, src?: string) => {
    if (p.bend) settleStructure(o)
    const g = p.bend
    if (!g || p.span <= 0 || isLost(p) || p.st.stripped || reach <= 0) return
    const s = p.mat.strength!
    if (!s.elasticGPa) return
    const { c, q } = partXf(o, p)
    const near = surfacePoint(p.spec.shape, toLocal(c, q, point))
    const local = toLocal(c, q, point)
    const away = vec.normalize(vec.sub(near.point, local), vec.scale(near.normal, -1))
    let axis = g.depthAxes[0]!
    for (const a of g.depthAxes) if (Math.abs(away[a]) > Math.abs(away[axis])) axis = a
    const cos = Math.abs(away[axis])
    if (cos < 1e-3) return
    const tnt = energy / flexure.tntJoules
    const L = p.span
    const offsets = g.member ? [[-0.5], [-0.25], [0], [0.25], [0.5]] : [[0, 0], [-0.25, 0], [0.25, 0], [0, -0.25], [0, 0.25]]
    const face = -Math.sign(away[axis]) * g.dims[axis] / 2
    let sum = 0
    for (const off of offsets) {
      const sp: Vec3 = [near.point[0], near.point[1], near.point[2]]
      g.spanAxes.forEach((a, k) => (sp[a] = Math.max(-g.dims[a] / 2, Math.min(g.dims[a] / 2, sp[a] + off[k]! * L))))
      sp[axis] = face
      const r = vec.distance(toWorld(c, q, sp), point)
      if (r < radius) sum += blastImpulse(tnt, r, flexure)
    }
    const width = sectionWidth(g, axis)
    const impulse = (sum / offsets.length) * cos * reach * width * L
    const weight = axis === g.gravity ? p.bendLoad : p.st.mass
    const kinetic = impulseEnergy(impulse, (lineLoad(g, weight) / GRAVITY) * L, flexure)
    const sec = sectionOf(p, axis)
    const EI = (s.elasticGPa * 1e9 * sec.section.b * sec.section.h ** 3) / 12
    const along = axis === g.gravity ? -Math.sign(away[axis] * g.up[axis]) : 0
    const dynamic = momentOfEnergy(kinetic, L, EI, flexure.loadFactor)
    const peak = Math.abs(dynamic + along * p.restMoment)
    if (peak <= sec.cracking) return
    if (!p.st.cracked) {
      p.st.cracked = true
      const tension: Vec3 = [near.point[0], near.point[1], near.point[2]]
      tension[axis] = dynamic + along * p.restMoment >= 0 ? -face : face
      const n: Vec3 = [0, 0, 0]
      n[axis] = Math.sign(tension[axis]) || 1
      addCrack(o, p, toWorld(c, q, tension), rotateVec(q, n), sec.section.b, src)
    }
    if (!sec.reinforced) {
      p.snap = true
      failPart(o, p, point, away, kinetic, 12, src, 'snap')
      return
    }
    // a lightly reinforced section (its steel holds less than the concrete did) now carries only what the steel gives
    solveStructure(o)
    if (peak <= sec.steel) return
    const rotation = (elasticEnergy(peak, L, EI, flexure.loadFactor) - elasticEnergy(sec.steel, L, EI, flexure.loadFactor)) / (2 * sec.steel)
    p.rt.hinge = (p.rt.hinge ?? 0) + rotation
    markDamaged(p)
    if (p.rt.hinge >= (flexure.failRotationDeg * Math.PI) / 180) hingeDrop(o, p, src)
  }

  /**
   * Span a part is left with on `supports`: twice the farthest any point of it is from a support (a cantilever's is twice its overhang), along its
   * longest axis, or over both axes of its plane for a plate (`spanOf`), so a slab held along one edge has the span of its overhang across.
   */
  const freeSpan = (p: PartRT, supports: readonly PartRT[]): number => {
    if (supports.length === 0) return Infinity
    if (isPlated(p.spec.shape)) {
      const g = bendGeometry(p.spec)
      if (!g.member) return spanOver(p, g, supports)
    }
    const d = p.dims
    const L = [0, 1, 2].sort((a, b) => d[b] - d[a])[0]
    const spans = supports.flatMap((k) => contactsOf(p, k)).map(([lo, hi]) => [lo[L], hi[L]] as const)
    let far = 0
    for (let i = 0; i <= 16; i++) {
      const x = (i / 16 - 0.5) * d[L]
      let near = Infinity
      for (const [lo, hi] of spans) near = Math.min(near, Math.max(lo - x, x - hi, 0))
      far = Math.max(far, near)
    }
    return 2 * far
  }

  /** A joint the spec lays one way: one end rests on the other. */
  const directed = (j: JointRT): boolean => j.bears === 'a_on_b' || j.bears === 'b_on_a'

  /**
   * Distribute own mass plus carried load down the bearing graph to the anchored parts; mark parts without any support path. What carries what, the order
   * the load goes down and how it is shared are the load path rule of `game-load-path` (the structure that sized the building uses the same one).
   */
  const solveStructure = (o: ObjRT) => {
    structureSolves++
    o.maxStress = 0
    if (!o.hasStructure) return
    const parts = o.parts
    const n = parts.length
    const ok = (i: number) => parts[i].structural && !isLost(parts[i])
    const isPartition = (i: number) => parts[i].spec.structure?.role === 'partition'
    // what each part rests on through its bearing joints that hold
    const edges = edgeLists
    let edgesUsed = 0
    for (let i = 0; i < n; i++) {
      const list = (edges[i] ??= [])
      list.length = 0
      for (const j of o.byPart.get(parts[i].spec.id)!) {
        // a support the part needs (`JointSpec.required`) bears by contact: it keeps carrying while both parts stand, its fastening torn or not
        const required = j.spec.required as string | undefined
        if ((j.st.open && required === undefined) || !j.bears) continue
        const k = restsOn(o, j, i)
        if (k < 0) continue
        const edge = (edgePool[edgesUsed] ??= { on: 0, directed: false, required: undefined })
        edgesUsed++
        edge.on = k
        edge.directed = directed(j)
        edge.required = required
        list.push(edge)
      }
    }
    // a part whose supports leave it a longer span than it holds (`structure.maxSpan`) is out, and so is what stood on it only through it
    const out = new Set<number>()
    const graph: SupportGraph = {
      size: n, sharing: o.spec.loadSharing ?? 'nearest', anchored: (i) => parts[i].anchored, active: (i) => ok(i) && !out.has(i), partition: isPartition,
      supportsOf: (i) => edges[i],
    }
    let solution = solveSupports(graph)
    const lowerOf = (i: number): readonly number[] => solution.carriers.get(i) ?? []
    for (;;) {
      let dropped = false
      for (const i of solution.reached) {
        const lower = lowerOf(i)
        const max = parts[i].spec.structure?.maxSpan
        const tooLong = max !== undefined && freeSpan(parts[i], lower.map((k) => parts[k])) > max
        // a slab the spec itself lays over fewer supports than a resting slab needs (a porch roof on its posts and a ledger, a canvas on its poles) is
        // held as designed; one that stood over its supports and lost them tips off
        const standing = parts[i].heldAsDesigned || standsOver(o, parts[i], lower)
        if (o.seeding && !standing) parts[i].heldAsDesigned = true
        if (!parts[i].anchored && (tooLong || !(standing || parts[i].heldAsDesigned))) {
          out.add(i)
          dropped = true
        }
      }
      if (!dropped) break
      solution = solveSupports(graph)
    }
    let trussEval: ObjectTrussEvaluation | null = null
    if (o.anyAnchor && parts.some((p) => p.spec.structure?.role === 'truss')) {
      trussEval = evaluateObjectTruss({
        parts,
        joints: o.joints.map((j) => ({ ia: j.ia, ib: j.ib, bears: j.bears, open: j.st.open })),
        reached: new Set(solution.reached),
        carriersOf: lowerOf,
        out,
      })
      if (trussEval && !trussEval.result.stable && trussEval.collapsedIndices.length > 0) {
        let changed = false
        for (const idx of trussEval.collapsedIndices) {
          if (!out.has(idx)) {
            out.add(idx)
            changed = true
          }
        }
        if (changed) solution = solveSupports(graph)
      }
    }
    const dist = solution.distance
    // the part of the load that bends a beam or a slab: what rests on it away from its supports. A load that stands over a support (a column
    // standing on a slab right over the beam below, a wall right over the wall below) goes straight down to that support with where it stands,
    // and bends that one only if it is away from its own supports
    if (bendingScratch.length < n) bendingScratch = new Float64Array(n)
    const bending = bendingScratch
    bending.fill(0, 0, n)
    const through = throughLists
    let throughUsed = 0
    for (let i = 0; i < n; i++) (through[i] ??= []).length = 0
    const pass = (k: number, at: Vec3, mass: number) => {
      const over = overSupportAt(o, parts[k], at, lowerOf(k))
      if (over < 0) bending[k] += mass
      else {
        const item = (throughPool[throughUsed] ??= { at, mass, over })
        throughUsed++
        item.at = at
        item.mass = mass
        item.over = over
        through[k].push(item)
      }
    }
    distributeLoads(solution, (i) => parts[i].st.mass, {
      settled: (i, load) => {
        parts[i].st.load = load
        if (parts[i].bend && lowerOf(i).length) for (const item of through[i]) if (parts[item.over]?.bend) pass(item.over, item.at, item.mass)
      },
      share: (i, k) => {
        if (!parts[k].bend) return
        const bulk = parts[i].bend ? parts[i].st.mass + bending[i] : parts[i].st.load!
        pass(k, contactCentre(parts[k], parts[i]), bulk / lowerOf(i).length)
      },
    })
    for (let i = 0; i < n; i++) {
      const p = parts[i]
      o.unsup[i] = false
      if (!p.structural) continue
      if (dist[i] < 0 || isLost(p)) {
        p.st.load = p.st.mass
        p.st.stress = 0
        if (o.seeding && !p.anchored && !isLost(p) && p.st.status !== 'collapsed' && !o.collapsed.has(p.spec.id)) p.orphan = true
        o.unsup[i] = o.anyAnchor && !isLost(p) && !p.orphan
        continue
      }
      p.st.stress = (p.st.load! * structureSafety) / (p.cap * capacityScale(p, borneOn(p, lowerOf(i).map((k) => parts[k])), throughOf(p)))
      if (p.bend) {
        p.bendLoad = p.st.mass + bending[i]
        const bent = restFlexure(o, p, lowerOf(i))
        p.st.flexure = bent
        p.snap = bent > 1 && !p.st.stripped && !sectionOf(p, p.bend.gravity).reinforced
        // a beam or slab carries its load in bending: the load the solver routes through it is not a compression it takes, unless a designer gave
        // it a capacity (`structure.capacity`, `sizeStructure`), which then holds as well
        if (p.spec.structure?.capacity === undefined || bent > p.st.stress) p.st.stress = bent
      }
      if (p.st.stress > o.maxStress) o.maxStress = p.st.stress
    }
    if (trussEval && trussEval.result.stable) {
      for (const bay of trussEval.bays) {
        if (bay.activeDiagonalIndices.length === 0 || bay.activeDiagonalIndices.length >= bay.diagonalIndices.length) continue
        const lostShare = (bay.diagonalIndices.length - bay.activeDiagonalIndices.length) / bay.diagonalIndices.length
        let bayLoad = 0
        for (const lIdx of bay.legIndices) bayLoad += parts[lIdx]!.st.load ?? parts[lIdx]!.st.mass
        const diagTransfer = (bayLoad * 0.05 * lostShare) / bay.activeDiagonalIndices.length
        for (const dIdx of bay.activeDiagonalIndices) {
          const diag = parts[dIdx]!
          if (dist[dIdx]! < 0 || isLost(diag)) continue
          diag.st.load = (diag.st.load ?? diag.st.mass) + diagTransfer
          diag.st.stress = (diag.st.load * structureSafety) / Math.max(1, diag.cap)
          if (diag.st.stress > o.maxStress) o.maxStress = diag.st.stress
        }
        for (const lIdx of bay.legIndices) {
          const leg = parts[lIdx]!
          if (dist[lIdx]! < 0 || isLost(leg)) continue
          const nextStress = (leg.st.stress ?? 0) * (1 + 0.25 * lostShare)
          leg.st.stress = nextStress
          if (nextStress > o.maxStress) o.maxStress = nextStress
        }
      }
    }
    if (o.wind) applyWind(o)
    if (o.maxStress > 0.8) o.active = true
    if (o.soil) o.soil.dirty = true
  }

  // -------------------------------------------------------------------------------------------------------------------------------------------
  // Wind (`DestructionOptions.wind`): lateral load that grows with height, the walls and frame that resist it, the sway of the top
  // -------------------------------------------------------------------------------------------------------------------------------------------

  const newWind = (o: ObjRT, carried?: [number, number, number, number, number]): WindRT => {
    const cfg = exposureOf(windCfg!, o.spec.wind)
    const [x = 0, v = 0, y = 0, w = 0, peak = 0] = carried ?? []
    return {
      cfg, gust: { freq: [], amp: [], phase: [] }, gustKey: '', analysis: null, parts: [], sys: null, mu: 0, dyn: { x, v, y, w, peak }, tension: new Map(),
      emitted: { t: -Infinity, peak: 0, status: 'ok' },
    }
  }

  /** The wind direction in the object's own axes: the horizontal unit vector `[x, z]`. */
  const windDirection = (o: ObjRT, cfg: ResolvedWind): [number, number] => {
    const d = rotateVec(quat.conjugate(o.base.rot), cfg.direction)
    const h = Math.hypot(d[0], d[2])
    return h > 1e-9 ? [d[0] / h, d[2] / h] : [1, 0]
  }

  /** Axial force the wind adds to the walls and columns, the design drift and the first mode of the object as it stands now. */
  const applyWind = (o: ObjRT) => {
    const w = o.wind!
    const cfg = (w.cfg = exposureOf(windCfg!, o.spec.wind))
    const terrain = cfg.terrains.get(cfg.terrain)
    if (!terrain) throw new Error(`unknown wind terrain "${cfg.terrain}"`)
    const inputs: WindPartInput[] = []
    const at = new Map<number, number>()
    const keep: number[] = []
    let ground = Infinity, foundationTop = -Infinity
    o.parts.forEach((p, i) => {
      if (isLost(p) || isTerrain(p) || o.collapsed.has(p.spec.id) || o.unsup[i]) return
      const box = aabbOf(p.spec.shape, p.pos, p.q)
      const role = p.spec.structure?.role
      const e = p.mat.strength?.elasticGPa
      const kind: WindPartInput['kind'] = role === 'wall' ? 'wall' : role === 'column' ? 'column' : role === 'beam' ? 'beam' : role === 'foundation' ? 'foundation' : 'other'
      at.set(i, inputs.length)
      keep.push(i)
      ground = Math.min(ground, box.min[1])
      if (kind === 'foundation') foundationTop = Math.max(foundationTop, box.max[1])
      inputs.push({ min: box.min, max: box.max, kind, ...(e ? { elasticPa: e * 1e9 } : {}), mass: p.st.mass, ...(p.spec.damper ? { damper: true } : {}) })
    })
    keep.forEach((i, k) => {
      if (inputs[k].kind !== 'column') return
      const beams: number[] = []
      for (const j of o.byPart.get(o.parts[i].spec.id)!) {
        if (j.st.open) continue
        const b = at.get(j.ia === i ? j.ib : j.ia)
        if (b !== undefined && inputs[b].kind === 'beam') beams.push(b)
      }
      inputs[k].beams = beams
    })
    // a slab that rests on a beam works with it as a flange
    keep.forEach((i, k) => {
      if (inputs[k].kind !== 'beam') return
      for (const j of o.byPart.get(o.parts[i].spec.id)!) {
        if (j.st.open) continue
        const q = o.parts[j.ia === i ? j.ib : j.ia]
        const role = q.spec.structure?.role
        if ((role === 'slab' || role === 'roof') && !isLost(q) && isPlated(q.spec.shape)) {
          inputs[k].slab = q.dims[1]
          break
        }
      }
    })
    const c: WindCase = {
      speed: cfg.speed, direction: windDirection(o, cfg), terrain, cls: cfg.class, topography: cfg.topography, statistical: cfg.statistical, drag: cfg.drag, damping: cfg.damping,
      airDensity: cfg.airDensity, minHeight: cfg.minHeight, bandHeight: cfg.bandHeight, stiffnessFactor: cfg.stiffnessFactor, beamFactor: cfg.beamFactor, loadFactor: cfg.loadFactor,
      chord: cfg.chord, meanRatio: cfg.meanRatio, gustFactor: cfg.gustFactor, flange: cfg.flange,
    }
    const a = inputs.length && cfg.speed > 0 ? analyzeWind(inputs, c, foundationTop > -Infinity ? foundationTop : ground) : null
    w.analysis = a
    w.parts = keep
    for (const p of o.parts) delete p.st.wind
    if (!a) {
      w.sys = null
      delete o.st.wind
      return
    }
    // the load on the walls and columns: compression adds to their load, tension takes from it (and pulls on the part when it passes the dead load)
    keep.forEach((i, k) => {
      const N = a.axial[k]
      const p = o.parts[i]
      if (!N || !p.structural || o.unsup[i]) return
      p.st.wind = N
      const dead = p.st.load ?? p.st.mass
      const force = N * cfg.loadFactor
      let stress = 0
      if (force >= 0) stress = (dead * structureSafety + force / GRAVITY) / (p.cap * capacityScale(p))
      else if (dead + force / GRAVITY < 0) {
        let cap = w.tension.get(i)
        if (cap === undefined) {
          const r = p.spec.reinforcement
          const ratio = p.spec.structure?.rebar?.ratio
          cap = tensionCapacity(p.dims, {
            ...(r ? { reinforcement: r } : {}), ...(ratio ? { ratio } : {}), yieldMPa: flexure.rebarYieldMPa,
            ...(p.mat.strength?.tensileMPa !== undefined ? { tensileMPa: p.mat.strength.tensileMPa } : {}),
          })
          w.tension.set(i, cap)
        }
        stress = Math.min(10, (-(dead + force / GRAVITY) * GRAVITY) / Math.max(cap * capacityScale(p), 1))
      }
      if (stress > (p.st.stress ?? 0)) p.st.stress = stress
      if ((p.st.stress ?? 0) > o.maxStress) o.maxStress = p.st.stress ?? 0
    })
    // the first mode, with the tuned mass damper if there is one
    const key = `${cfg.speed}|${cfg.terrain}|${cfg.topography}|${cfg.statistical}|${cfg.meanRatio}|${cfg.gust.components}|${cfg.gust.maxHz}|${cfg.gust.scale}|${cfg.gust.seed}`
    if (key !== w.gustKey) {
      w.gustKey = key
      const v10 = cfg.speed * cfg.topography * cfg.statistical * meanHeightFactor(10, terrain, a.cls, { meanRatio: cfg.meanRatio, minHeight: cfg.minHeight })
      w.gust = makeGust(v10, cfg.gust)
    }
    let md = 0, spec: PartSpec['damper'] | undefined
    for (const i of keep) {
      const p = o.parts[i]
      if (!p.spec.damper) continue
      const phi = shapeAt(a, p.pos[1] - (foundationTop > -Infinity ? foundationTop : ground))
      md += p.st.mass * phi * phi
      spec ??= p.spec.damper
    }
    const sys: SwaySystem = { M: a.modalMass, K: a.modalStiffness, C: 2 * cfg.damping * a.omega * a.modalMass }
    w.mu = 0
    if (md > 0 && a.modalMass > 0) {
      w.mu = md / a.modalMass
      const tuned = damperTuning(w.mu, cfg.tuning)
      const f = spec?.frequency ?? tuned.frequency * a.frequency
      const zeta = spec?.damping ?? tuned.damping
      sys.damper = { m: md, k: md * (2 * Math.PI * f) ** 2, c: 2 * zeta * md * 2 * Math.PI * f }
    }
    w.sys = a.modalMass > 0 && a.omega > 0 ? sys : null
    const st: WindState = {
      speed: cfg.speed, pressure: a.pressure, shear: a.shear, moment: a.moment, deflection: a.deflection, drift: a.drift, limit: cfg.driftLimit, overturn: Math.min(a.overturn, 1000),
      frequency: a.frequency, lean: a.lean, sway: w.dyn.x, peak: w.dyn.peak, status: a.overturn > 1 ? 'overturn' : a.drift > cfg.driftLimit ? 'drift' : 'ok',
    }
    if (sys.damper) st.damper = { ratio: w.mu, travel: w.dyn.y - w.dyn.x }
    o.st.wind = st
  }

  /** Moves the top of the building with the gust (the first mode and the damper, integrated together) and reports `sway` when it changes. */
  const stepWind = (o: ObjRT, dt: number) => {
    settleStructure(o)
    const w = o.wind!
    const a = w.analysis
    const st = o.st.wind
    if (!a || !st || !w.sys) return
    const gust = w.gust
    const I = a.intensity
    const force = (t: number) => {
      const n = gustAt(gust, t)
      return a.modalForce * (2 * I * n + I * I * (n * n - 1))
    }
    const wn = Math.max(a.omega, w.sys.damper ? Math.sqrt(w.sys.damper.k / w.sys.damper.m) : 0)
    stepSway(w.dyn, w.sys, time - dt, dt, force, (2 * Math.PI) / wn / 20)
    const d = w.dyn
    d.peak = Math.max(Math.abs(d.x), d.peak * Math.exp(-dt / w.cfg.peakDecay))
    st.sway = d.x
    st.peak = d.peak
    if (st.damper) st.damper.travel = d.y - d.x
    const e = w.emitted
    if (d.peak < e.peak * 0.8) e.peak = d.peak
    if (st.status !== e.status || (time - e.t >= 0.5 && d.peak > e.peak * 1.05 + 1e-3)) {
      w.emitted = { t: time, peak: d.peak, status: st.status }
      const dir = windDirection(o, w.cfg)
      const world = rotateVec(o.base.rot, [dir[0], 0, dir[1]])
      emit({ ...base(o), type: 'sway', sway: d.x, peak: d.peak, drift: st.drift, overturn: st.overturn, frequency: st.frequency, direction: world, status: st.status })
    }
  }

  // -------------------------------------------------------------------------------------------------------------------------------------------
  // Soil (`DestructibleSpec.soil`): footings and piles on the ground, settlement, tilt and tipping over
  // -------------------------------------------------------------------------------------------------------------------------------------------

  const isTerrain = (p: PartRT) => !!p.spec.tags?.includes('terrain')
  const isFoundation = (p: PartRT) => p.spec.structure?.role === 'foundation' && !isLost(p)
  const slopeTilt = (a: number, b: number) => Math.atan(Math.hypot(a, b))

  /** The springs the object stands on: a grid of cells under each footing, one per pile, and a footing under each part that rests on the terrain. */
  const soilSprings = (o: ObjRT, profile: SoilProfile): { springs: Array<SoilSpring & { key: string }>; baseY: number } => {
    const found = o.parts.filter(isFoundation)
    const box = (p: PartRT) => aabbOf(p.spec.shape, p.pos, p.q)
    const surface = profile.surface ?? Math.max(...found.map((p) => box(p).max[1]))
    const prints: Array<{ x0: number; x1: number; z0: number; z1: number; bottom: number; part: PartRT }> = []
    for (const f of found) {
      const b = box(f)
      if (!isTerrain(f)) {
        prints.push({ x0: b.min[0], x1: b.max[0], z0: b.min[2], z1: b.max[2], bottom: b.min[1], part: f })
        continue
      }
      // the ground itself: each structural part that rests on it gets a footing at least `footingWidth` wide (a strip under a wall, a pad under a pillar)
      const fi = o.idx.get(f.spec.id)!
      const width = profile.footingWidth ?? soilCfg.footingWidth
      for (const j of o.byPart.get(f.spec.id)!) {
        if (j.st.open || !j.bears) continue
        const r = j.ia === fi ? j.ib : j.ia
        const q = o.parts[r]
        if (!q.structural || isLost(q) || restsOn(o, j, r) !== fi) continue
        const c = box(q)
        const x0 = Math.max(c.min[0], b.min[0]), x1 = Math.min(c.max[0], b.max[0]), z0 = Math.max(c.min[2], b.min[2]), z1 = Math.min(c.max[2], b.max[2])
        const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2
        const wx = Math.max(width, x1 - x0), wz = Math.max(width, z1 - z0)
        prints.push({ x0: cx - wx / 2, x1: cx + wx / 2, z0: cz - wz / 2, z1: cz + wz / 2, bottom: c.min[1], part: q })
      }
    }
    const springs: Array<SoilSpring & { key: string }> = []
    for (const fp of prints) {
      const wx = Math.max(0.01, fp.x1 - fp.x0), wz = Math.max(0.01, fp.z1 - fp.z0)
      const depth = Math.max(0, surface - fp.bottom)
      const pile = fp.part.spec.structure?.role === 'foundation' ? fp.part.spec.structure.pile : undefined
      if (pile) {
        const count = Math.max(1, Math.round(pile.count ?? 1))
        const nx = Math.ceil(Math.sqrt(count)), nz = Math.ceil(count / nx)
        const cap = pileCapacity(profile, pile, depth, soilCfg.byId).ultimate
        const tip = soilAt(profile, depth + pile.length, soilCfg.byId)
        const k = pileStiffness(pile, fp.part.mat.strength?.elasticGPa ?? soilCfg.pileElasticGPa, tip.elasticMPa, tip.poisson)
        for (let i = 0; i < count; i++) {
          const col = i % nx, row = Math.floor(i / nx)
          springs.push({ key: `${fp.part.spec.id}#${i}`, x: fp.x0 + ((col + 0.5) * wx) / nx, z: fp.z0 + ((row + 0.5) * wz) / nz, hx: wx / (2 * nx), hz: wz / (2 * nz), k, cap })
        }
        continue
      }
      const B = Math.min(wx, wz)
      const g = footingSoil(profile, depth, B, soilCfg.byId, soilCfg.influence)
      const ks = subgradeModulus(g.elasticMPa, g.poisson, B, soilCfg.rigidity)
      const size = Math.max(wx, wz) / Math.max(1, soilCfg.cells)
      const nx = Math.max(1, Math.round(wx / size)), nz = Math.max(1, Math.round(wz / size))
      const area = (wx * wz) / (nx * nz)
      for (let i = 0; i < nx; i++) {
        for (let k = 0; k < nz; k++) {
          springs.push({ key: `${fp.part.spec.id}#${i}.${k}`, x: fp.x0 + ((i + 0.5) * wx) / nx, z: fp.z0 + ((k + 0.5) * wz) / nz, hx: wx / (2 * nx), hz: wz / (2 * nz), k: ks * area, cap: soilCfg.safety * g.allowableKPa * 1000 * area })
        }
      }
    }
    return { springs, baseY: prints.length ? Math.min(...prints.map((fp) => fp.bottom)) : 0 }
  }

  /** Weight (N) and centre of mass of what stands on the ground: every part left that is not the terrain and has not fallen. */
  const soilWeight = (o: ObjRT): { w: number; c: Vec3 } => {
    let m = 0
    const c: Vec3 = [0, 0, 0]
    for (const p of o.parts) {
      if (isLost(p) || isTerrain(p) || o.collapsed.has(p.spec.id) || o.unsup[o.idx.get(p.spec.id)!]) continue
      m += p.st.mass
      for (let k = 0; k < 3; k++) c[k] += p.st.mass * p.pos[k]
    }
    return { w: m * GRAVITY, c: m > 0 ? [c[0] / m, c[1] / m, c[2] / m] : c }
  }

  const initSoil = (o: ObjRT, profile: SoilProfile, carried?: SoilState, carrySets?: Record<string, number>) => {
    const so: SoilRT = { profile, s: 0, a: 0, b: 0, imp: [0, 0], pivot: [0, 0, 0], dirty: true, sets: new Map(), emitted: { t: -Infinity, s: 0, tilt: 0, status: 'stable' } }
    const { springs, baseY } = soilSprings(o, profile)
    if (!springs.length) return
    const [x0, z0] = stiffnessCentre(springs)
    so.pivot = [x0, baseY, z0]
    // the out-of-plumb is taken the unfavourable way: about the axis the foundations are weakest in, toward the side the weight already leans to
    let ix = 0, iz = 0
    for (const sp of springs) {
      ix += sp.k * (sp.x - x0) ** 2
      iz += sp.k * (sp.z - z0) ** 2
    }
    const { c } = soilWeight(o)
    const along = ix <= iz ? 0 : 1
    const off = along === 0 ? c[0] - x0 : c[2] - z0
    const sign = Math.abs(off) > 1e-6 ? Math.sign(off) : 1
    so.imp = along === 0 ? [sign * soilCfg.imperfection, 0] : [0, sign * soilCfg.imperfection]
    if (carried) {
      const t = Math.tan((carried.tilt * Math.PI) / 180)
      so.s = carried.settlement
      so.a = t * carried.direction[0]
      so.b = t * carried.direction[2]
      so.emitted = { t: -Infinity, s: carried.settlement, tilt: carried.tilt, status: carried.status }
      o.st.soil = clone(carried)
      for (const [k, v] of Object.entries(carrySets ?? {})) so.sets.set(k, v)
      if (carried.status === 'toppled') for (const p of o.parts) p.anchored = false
    }
    o.soil = so
    applySoilPose(o)
  }

  /** The settled pose: tilted about the pivot by the slopes of the base, then down by the settlement; `st.position`/`rotation` follow. */
  const applySoilPose = (o: ObjRT) => {
    markMoved(o)
    const so = o.soil
    if (!so) {
      o.st.position = [o.base.pos[0], o.base.pos[1], o.base.pos[2]]
      o.st.rotation = [o.base.rot[0], o.base.rot[1], o.base.rot[2], o.base.rot[3]]
      return
    }
    const angle = slopeTilt(so.a, so.b)
    // the side that goes down `a` per metre of x turns +x toward -y: a rotation about (b, 0, -a)
    const R = angle > 1e-12 ? quat.fromAxisAngle(vec.normalize([so.b, 0, -so.a]), angle) : quat.identity()
    const t = vec.sub(vec.sub(so.pivot, rotateVec(R, so.pivot)), [0, so.s, 0])
    o.st.rotation = quat.normalize(quat.mul(o.base.rot, R))
    o.st.position = vec.add(o.base.pos, rotateVec(o.base.rot, t))
    const lean = Math.hypot(so.a, so.b)
    const st: SoilState = o.st.soil ?? { settlement: 0, tilt: 0, direction: [0, 0, 0], bearing: 0, edge: 0, status: 'stable', offset: { position: [0, 0, 0], rotation: [0, 0, 0, 1] } }
    st.settlement = so.s
    st.tilt = (angle * 180) / Math.PI
    st.direction = lean > 1e-12 ? [so.a / lean, 0, so.b / lean] : [0, 0, 0]
    st.offset = { position: t, rotation: R }
    o.st.soil = st
  }

  /** The object tipped over: nothing holds it to the ground any more, everything falls. */
  const topple = (o: ObjRT, src?: string) => {
    for (const p of o.parts) p.anchored = false
    solveStructure(o)
    recomputeGroups(o)
    if (!pendingCollapse.has(o)) pendingCollapse.set(o, src)
  }

  /**
   * Solve the ground under the object and move it toward the equilibrium. `dt` 0 (the object is placed): it takes the equilibrium at once, as a
   * building that has stood there. In `update` an elastic change is taken at once and a yielding soil moves the object at `sinkRate`/`tiltRate`;
   * with no stable equilibrium it keeps sinking and leaning until its centre of mass passes the edge of its foundations and it tips over.
   */
  const settleSoil = (o: ObjRT, dt: number) => {
    const so = o.soil!
    const st = o.st.soil
    if (st?.status === 'toppled') return
    const { springs } = soilSprings(o, so.profile)
    for (const sp of springs) sp.set = so.sets.get(sp.key) ?? 0
    const { w, c } = soilWeight(o)
    if (!springs.length || w <= 0) {
      if (springs.length === 0 && w > 0) {
        so.s += soilCfg.sinkRate * dt
        applySoilPose(o)
        o.st.soil!.status = 'yielding'
      }
      return
    }
    const height = Math.max(0, c[1] - so.pivot[1])
    // the wind overturns the building as if its centre of mass stood `M / W` further downwind
    const wa = o.wind?.analysis
    const push = wa ? windDirection(o, o.wind!.cfg) : [0, 0]
    const shift = wa ? wa.moment / w : 0
    const r = solveFoundation(springs, w, c[0] + shift * push[0], c[2] + shift * push[1], height, so.imp, { s: so.s, a: so.a, b: so.b })
    let status: SoilState['status'] = 'stable'
    const sinkStep = soilCfg.sinkRate * dt
    const tiltStep = Math.tan((soilCfg.tiltRate * Math.PI) / 180) * dt
    if (r.stable && (!r.yielded || dt === 0)) {
      so.s = r.s
      so.a = r.a
      so.b = r.b
    } else if (r.stable) {
      const ds = r.s - so.s, da = r.a - so.a, db = r.b - so.b
      const fs = Math.abs(ds) > sinkStep ? sinkStep / Math.abs(ds) : 1
      const lean = Math.hypot(da, db)
      const ft = lean > tiltStep ? tiltStep / lean : 1
      so.s += ds * fs
      so.a += da * ft
      so.b += db * ft
      if (fs < 1 || ft < 1) status = 'yielding'
    } else {
      status = 'yielding'
      if (dt === 0) {
        // placed where the ground cannot hold it: it starts from the elastic settlement and moves from there in `update`
        so.s = w / springs.reduce((sum, sp) => sum + sp.k, 0)
      } else {
        so.s += sinkStep * (r.bearing >= 1 ? 1 : 0.25)
        const lean = Math.hypot(so.a, so.b)
        const ux = lean > 1e-9 ? so.a / lean : Math.sign(so.imp[0]), uz = lean > 1e-9 ? so.b / lean : Math.sign(so.imp[1])
        so.a += ux * tiltStep
        so.b += uz * tiltStep
      }
    }
    if (so.s !== 0 || so.a !== 0 || so.b !== 0) {
      const sets = yieldSprings(springs, so.s, so.a, so.b)
      springs.forEach((sp, i) => {
        if (sets[i] > 0) so.sets.set(sp.key, sets[i])
      })
    }
    applySoilPose(o)
    const out = o.st.soil!
    out.bearing = r.bearing
    out.edge = r.edge
    out.status = status
    // tipped over: the centre of mass, moved over by the lean, passed the edge of the foundations in the direction it leans
    const lean = Math.hypot(so.a, so.b)
    if (lean > 1e-9) {
      const [x0, z0] = [so.pivot[0], so.pivot[2]]
      const ux = so.a / lean, uz = so.b / lean
      const e = (c[0] - x0 + height * (so.a + so.imp[0])) * ux + (c[2] - z0 + height * (so.b + so.imp[1])) * uz
      let edge = 0
      for (const sp of springs) edge = Math.max(edge, (sp.x - x0) * ux + (sp.z - z0) * uz + sp.hx * Math.abs(ux) + sp.hz * Math.abs(uz))
      if (e > edge || slopeTilt(so.a, so.b) > Math.PI / 3) out.status = 'toppled'
    }
  }

  const stepSoil = (o: ObjRT, dt: number) => {
    settleStructure(o)
    const so = o.soil!
    if (o.st.soil?.status === 'toppled') return
    if (!so.dirty && o.st.soil?.status !== 'yielding') return
    so.dirty = false
    settleSoil(o, dt)
    const st = o.st.soil!
    const e = so.emitted
    const changed = st.status !== e.status || ((time - e.t >= 0.5 || e.t === -Infinity) && (Math.abs(st.tilt - e.tilt) > 0.01 || Math.abs(st.settlement - e.s) > 0.002))
    if (changed) {
      so.emitted = { t: time, s: st.settlement, tilt: st.tilt, status: st.status }
      emit({ ...base(o), type: 'settle', settlement: st.settlement, tilt: st.tilt, direction: rotateVec(o.base.rot, st.direction), bearing: st.bearing, status: st.status })
    }
    if (st.status === 'toppled') topple(o)
  }

  /**
   * Ask for a collapse report. It is not computed right away: a blow can break several parts in one go (a column and the roof's supports, or a
   * column whose joint opens just before the column itself fractures), so the groups are examined once, after every loss of the operation.
   */
  const collapseCheck = (o: ObjRT, src?: string) => {
    if (!o.hasStructure || !o.parts.some((p) => p.anchored)) return
    if (!pendingCollapse.has(o)) pendingCollapse.set(o, src)
  }

  /** A wall of units laid in mortar (brick, block), not reinforced and not cast: it holds by bearing only. */
  const isLaidMasonry = (p: PartRT): boolean => !!p.spec.units && p.spec.units.mortar !== p.spec.material && !p.spec.reinforcement && !p.st.stripped

  /** A roof cover of brittle tiles (clay, concrete tiles: a material that shatters) laid loose on its battens: it comes apart as it falls, it never lands as one sheet. */
  const isTiledCover = (p: PartRT): boolean => p.spec.structure?.role === 'roof' && p.mat.fracture === 'shatter' && !p.spec.reinforcement && !p.spec.units

  /**
   * A wall of laid units (or a roof of loose tiles) that lost every support: mortar holds next to nothing in tension, so it does not fall as one sheet.
   * Every unit still in it comes down where it stands as bricks (tiles) and clumps of a few (`clumpUnits`), with the flakes of its plaster, and the part
   * is gone (`partLost`).
   */
  /**
   * Laid masonry that lost its support does not come down as a column of bricks standing on each other: without the mortar's bond it goes over, to one side of its
   * face, about its foot. Each unit leaves with the speed across the wall that a panel turning over about its base gives it at its height (`MASONRY_TOPPLE` of the
   * speed it has when it reaches the ground, sqrt(3 g / H) per metre up), so the top lands about a wall's height away and the bottom course stays at the foot.
   * A roof's tiles slide off the slope instead (left as they are).
   */
  /** A small unsigned hash of a name (FNV-1a). */
  function hashOf(name: string): number {
    let h = 0x811c9dc5
    for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 0x01000193)
    return h >>> 0
  }

  function toppled(o: ObjRT, p: PartRT, c: Vec3, pieces: Fragment[], tiles: boolean): Fragment[] {
    if (tiles || pieces.length === 0) return pieces
    const box = partWorldAabb(o, p)
    const height = box.max[1] - box.min[1]
    if (height < MASONRY_TOPPLE_MIN_HEIGHT) return pieces
    const local: Vec3 = [0, 0, 0]
    local[p.thin] = 1
    const across = vec.sub(toWorld(c, partXf(o, p).q, local), c)
    const flat = Math.hypot(across[0], across[2])
    if (flat < 0.5) return pieces
    // which side and how much each unit leans out come from the part's and the unit's names, not the world's random stream: the rest of the blast stays as it was
    const side = hashOf(p.spec.id) & 1 ? -1 : 1
    const nx = (side * across[0]) / flat, nz = (side * across[2]) / flat
    const spin = Math.sqrt((3 * GRAVITY) / height)
    const foot = box.min[1]
    return pieces.map((f) => {
      const up = Math.max(0, f.center[1] - foot)
      const k = MASONRY_TOPPLE * spin * up * (0.75 + 0.5 * ((hashOf(f.id) % 1000) / 1000))
      return { ...f, velocity: [f.velocity[0] + nx * k, f.velocity[1], f.velocity[2] + nz * k], angularVelocity: [f.angularVelocity[0] + nz * spin, f.angularVelocity[1], f.angularVelocity[2] - nx * spin] }
    })
  }

  const crumbleMasonry = (o: ObjRT, p: PartRT, src?: string) => {
    if (isLost(p)) return
    const [u, v] = planeAxes(p.thin)
    const grid = gridOf(p)
    const worn = p.rt.chips ?? {}
    const op = p.st.opening ? toLocal(p.pos, p.q, p.st.opening.center) : null
    const cells = grid.filter((cell, i) => laidAt(p, worn, i) && !(op && p.st.opening && Math.hypot(cell.center[u] - op[u], cell.center[v] - op[v]) <= p.st.opening.radius))
    const { c } = partXf(o, p)
    const tiles = isTiledCover(p)
    const pieces = toppled(o, p, c, cellFragments(o, p, clumpUnits(cells, p.thin, unitSpan(p), tiles ? TILE_CLUMPS : unitClumps), vec.add(c, [0, 1, 0]), null, MASONRY_CRUMBLE_SPEED, p.st.mass, 'm_', true), tiles)
    // a roof's part is the box around its slope: its tiles are thin plates, not posts as tall as the rise
    const fragments = cells.length === 0 ? [] : tiles
      ? pieces.map((f): Fragment => ({ ...f, shape: 'shard', size: f.size.map((x, k) => (k === p.thin ? Math.min(x, TILE_THICKNESS) : x)) as Vec3 }))
      : [...pieces, ...plasterFlakes(o, p, cells, vec.add(c, [0, 1, 0]), MASONRY_CRUMBLE_SPEED, 'mp_')]
    p.st.status = 'broken'
    p.st.hp = 0
    p.st.mass = 0
    emit({ ...base(o, src), type: 'fracture', part: p.spec.id, style: 'crumble', fragments, point: c })
    debris(o, p, p.mat.breakDebris, c, [0, 1, 0], clamp(Math.round(Math.cbrt(partVolume(p.spec.shape)) * 30), 3, 20), 2, src)
    setStage(o, p, 3, {}, src)
    partLost(o, p, src)
  }

  /** Report the groups of remaining structural parts that lost every anchor (each part is reported once). */
  const flushCollapse = () => {
    for (const [o, src] of [...pendingCollapse]) {
      pendingCollapse.delete(o)
      if (!objects.has(o.id) || objects.get(o.id) !== o) continue
      settleStructure(o)
      const crumbling: PartRT[] = []
      for (const g of [...o.st.groups]) {
        const ps = g.map((id) => o.byId.get(id)!).filter((p) => !isLost(p) && !o.collapsed.has(p.spec.id))
        if (ps.length === 0 || g.some((id) => o.byId.get(id)!.anchored) || !ps.some((p) => p.structural)) continue
        // laid masonry has no tensile strength to fall as a slab: what lost its support comes down as bricks and clumps of a few, not a rigid sheet
        const whole = ps.filter((p) => !isLaidMasonry(p) && !isTiledCover(p))
        crumbling.push(...ps.filter((p) => isLaidMasonry(p) || isTiledCover(p)))
        for (const p of whole) {
          o.collapsed.add(p.spec.id)
          p.st.status = 'collapsed'
          markHostedDirty(o, p.spec.id)
          setStage(o, p, 3, {}, src)
        }
        if (whole.length > 0) emit({ ...base(o, src), type: 'collapse', parts: whole.map((p) => p.spec.id), mass: whole.reduce((sum, p) => sum + p.st.mass, 0) })
      }
      for (const p of crumbling) crumbleMasonry(o, p, src)
    }
  }

  // -------------------------------------------------------------------------------------------------------------------------------------------
  // Ground taken away under a building (`groundLoss`): the footing settles and cracks the masonry over it, a ground beam bridges the void, or the
  // part loses its support and what has no other load path falls
  // -------------------------------------------------------------------------------------------------------------------------------------------

  const groundCfg = resolveGroundLoss(options.groundLoss)
  const pendingLosses: GroundLoss[] = []

  /** The parts of `o` that bear on the ground, with the depth each bears at under the top of its terrain (the surface). */
  const bearersOf = (o: ObjRT): Bearer[] => {
    const terrain = new Set<number>()
    o.parts.forEach((p, i) => {
      if (isTerrain(p) && !isLost(p)) terrain.add(i)
    })
    const tops = [...terrain].map((i) => aabbOf(o.parts[i].spec.shape, o.parts[i].pos, o.parts[i].q).max[1])
    const out: Bearer[] = []
    o.parts.forEach((p, i) => {
      if (terrain.has(i) || isLost(p) || o.collapsed.has(p.spec.id) || p.spec.structure?.pile) return
      const ground = (o.byPart.get(p.spec.id) ?? []).filter((j) => !j.st.open && terrain.has(restsOn(o, j, i)))
      if (!p.anchored && ground.length === 0) return
      const bottom = aabbOf(p.spec.shape, p.pos, p.q).min[1]
      const depth = Math.max(0, (tops.length ? Math.max(...tops) : bottom) - bottom)
      // a wall or a pillar on the terrain bears on a footing under it; a ground beam, a slab or a paving stone bears where it is
      const footed = p.spec.structure?.role === 'wall' || p.spec.structure?.role === 'column'
      const box = aabbOf(p.spec.shape, p.pos, p.q)
      const height = box.max[1] - box.min[1]
      const surface = tops.length ? Math.max(...tops) : box.max[1]
      const head = Math.max(0, surface - box.max[1])
      const slender = p.spec.structure?.role === 'foundation' && height >= SHAFT_SLENDERNESS * Math.max(box.max[0] - box.min[0], box.max[2] - box.min[2])
      const shaft = slender && depth > head ? { length: depth - head, head } : undefined
      out.push({ p, i, ground, embed: footed ? Math.max(depth, groundCfg.footingDepth) : depth, ...(shaft ? { shaft } : {}) })
    })
    return out
  }

  /** The loss reaches under the part: its footprint is within the bowl and the slope its bearing zone spreads at. */
  const nearLoss = (o: ObjRT, p: PartRT, loss: GroundLoss): boolean => {
    const box = partWorldAabb(o, p)
    const dx = Math.max(box.min[0] - loss.x, 0, loss.x - box.max[0])
    const dz = Math.max(box.min[2] - loss.z, 0, loss.z - box.max[2])
    return Math.hypot(dx, dz) < loss.radius + loss.depth * groundCfg.spread
  }

  /** What the loss took from under the bearer, slice by slice along its long axis. */
  const footprintOf = (o: ObjRT, b: Bearer, loss: GroundLoss): Footprint => {
    const box = aabbOf(b.p.spec.shape, b.p.pos, b.p.q)
    if (b.shaft) {
      // a buried shaft is held along its length: what the bowl leaves of it in the ground decides, not what is under its tip (`shaftHolds`)
      const axis: Vec3 = toWorld(o.st.position, o.st.rotation, [(box.min[0] + box.max[0]) / 2, box.min[1], (box.min[2] + box.max[2]) / 2])
      const left = shaftEmbedmentAfter(loss, Math.hypot(axis[0] - loss.x, axis[2] - loss.z), b.embed, b.shaft.head)
      const gone = shaftHolds(left, b.shaft.length, soilCfg.pileSafety) ? 0 : 1
      return { long: 0, step: box.max[0] - box.min[0], slices: [{ void: gone === 1, drop: 0, cut: b.shaft.length - left }], voidBox: null, share: gone, drop: 0, deepest: axis }
    }
    const long = box.max[0] - box.min[0] >= box.max[2] - box.min[2] ? 0 : 2
    const across = long === 0 ? 2 : 0
    const n = clamp(Math.ceil((box.max[long] - box.min[long]) / FOOTPRINT_STEP), 1, FOOTPRINT_MAX_SAMPLES)
    const m = clamp(Math.ceil((box.max[across] - box.min[across]) / FOOTPRINT_STEP), 1, FOOTPRINT_MAX_SAMPLES)
    const step = (box.max[long] - box.min[long]) / n
    const slices: Footprint['slices'] = []
    let voids = 0
    let sum = 0
    let worst = -1
    let deepest: Vec3 = toWorld(o.st.position, o.st.rotation, [(box.min[0] + box.max[0]) / 2, box.min[1], (box.min[2] + box.max[2]) / 2])
    let voidBox: Footprint['voidBox'] = null
    for (let k = 0; k < n; k++) {
      let open = 0
      let drop = 0
      let cutSum = 0
      for (let c = 0; c < m; c++) {
        const local: Vec3 = [0, box.min[1], 0]
        local[long] = box.min[long] + (k + 0.5) * step
        local[across] = box.min[across] + ((c + 0.5) * (box.max[across] - box.min[across])) / m
        const world = toWorld(o.st.position, o.st.rotation, local)
        const cut = undercutAt(loss, Math.hypot(world[0] - loss.x, world[2] - loss.z), b.embed, groundCfg.spread)
        if (cut >= groundCfg.voidDepth) {
          open++
          const along = local[long] - box.min[long]
          const side = local[across] - box.min[across]
          voidBox ??= { long: [along, along], across: [side, side] }
          voidBox.long = [Math.min(voidBox.long[0], along - step / 2), Math.max(voidBox.long[1], along + step / 2)]
          voidBox.across = [Math.min(voidBox.across[0], side), Math.max(voidBox.across[1], side)]
        }
        drop += Math.min(cut, groundCfg.maxSettlement)
        cutSum += cut
        if (cut > worst) {
          worst = cut
          deepest = world
        }
      }
      voids += open
      sum += drop
      slices.push({ void: open * 2 > m, drop: drop / m, cut: cutSum / m })
    }
    return { long, step, slices, voidBox, share: voids / (n * m), drop: sum / (n * m), deepest }
  }

  /** The section of a bearer that bends over a void, with its characteristic moments (a concrete ground beam always has its bars, even when the spec draws none). */
  const sectionOfBearer = (p: PartRT) => {
    if (p.spec.shape.kind !== 'box' || !p.mat.strength?.tensileMPa) return null
    const g = bendGeometry(p.spec)
    if (g.gravity < 0) return null
    const footing = p.spec.structure?.role === 'foundation' && g.member && !isReinforced(p.spec)
    const spec: PartSpec = footing ? { ...p.spec, structure: { ...p.spec.structure!, rebar: { ratio: groundCfg.beamRebarRatio } } } : p.spec
    const section = { b: sectionWidth(g, g.gravity), h: g.dims[g.gravity] }
    const steel = tensionSteel(spec, g.dims, section, flexure)
    const m = sectionMoments(p.mat, section, steel, flexure)
    return { g, section, steel, m, resists: p.st.cracked ? m.steel : m.ultimate }
  }

  /** Where pillars still on their own footing stand along a ground beam (metres from its start along `fp.long`): cast with it, they hold it. */
  const pillarsUnder = (o: ObjRT, b: Bearer, fp: Footprint, standing: ReadonlySet<number>): number[] => {
    const box = aabbOf(b.p.spec.shape, b.p.pos, b.p.q)
    const across = fp.long === 0 ? 2 : 0
    const out: number[] = []
    for (const i of standing) {
      const q = o.parts[i]!
      if (q.spec.structure?.role !== 'column') continue
      const c = aabbOf(q.spec.shape, q.pos, q.q)
      const overlaps = c.max[across] > box.min[across] && c.min[across] < box.max[across] && c.max[fp.long] > box.min[fp.long] && c.min[fp.long] < box.max[fp.long]
      if (overlaps && Math.abs(c.min[1] - box.max[1]) < PILLAR_SEAT) out.push((c.min[fp.long] + c.max[fp.long]) / 2 - box.min[fp.long])
    }
    return out
  }

  /** Whether the beam goes on, past its start and past its end, as another ground beam still on the ground in line with it (cast together). */
  const continuationOf = (o: ObjRT, b: Bearer, fp: Footprint, standing: ReadonlySet<number>): [boolean, boolean] => {
    const box = aabbOf(b.p.spec.shape, b.p.pos, b.p.q)
    const across = fp.long === 0 ? 2 : 0
    const ends: [boolean, boolean] = [false, false]
    for (const i of standing) {
      const q = o.parts[i]!
      if (i === b.i || q.spec.structure?.role !== 'foundation' || isTerrain(q)) continue
      const c = aabbOf(q.spec.shape, q.pos, q.q)
      const inLine = Math.abs((c.min[across] + c.max[across]) / 2 - (box.min[across] + box.max[across]) / 2) < PILLAR_SEAT && c.max[1] > box.min[1] && c.min[1] < box.max[1]
      if (!inLine) continue
      if (Math.abs(c.max[fp.long] - box.min[fp.long]) < PILLAR_SEAT) ends[0] = true
      if (Math.abs(c.min[fp.long] - box.max[fp.long]) < PILLAR_SEAT) ends[1] = true
    }
    return ends
  }

  /** What a bearer does over the voids under it: settles, bridges them, breaks over one of them (`opened`), or loses its support. */
  type Bearing = {
    status: 'settled' | 'bridged' | 'opened' | 'unsupported'
    failed: Array<VoidRun & { free?: 'start' | 'end' }>
    cracks: Array<{ at: number; top: boolean }>
    /** A slab that broke over a hole: the disc (object-local centre, radius) that falls out of it. */
    hole?: { center: Vec3; radius: number }
  }

  /**
   * A ground beam over voids (`judgeBeam`): every void, the ground between them taking the reactions, the pillars cast with it. Over a void it bridges
   * it goes down only as far as it sags (`5 w L⁴ / 384 EI`, `w c⁴ / 8 EI` for a cantilever, cracked stiffness once cracked); a span it cannot bridge
   * breaks at the edges of the void and that stretch goes down into the hole (`opened`); a cantilever it cannot hold tips it in (`unsupported`).
   */
  const bearBeam = (o: ObjRT, b: Bearer, fp: Footprint, standing: ReadonlySet<number>, sec: NonNullable<ReturnType<typeof sectionOfBearer>>): Bearing => {
    const length = fp.slices.length * fp.step
    const load = lineLoad(sec.g, b.p.st.load ?? b.p.st.mass)
    const verdict = judgeBeam(fp.slices.map((slice) => slice.void), fp.step, {
      length, depth: sec.section.h, load, resists: sec.resists, cracking: sec.m.cracking, spanDepth: groundCfg.bridgeSpanDepth,
      soilSafety: soilCfg.safety, pillars: pillarsUnder(o, b, fp, standing), loadFactor: structureSafety, continuous: continuationOf(o, b, fp, standing),
    })
    if (verdict.runs.length === 0) return { status: fp.share <= 1 - 1 / soilCfg.safety ? 'settled' : 'unsupported', failed: [], cracks: [] }
    if (verdict.tips) return { status: 'unsupported', failed: [], cracks: [] }
    const cracks: Bearing['cracks'] = []
    const failed: VoidRun[] = []
    const EI = ((b.p.mat.strength!.elasticGPa ?? 0) * 1e9 * sec.section.b * sec.section.h ** 3) / 12
    for (const run of verdict.runs) {
      const k0 = Math.round(run.start / fp.step)
      const k1 = Math.round(run.end / fp.step)
      if (!run.holds) {
        // it breaks where the ground stops on each side, and the stretch between hangs into the hole
        const free = run.kind !== 'cantilever' ? undefined : run.start <= 1e-9 ? 'start' : 'end'
        failed.push({ start: run.start, end: run.end, ...(free ? { free } : {}) })
        if (free !== 'start') cracks.push({ at: run.start, top: true })
        if (free !== 'end') cracks.push({ at: run.end, top: true })
        for (let k = k0; k < k1; k++) fp.slices[k]!.drop = Math.min(fp.slices[k]!.cut, run.span / 2)
        continue
      }
      if (run.cracks) cracks.push(run.kind === 'cantilever' ? { at: run.start <= 1e-9 ? run.end : run.start, top: true } : { at: (run.start + run.end) / 2, top: false })
      const stiffness = EI * (run.cracks || b.p.st.cracked ? CRACKED_STIFFNESS : 1)
      const sag = stiffness > 0 ? (load * run.span ** 4) / (run.kind === 'cantilever' ? 8 * stiffness : (384 / 5) * stiffness) : groundCfg.maxSettlement
      for (let k = k0; k < k1; k++) fp.slices[k]!.drop = Math.min(fp.slices[k]!.drop, sag)
    }
    return { status: failed.length ? 'opened' : 'bridged', failed, cracks }
  }

  /** Parts that stand on `p` and are over the void box of its footprint (`fp`): their weight and the side of their footprint. */
  const standingOver = (o: ObjRT, b: Bearer, fp: Footprint): Array<{ q: PartRT; j: JointRT }> => {
    const box = aabbOf(b.p.spec.shape, b.p.pos, b.p.q)
    const vb = fp.voidBox
    if (!vb) return []
    const across = fp.long === 0 ? 2 : 0
    const out: Array<{ q: PartRT; j: JointRT }> = []
    for (const j of o.byPart.get(b.p.spec.id) ?? []) {
      const k = j.ia === b.i ? j.ib : j.ia
      if (j.st.open || restsOn(o, j, k) !== b.i) continue
      const q = o.parts[k]!
      const c = aabbOf(q.spec.shape, q.pos, q.q)
      const along = (c.min[fp.long] + c.max[fp.long]) / 2 - box.min[fp.long]
      const side = (c.min[across] + c.max[across]) / 2 - box.min[across]
      if (along >= vb.long[0] && along <= vb.long[1] && side >= vb.across[0] && side <= vb.across[1]) out.push({ q, j })
    }
    return out
  }

  /** A slab on grade over a hole (`judgePlate`): it spans it, or breaks over it and what stood over the hole loses its support there (`opened`). */
  const bearPlate = (o: ObjRT, b: Bearer, fp: Footprint, sec: NonNullable<ReturnType<typeof sectionOfBearer>>): Bearing => {
    const vb = fp.voidBox
    if (!vb) return { status: 'settled', failed: [], cracks: [] }
    const across = Math.max(vb.long[1] - vb.long[0], vb.across[1] - vb.across[0])
    const over = standingOver(o, b, fp)
    const verdict = judgePlate({
      across, load: lineLoad(sec.g, b.p.st.mass), resists: sec.resists, cracking: sec.m.cracking, effectiveDepth: sec.steel.d,
      punching: PUNCHING_SHARE * (b.p.mat.strength!.tensileMPa ?? 0) * 1e6, loadFactor: structureSafety,
      points: over.map(({ q }) => {
        const c = aabbOf(q.spec.shape, q.pos, q.q)
        return { weight: (q.st.load ?? q.st.mass) * GRAVITY, side: Math.min(c.max[0] - c.min[0], c.max[2] - c.min[2]) }
      }),
    })
    // a slab that lost most of its ground goes whatever it spans
    if (fp.share > 1 - 1 / soilCfg.safety) return { status: 'unsupported', failed: [], cracks: [] }
    const cracks = verdict.cracks || !verdict.holds ? [{ at: vb.long[0], top: true }, { at: vb.long[1], top: true }] : []
    if (verdict.holds) return { status: 'bridged', failed: [], cracks }
    // the disc over the hole breaks out of the slab; one as wide as the slab leaves nothing to hold
    const box = aabbOf(b.p.spec.shape, b.p.pos, b.p.q)
    const crossing = fp.long === 0 ? 2 : 0
    const center: Vec3 = [(box.min[0] + box.max[0]) / 2, (box.min[1] + box.max[1]) / 2, (box.min[2] + box.max[2]) / 2]
    center[fp.long] = box.min[fp.long] + (vb.long[0] + vb.long[1]) / 2
    center[crossing] = box.min[crossing] + (vb.across[0] + vb.across[1]) / 2
    const radius = Math.max(vb.long[1] - vb.long[0], vb.across[1] - vb.across[0]) / 2
    if (2 * radius >= Math.min(box.max[0] - box.min[0], box.max[2] - box.min[2])) return { status: 'unsupported', failed: [], cracks: [] }
    return { status: 'opened', failed: [{ start: vb.long[0], end: vb.long[1] }], cracks, hole: { center, radius } }
  }

  /** How the bearer takes the loss (see `Bearing`). */
  const bearLoss = (o: ObjRT, b: Bearer, fp: Footprint, standing: ReadonlySet<number>): Bearing => {
    if (b.shaft) return { status: fp.share > 0 ? 'unsupported' : 'settled', failed: [], cracks: [] }
    const sec = sectionOfBearer(b.p)
    if (sec?.g.member) return bearBeam(o, b, fp, standing, sec)
    if (sec && fp.voidBox) return bearPlate(o, b, fp, sec)
    // what is left of the footprint carries the part while its pressure stays under what the soil gives way at (the footing's safety factor)
    return { status: fp.share <= 1 - 1 / soilCfg.safety ? 'settled' : 'unsupported', failed: [], cracks: [] }
  }

  /** The cracks of a bearer that bends or breaks over a void: on the tension face (on top at the edge of the ground, under the middle of a span). */
  const crackBearer = (o: ObjRT, b: Bearer, fp: Footprint, bearing: Bearing, src?: string) => {
    if (bearing.cracks.length === 0) return
    b.p.st.cracked = true
    const box = aabbOf(b.p.spec.shape, b.p.pos, b.p.q)
    for (const crack of bearing.cracks) {
      const local: Vec3 = [(box.min[0] + box.max[0]) / 2, crack.top ? box.max[1] : box.min[1], (box.min[2] + box.max[2]) / 2]
      local[fp.long] = box.min[fp.long] + crack.at
      addCrack(o, b.p, toWorld(o.st.position, o.st.rotation, local), rotateVec(o.st.rotation, [0, crack.top ? 1 : -1, 0]), box.max[1] - box.min[1], src)
    }
  }

  /**
   * A bearer broke over a void: what rests on it only over that stretch loses its support there (it falls); a masonry wall that runs past both edges
   * arches over the hole, and the units under the arch (a triangle at 60 degrees on the span) fall out of it.
   */
  const openOver = (o: ObjRT, b: Bearer, fp: Footprint, failed: Bearing['failed'], opened: JointRT[], src?: string): boolean => {
    const box = aabbOf(b.p.spec.shape, b.p.pos, b.p.q)
    let lost = false
    for (const j of o.byPart.get(b.p.spec.id) ?? []) {
      const k = j.ia === b.i ? j.ib : j.ia
      if (j.st.open || restsOn(o, j, k) !== b.i) continue
      const q = o.parts[k]!
      if (isLost(q)) continue
      const c = aabbOf(q.spec.shape, q.pos, q.q)
      const from = c.min[fp.long] - box.min[fp.long]
      const to = c.max[fp.long] - box.min[fp.long]
      const run = failed.find((r) => to > r.start && from < r.end)
      if (!run) continue
      if (from >= run.start - fp.step && to <= run.end + fp.step) {
        j.st.open = true
        j.st.hp = 0
        j.st.openedBy = 'break'
        opened.push(j)
        lost = true
        continue
      }
      if (isSlender(q.spec, q.mat) && archOver(o, q, fp.long, [box.min[fp.long] + run.start, box.min[fp.long] + run.end], run.free, opened, src)) lost = true
    }
    return lost
  }

  /**
   * The units of a wall under the relieving arch over a span (object-local, along `axis`): the triangle at 60 degrees on it falls out. Over an overhang
   * that broke off (`free` end) there is no arch: the wedge from the root of the overhang up at 60 degrees toward the free end falls.
   */
  const archOver = (o: ObjRT, q: PartRT, axis: number, span: [number, number], free: 'start' | 'end' | undefined, opened: JointRT[], src?: string): boolean => {
    const grid = gridOf(q)
    const worn = (q.rt.chips ??= {})
    const bottom = aabbOf(q.spec.shape, q.pos, q.q).min[1]
    const half = (span[1] - span[0]) / 2
    const middle = (span[0] + span[1]) / 2
    const out: number[] = []
    grid.forEach((cell, i) => {
      if (worn[i] === -1) return
      const at = toWorld(q.pos, q.q, cell.center)
      const height = at[1] - bottom
      const reach = height / Math.tan(ARCH_ANGLE)
      const under = free === 'start' ? at[axis] <= span[1] - reach : free === 'end' ? at[axis] >= span[0] + reach : Math.abs(at[axis] - middle) <= half - reach
      if (under) out.push(i)
    })
    if (out.length === 0) return false
    const centre: Vec3 = [0, bottom, 0]
    centre[axis] = middle
    const other = axis === 0 ? 2 : 0
    centre[other] = q.pos[other]
    knockOutUnits(o, q, toWorld(o.st.position, o.st.rotation, centre), 0, out, src)
    // an arch needs a rise of (span / 2) tan 60 within the wall; past its height the wall opens to the top, and what rests on it spans the opening
    const height = aabbOf(q.spec.shape, q.pos, q.q).max[1] - bottom
    const corbel = height / Math.tan(ARCH_ANGLE)
    const opening: [number, number] = free === 'start' ? [span[0], span[1] - corbel] : free === 'end' ? [span[0] + corbel, span[1]] : [span[0] + corbel, span[1] - corbel]
    return opening[1] > opening[0] && spanOpening(o, q, axis, opening, !!free, opened, src)
  }

  /**
   * What rests on a wall that opened to its top over a void (the bond beam, a slab) spans the opening between the masonry left on each side (or reaches
   * over it from one side, where the wall broke off at a free end): `w L² / 8` (`w L² / 2`) within the characteristic moment of its section and `L` within
   * `bridgeSpanDepth` depths (half for an overhang). A beam that does not hold breaks over the opening only (`breakOver`) and keeps bearing on the pillars
   * and the masonry left; a slab that rests on the wall alone comes down. Returns whether something lost its support.
   */
  const spanOpening = (o: ObjRT, q: PartRT, axis: number, opening: [number, number], overhang: boolean, opened: JointRT[], src?: string): boolean => {
    const qi = o.idx.get(q.spec.id)!
    const length = opening[1] - opening[0]
    let lost = false
    for (const j of [...(o.byPart.get(q.spec.id) ?? [])]) {
      // a slab that dropped at the turn before changed what the next one carries
      settleStructure(o)
      const ri = j.ia === qi ? j.ib : j.ia
      const r = o.parts[ri]!
      if (j.st.open || isLost(r) || restsOn(o, j, ri) !== qi || !r.structural) continue
      const sec = sectionOfBearer(r)
      // a slab that also rests on other walls and pillars carries over the gap to them (the structure is solved again); a beam along the wall bridges it
      if (sec && !sec.g.member && !restsOnlyOn(o, ri, qi)) continue
      const load = sec ? lineLoad(sec.g, r.st.load ?? r.st.mass) : 0
      const moment = ((load * length * length) / (overhang ? 2 : 8)) * structureSafety
      const reach = (overhang ? 0.5 : 1) * groundCfg.bridgeSpanDepth * (sec?.section.h ?? 0)
      if (sec && length <= reach && moment <= sec.resists) {
        if (moment > sec.m.cracking && !r.st.cracked) {
          r.st.cracked = true
          addCrack(o, r, partXf(o, r).c, rotateVec(o.st.rotation, [0, -1, 0]), sec.section.h, src)
        }
        continue
      }
      if (sec?.g.member) {
        if (breakOver(o, r, axis, opening, opened, src)) lost = true
        continue
      }
      hingeDrop(o, r, src)
      lost = true
    }
    return lost
  }

  /**
   * A beam breaks over a stretch (object-local, along `axis`): hinges at its two edges, the stretch between them comes down into the opening (drawn
   * through its settlement), and it no longer bears there (`PartRuntime.broken`); it keeps bearing on its supports outside it. What rests on it only
   * over the stretch loses its support; a slab that spans the stretch from the rest of its supports (`q L² / 8` on a metre strip within its
   * characteristic moment) stays, one that cannot lets go of the beam and stands or falls on what it has left (`standsOver`).
   */
  const breakOver = (o: ObjRT, r: PartRT, axis: number, stretch: [number, number], opened: JointRT[], src?: string): boolean => {
    const ri = o.idx.get(r.spec.id)!
    ;(r.rt.broken ??= []).push([axis, stretch[0], stretch[1]])
    r.st.cracked = true
    const box = aabbOf(r.spec.shape, r.pos, r.q)
    for (const edge of stretch) {
      const at: Vec3 = [(box.min[0] + box.max[0]) / 2, box.max[1], (box.min[2] + box.max[2]) / 2]
      at[axis] = edge
      addCrack(o, r, toWorld(o.st.position, o.st.rotation, at), rotateVec(o.st.rotation, [0, 1, 0]), box.max[1] - box.min[1], src)
    }
    // the broken stretch hangs from its hinges, a V that cannot go below the floor
    const from: Vec3 = [(box.min[0] + box.max[0]) / 2, box.min[1], (box.min[2] + box.max[2]) / 2]
    const to: Vec3 = [from[0], from[1], from[2]]
    from[axis] = box.min[axis]
    to[axis] = box.max[axis]
    const count = SETTLEMENT_POINTS
    const drop = Array.from({ length: count }, (_, k) => {
      const x = box.min[axis] + ((box.max[axis] - box.min[axis]) * k) / (count - 1)
      return x <= stretch[0] || x >= stretch[1] ? 0 : Math.min(x - stretch[0], stretch[1] - x, Math.max(0, box.min[1]))
    })
    r.st.settlement = mergeSettlement(r.st.settlement, { from, to, drop })
    r.st.subsidence = Math.max(r.st.subsidence ?? 0, drop.reduce((sum, v) => sum + v, 0) / count)
    const middle: Vec3 = [from[0], from[1], from[2]]
    middle[axis] = (stretch[0] + stretch[1]) / 2
    emit({ ...base(o, src), type: 'subside', part: r.spec.id, drop: r.st.subsidence, share: (stretch[1] - stretch[0]) / Math.max(1e-6, box.max[axis] - box.min[axis]), point: toWorld(o.st.position, o.st.rotation, middle), status: 'opened' })
    let lost = false
    for (const j of [...(o.byPart.get(r.spec.id) ?? [])]) {
      settleStructure(o)
      const ki = j.ia === ri ? j.ib : j.ia
      const k = o.parts[ki]!
      if (j.st.open || isLost(k) || restsOn(o, j, ki) !== ri) continue
      const c = aabbOf(k.spec.shape, k.pos, k.q)
      const within = c.min[axis] >= stretch[0] - SUPPORT_TOLERANCE && c.max[axis] <= stretch[1] + SUPPORT_TOLERANCE
      const sec = within ? null : sectionOfBearer(k)
      const plate = sec && !sec.g.member
      const length = stretch[1] - stretch[0]
      const spans = plate && ((lineLoad(sec.g, k.st.load ?? k.st.mass) * length * length) / 8) * structureSafety <= sec.resists
      if (!within && (!plate || spans)) continue
      j.st.open = true
      j.st.hp = 0
      j.st.openedBy = 'break'
      opened.push(j)
      lost = true
    }
    return lost
  }

  /**
   * A slab that broke over a hole: the disc over it comes out (as fragments that fall into the hole) and leaves an opening raycasts, shots and what
   * stands on the slab pass through (`PartState.opening`), as a breach does in a wall.
   */
  const breakOut = (o: ObjRT, p: PartRT, hole: { center: Vec3; radius: number }, src?: string) => {
    if (p.st.opening) return
    const lc = toLocal(p.pos, p.q, hole.center)
    lc[p.thin] = 0
    const worldCenter = toWorld(o.st.position, o.st.rotation, toWorld(p.pos, p.q, lc))
    const [u, v] = planeAxes(p.thin)
    const worn = p.rt.chips
    const cells = cellsWithin(gridOf(p).filter((_, i) => laidAt(p, worn, i)), p.thin, lc, hole.radius)
    const removed = Math.min(p.st.mass, (p.st.mass * Math.PI * hole.radius * hole.radius) / (p.dims[u] * p.dims[v]))
    const fragments = cellFragments(o, p, cells, worldCenter, [0, -1, 0], 0.5, removed, 'g')
    p.st.mass = Math.max(0, p.st.mass - removed)
    p.rt.removed = (p.rt.removed ?? 0) + removed
    p.st.opening = { center: objLocal(o, worldCenter), radius: hole.radius }
    markHostedDirty(o, p.spec.id)
    markDamaged(p)
    if (p.staged) {
      setStage(o, p, 1, {}, src)
      setStage(o, p, 2, { opening: { center: worldCenter, radius: hole.radius }, fragments }, src)
    } else emit({ ...base(o, src), type: 'stage', part: p.spec.id, stage: 2, opening: { center: worldCenter, radius: hole.radius }, fragments })
    debris(o, p, p.mat.breakDebris, worldCenter, [0, 1, 0], 14, 2, src)
    if (p.spec.reinforcement) exposeRebar(o, p, src)
    dropOverOpening(o, p, src)
  }

  /**
   * Masonry over a footing that settled unevenly: past `crackDistortion` it cracks (more the larger the distortion), past `damageDistortion` it is
   * damaged. The cracks are the stair-step ones of differential settlement: through the mortar joints, one unit at a time, at about 45 degrees, climbing
   * toward the side that went down (`toward`, object-local horizontal), as wide as the distortion opens them.
   */
  const distort = (o: ObjRT, q: PartRT, beta: number, at: Vec3, toward: Vec3, src?: string) => {
    const prior = q.rt.distortion ?? 0
    // a load-bearing wall (confined masonry) cracks at a smaller distortion than an infill panel of a frame
    const bearing = q.spec.structure?.role === 'wall'
    const crackAt = bearing ? groundCfg.bearingCrackDistortion : groundCfg.crackDistortion
    const damageAt = bearing ? groundCfg.bearingDamageDistortion : groundCfg.damageDistortion
    if (beta < crackAt || beta <= prior * DISTORTION_GROWTH) return
    q.rt.distortion = beta
    const box = aabbOf(q.spec.shape, q.pos, q.q)
    const height = box.max[1] - box.min[1]
    // one crack at the limit, one more each time the distortion doubles
    const cracks = (d: number) => (d < crackAt ? 0 : Math.min(MAX_SETTLEMENT_CRACKS, 1 + Math.floor(Math.log2(d / crackAt))))
    const count = Math.max(1, cracks(beta) - cracks(prior))
    const axis: Vec3 = [0, 0, 0]
    axis[q.thin] = 1
    const normal = rotateVec(quat.mul(o.st.rotation, q.q), axis)
    const length = Math.min(height * 0.6, SETTLEMENT_CRACK_LENGTH * Math.sqrt(beta / crackAt))
    const units = q.spec.units?.size
    const step: [number, number] = units ? [Math.max(units[0], units[2]), units[1]] : [BRICK_STEP[0], BRICK_STEP[1]]
    const reach = Math.hypot(toward[0], toward[2]) || 1
    const along = vec.normalize([toward[0] / reach, 1, toward[2] / reach])
    const width = clamp(beta * SETTLEMENT_CRACK_OPENING, MIN_CRACK_WIDTH, MAX_CRACK_WIDTH)
    const through = q.dims[q.thin]
    for (let c = 0; c < count; c++) {
      // the next crack starts a little further from the settled side and a course or two higher, over the skirting
      const back = c * SETTLEMENT_CRACK_SPACING
      const local: Vec3 = [clamp(at[0] - (toward[0] / reach) * back, box.min[0], box.max[0]), box.min[1] + height * (0.2 + 0.12 * c), clamp(at[2] - (toward[2] / reach) * back, box.min[2], box.max[2])]
      // on the face: the crack goes through the wall and shows on both faces (`through`)
      const face = toLocal(q.pos, q.q, local)
      face[q.thin] = through / 2
      addCrack(o, q, toWorld(o.st.position, o.st.rotation, toWorld(q.pos, q.q, face)), normal, length, src, { along, step, width, through })
    }
    if (beta >= damageAt && prior < damageAt) {
      q.st.hp = Math.max(1, q.st.hp - q.st.maxHp * groundCfg.distortionDamage)
      markDamaged(q)
    }
  }

  /** The brittle parts over a bearer that settled: what rests on it takes the distortion of its profile, what is joined beside it the step it went down. */
  const crackOver = (o: ObjRT, b: Bearer, fp: Footprint, src?: string) => {
    const box = aabbOf(b.p.spec.shape, b.p.pos, b.p.q)
    const drops = fp.slices.map((slice) => slice.drop)
    for (const j of o.byPart.get(b.p.spec.id) ?? []) {
      if (j.st.open) continue
      const qi = j.ia === b.i ? j.ib : j.ia
      const q = o.parts[qi]
      if (isLost(q) || isTerrain(q) || o.collapsed.has(q.spec.id) || !isSlender(q.spec, q.mat)) continue
      if (restsOn(o, j, qi) !== b.i) {
        // joined beside the part that went down (a wall against its pillar): it climbs toward that part
        const side: Vec3 = [j.pos[0] - q.pos[0], 0, j.pos[2] - q.pos[2]]
        // what it went down more than the wall did where they meet
        const own = q.st.settlement ? settlementAt(q.st.settlement, j.pos) : 0
        // the crack opens in the panel next to the pillar, not behind it, and climbs toward it
        const reach = Math.hypot(side[0], side[2]) || 1
        const from: Vec3 = [j.pos[0] - (side[0] / reach) * BESIDE_CRACK_OFFSET, j.pos[1], j.pos[2] - (side[2] / reach) * BESIDE_CRACK_OFFSET]
        distort(o, q, Math.abs((b.p.st.subsidence ?? 0) - own) / DISTORTION_BASE, from, side, src)
        continue
      }
      const over = aabbOf(q.spec.shape, q.pos, q.q)
      const k0 = clamp(Math.floor((over.min[fp.long] - box.min[fp.long]) / fp.step), 0, drops.length - 1)
      const k1 = clamp(Math.ceil((over.max[fp.long] - box.min[fp.long]) / fp.step), k0 + 1, drops.length)
      const { value, at, down } = distortionOf(relativeToChord(drops.slice(k0, k1)), fp.step)
      const point: Vec3 = [(over.min[0] + over.max[0]) / 2, over.min[1], (over.min[2] + over.max[2]) / 2]
      point[fp.long] = box.min[fp.long] + (k0 + at + 0.5) * fp.step
      const toward: Vec3 = [0, 0, 0]
      toward[fp.long] = down
      distort(o, q, value, point, toward, src)
    }
  }

  /**
   * The profile the bearer went down along, and the same profile on what follows it: what rests on it, and what hangs on
   * those without bearing (a window in the wall, a baseboard), so the wall goes down with its ground beam and the window with its wall.
   */
  const settle = (o: ObjRT, b: Bearer, fp: Footprint) => {
    const box = aabbOf(b.p.spec.shape, b.p.pos, b.p.q)
    const from: Vec3 = [(box.min[0] + box.max[0]) / 2, box.min[1], (box.min[2] + box.max[2]) / 2]
    const to: Vec3 = [from[0], from[1], from[2]]
    from[fp.long] = box.min[fp.long]
    to[fp.long] = box.max[fp.long]
    const line: PartSettlement = { from, to, drop: settlementProfile(fp.slices.map((slice) => slice.drop), fp.step) }
    // what stands on it follows the ground's slump, not a stretch of beam that broke into the hole (the wall arches over that)
    const follows: PartSettlement = { from, to, drop: line.drop.map((v) => Math.min(v, groundCfg.maxSettlement)) }
    const moved = new Set<number>([b.i])
    let ring = [b.i]
    for (let depth = 0; depth <= SETTLEMENT_FOLLOW_DEPTH && ring.length; depth++) {
      const next: number[] = []
      for (const i of ring) {
        const p = o.parts[i]!
        p.st.settlement = mergeSettlement(p.st.settlement, i === b.i ? line : follows)
        if (i !== b.i) p.st.subsidence = Math.max(p.st.subsidence ?? 0, settlementAt(p.st.settlement, p.pos))
        for (const j of o.byPart.get(p.spec.id) ?? []) {
          const k = j.ia === i ? j.ib : j.ia
          const q = o.parts[k]!
          if (j.st.open || moved.has(k) || isLost(q) || isTerrain(q) || q.anchored) continue
          // the structure resting on the bearer alone follows it (the wall on its ground beam); past that only what hangs without bearing (a window, a
          // baseboard): a bond beam over a pillar and the walls rests on the others as well
          if (q.structural && (i !== b.i || restsOn(o, j, k) !== i || !restsOnlyOn(o, k, i))) continue
          moved.add(k)
          next.push(k)
        }
      }
      ring = next
    }
  }

  /** Part `k` bears on part `i` and on nothing else. */
  const restsOnlyOn = (o: ObjRT, k: number, i: number): boolean =>
    (o.byPart.get(o.parts[k]!.spec.id) ?? []).every((j) => j.st.open || restsOn(o, j, k) < 0 || restsOn(o, j, k) === i)

  /** The part no longer bears on the ground: it lets go of its anchor and of the terrain it rested on. */
  const loseGround = (o: ObjRT, b: Bearer, opened: JointRT[]) => {
    if (b.p.anchored) {
      b.p.anchored = false
      o.unanchored.add(b.p.spec.id)
    }
    for (const j of b.ground) {
      if (j.st.open) continue
      j.st.open = true
      j.st.hp = 0
      j.st.openedBy = 'break'
      opened.push(j)
    }
  }



  /** Ground taken away under an object: each part that bears over it settles, bridges, breaks over the void or loses its support; the structure is solved again. */
  const undermine = (o: ObjRT, loss: GroundLoss) => {
    settleStructure(o)
    if (!o.hasStructure || !o.anyAnchor || o.st.soil?.status === 'toppled') return
    const src = loss.source ?? 'ground'
    const opened: JointRT[] = []
    const settled: Array<{ b: Bearer; fp: Footprint }> = []
    let lost = false
    const touched = bearersOf(o).filter((b) => nearLoss(o, b.p, loss)).map((b) => ({ b, fp: footprintOf(o, b, loss) })).filter(({ fp }) => fp.share > 0 || fp.drop >= SUBSIDE_MIN)
    const bearers = bearersOf(o)
    // the pillars on their own footing are judged first: those that keep it hold the ground beams cast with them
    const pillarFirst = (b: Bearer): number => (b.p.spec.structure?.role === 'column' ? 0 : 1)
    const order = [...touched].sort((x, y) => pillarFirst(x.b) - pillarFirst(y.b))
    const standing = new Set(bearers.map((b) => b.i))
    for (const { b, fp } of order) {
      // what an earlier bearer of this loss dropped (`hingeDrop`) changed the loads the next one is judged with
      settleStructure(o)
      const bearing = bearLoss(o, b, fp, standing)
      if (bearing.status === 'unsupported') standing.delete(b.i)
      if (bearing.status !== 'unsupported' && !bendGeometry(b.p.spec).member) {
        // a slab does not bend along one line: it goes down as a whole by what the ground it keeps slumped (the hole is cut out of it, not drawn sunk)
        const kept = fp.slices.filter((slice) => !slice.void)
        const flat = kept.length ? kept.reduce((sum, slice) => sum + slice.drop, 0) / kept.length : 0
        fp.slices.forEach((slice) => (slice.drop = flat))
        fp.drop = flat
      }
      if (bearing.status !== 'unsupported' && bendGeometry(b.p.spec).member) {
        // a beam bends smoothly over the slump: what stands on it (and cracks) follows that, not each handful of soil
        const smooth = smoothProfile(fp.slices.map((slice) => slice.drop), fp.step, BEAM_SPREAD)
        fp.slices.forEach((slice, k) => (slice.drop = bearing.failed.some((r) => (k + 0.5) * fp.step > r.start && (k + 0.5) * fp.step < r.end) ? slice.drop : smooth[k]!))
        fp.drop = fp.slices.reduce((sum, slice) => sum + slice.drop, 0) / Math.max(1, fp.slices.length)
      }
      const before = b.p.st.subsidence ?? 0
      const drop = Math.max(before, fp.drop)
      const peak = (): number => Math.max(0, ...(b.p.st.settlement?.drop ?? []))
      const peakBefore = peak()
      if (bearing.status === 'unsupported') {
        loseGround(o, b, opened)
        lost = true
      } else {
        crackBearer(o, b, fp, bearing, src)
        if (bearing.failed.length && openOver(o, b, fp, bearing.failed, opened, src)) lost = true
        if (bearing.hole) breakOut(o, b.p, bearing.hole, src)
        settled.push({ b, fp })
        settle(o, b, fp)
      }
      // a long beam can go down a centimetre at one end and less than a millimetre on average: either is news
      if (bearing.status === 'settled' && drop - before < SUBSIDE_MIN && peak() - peakBefore < SUBSIDE_MIN) continue
      b.p.st.subsidence = drop
      emit({ ...base(o, src), type: 'subside', part: b.p.spec.id, drop, share: fp.share, point: fp.deepest, status: bearing.status })
    }
    for (const { b, fp } of settled) {
      settleStructure(o)
      crackOver(o, b, fp, src)
    }
    o.active = true
    if (!lost) return
    loosened(o, opened, 'break', src)
    collapseCheck(o, src)
  }

  const applyGroundLosses = () => {
    for (let loss = pendingLosses.shift(); loss; loss = pendingLosses.shift()) {
      for (const o of [...objects.values()]) if (objects.get(o.id) === o) undermine(o, loss)
    }
  }

  const getObj = (id: string): ObjRT => {
    const o = objects.get(id)
    if (!o) throw new Error(`unknown object "${id}"`)
    return o
  }
  const getPart = (o: ObjRT, id: string): PartRT => {
    const p = o.byId.get(id)
    if (!p) throw new Error(`unknown part "${id}" in object "${o.id}"`)
    return p
  }

  // -------------------------------------------------------------------------------------------------------------------------------------------
  // Geometry in world space
  // -------------------------------------------------------------------------------------------------------------------------------------------

  const partXf = (o: ObjRT, p: PartRT): { c: Vec3; q: Quat } => ({ c: toWorld(o.st.position, o.st.rotation, p.pos), q: quat.mul(o.st.rotation, p.q) })
  const objLocal = (o: ObjRT, w: Vec3) => toLocal(o.st.position, o.st.rotation, w)
  const objLocalDir = (o: ObjRT, w: Vec3) => rotateVec(quat.conjugate(o.st.rotation), w)
  const jointWorld = (o: ObjRT, j: JointRT) => toWorld(o.st.position, o.st.rotation, j.pos)
  const distToPart = (o: ObjRT, p: PartRT, w: Vec3) => {
    const { c, q } = partXf(o, p)
    return distanceToShape(p.spec.shape, toLocal(c, q, w))
  }
  const partWorldAabb = (o: ObjRT, p: PartRT) => {
    const { c, q } = partXf(o, p)
    return aabbOf(p.spec.shape, c, q)
  }

  interface PartRay { t0: number; t1: number; n: Vec3 }
  const rayPartRaw = (pos: Vec3, rot: Quat, spec: PartSpec, pq: Quat, origin: Vec3, d: Vec3, lp: Vec3 = spec.position): PartRay | null => {
    const c = toWorld(pos, rot, lp)
    const q = quat.mul(rot, pq)
    const qi = quat.conjugate(q)
    const r = rayShape(spec.shape, rotateVec(qi, vec.sub(origin, c)), rotateVec(qi, d))
    return r ? { t0: r.t0, t1: r.t1, n: rotateVec(q, r.n0) } : null
  }
  const rayPart = (o: ObjRT, p: PartRT, origin: Vec3, d: Vec3): PartRay | null => rayPartRaw(o.st.position, o.st.rotation, p.spec, p.q, origin, d, p.pos)

  // `rayPartRaw` writing into kept arrays, for `raycastInternal` (the air asks it once per puff per frame): the same arithmetic in the same order. `rayHit.n` points at
  // `rayHitNormal` after each call; the caller may point it elsewhere (a gap, a bar) and copies it into what it keeps
  const rayCentre: [number, number, number] = [0, 0, 0]
  const rayTurn: [number, number, number, number] = [0, 0, 0, 1]
  const rayTurnBack: [number, number, number, number] = [0, 0, 0, 1]
  const rayOrigin: [number, number, number] = [0, 0, 0]
  const rayDirection: [number, number, number] = [0, 0, 0]
  const rayShapeHit: ShapeRayInto = { t0: 0, t1: 0, n0: [0, 0, 0] }
  const rayHitNormal: [number, number, number] = [0, 0, 0]
  const rayHit: PartRay = { t0: 0, t1: 0, n: rayHitNormal }
  const rayPartInto = (pos: Vec3, rot: Quat, spec: PartSpec, pq: Quat, origin: Vec3, d: Vec3, lp: Vec3): PartRay | null => {
    rotateVecInto(rot, lp, rayCentre)
    rayCentre[0] += pos[0]
    rayCentre[1] += pos[1]
    rayCentre[2] += pos[2]
    rayTurn[0] = rot[3] * pq[0] + rot[0] * pq[3] + rot[1] * pq[2] - rot[2] * pq[1]
    rayTurn[1] = rot[3] * pq[1] - rot[0] * pq[2] + rot[1] * pq[3] + rot[2] * pq[0]
    rayTurn[2] = rot[3] * pq[2] + rot[0] * pq[1] - rot[1] * pq[0] + rot[2] * pq[3]
    rayTurn[3] = rot[3] * pq[3] - rot[0] * pq[0] - rot[1] * pq[1] - rot[2] * pq[2]
    rayTurnBack[0] = -rayTurn[0]
    rayTurnBack[1] = -rayTurn[1]
    rayTurnBack[2] = -rayTurn[2]
    rayTurnBack[3] = rayTurn[3]
    rayOrigin[0] = origin[0] - rayCentre[0]
    rayOrigin[1] = origin[1] - rayCentre[1]
    rayOrigin[2] = origin[2] - rayCentre[2]
    rotateVecInto(rayTurnBack, rayOrigin, rayOrigin)
    rotateVecInto(rayTurnBack, d, rayDirection)
    if (!rayShapeInto(spec.shape, rayOrigin, rayDirection, rayShapeHit)) return null
    rayHit.t0 = rayShapeHit.t0
    rayHit.t1 = rayShapeHit.t1
    rayHit.n = rotateVecInto(rayTurn, rayShapeHit.n0, rayHitNormal)
    return rayHit
  }
  /** The part rotation of a hosted body's spec without a pose (`quatFromEuler` of its `rotation`), worked out once per spec. */
  const specTurns = new WeakMap<PartSpec, Quat>()
  const specTurnOf = (ps: PartSpec): Quat => {
    let turn = specTurns.get(ps)
    if (!turn) {
      turn = quatFromEuler(...(ps.rotation ?? [0, 0, 0]))
      specTurns.set(ps, turn)
    }
    return turn
  }
  const copyOf = (v: Vec3): Vec3 => [v[0], v[1], v[2]]
  /**
   * The best hit of a ray so far: a new object, or, while `raycastInto` asks (`bestInto` set), the one it lends, written over (the air asks once per puff per frame, and
   * near a wall most of its steps hit). The point and normal are copied: what is passed may be a kept array of the ray.
   */
  type BestHit = RayHit & { pathLen: number; proxy?: boolean }
  interface BestInto { object: string; part: string; point: [number, number, number]; normal: [number, number, number]; distance: number; pathLen: number; proxy?: boolean }
  let bestInto: BestInto | null = null
  const rayPoint: [number, number, number] = [0, 0, 0]
  const keepBest = (into: BestInto | null, object: string, part: string, point: Vec3, normal: Vec3, distance: number, pathLen: number, proxy = false): BestHit => {
    if (!into) return { object, part, point: copyOf(point), normal: copyOf(normal), distance, pathLen, proxy }
    into.object = object
    into.part = part
    into.point[0] = point[0]
    into.point[1] = point[1]
    into.point[2] = point[2]
    into.normal[0] = normal[0]
    into.normal[1] = normal[1]
    into.normal[2] = normal[2]
    into.distance = distance
    into.pathLen = pathLen
    into.proxy = proxy
    return into
  }
  const bestScratch: BestInto = { object: '', part: '', point: [0, 0, 0], normal: [0, 0, 0], distance: 0, pathLen: 0 }
  /** Whether a hit's part is the ground (`RayHit.terrain`), without a closure per ask. */
  const isTerrainPart = (objectId: string, partId: string): boolean => {
    const parts = objects.get(objectId)?.parts
    if (!parts) return false
    for (const p of parts) if (p.spec.id === partId) return p.spec.tags?.includes('terrain') === true
    return false
  }
  // the ray in an object's frame (`raycastInternal`), kept between rays
  const objectTurnBack: [number, number, number, number] = [0, 0, 0, 1]
  const objectOrigin: [number, number, number] = [0, 0, 0]
  const objectDirection: [number, number, number] = [0, 0, 0]

  /** Metres added to a part's bounding sphere before a ray is tried against it, so a ray grazing a box's corner is never culled by rounding. */
  const PART_BOUND_SLACK = 1e-6
  const raySphereMiss = (origin: Vec3, d: Vec3, c: Vec3, r: number, maxDist: number): boolean => {
    const ox = origin[0] - c[0], oy = origin[1] - c[1], oz = origin[2] - c[2]
    const b = ox * d[0] + oy * d[1] + oz * d[2]
    const cc = ox * ox + oy * oy + oz * oz - r * r
    if (cc > 0 && b > 0) return true
    const disc = b * b - cc
    if (disc < 0) return true
    return -b - Math.sqrt(disc) > maxDist
  }

  /** `raySphereMiss` against a part's bounding sphere, in its object's frame, without allocating (it runs for every part an object-level ray reaches). */
  const partSphereMiss = (o: Vec3, d: Vec3, p: PartRT, maxDist: number): boolean => {
    const x = o[0] - p.pos[0], y = o[1] - p.pos[1], z = o[2] - p.pos[2]
    const r = p.bound + PART_BOUND_SLACK
    const b = x * d[0] + y * d[1] + z * d[2]
    const cc = x * x + y * y + z * z - r * r
    if (cc > 0 && b > 0) return true
    const disc = b * b - cc
    if (disc < 0) return true
    return -b - Math.sqrt(disc) > maxDist
  }

  /** The bounding sphere's centre of each object in the world, kept until the object moves or its parts do (compared by value, so no move is missed). */
  const worldCentres = new WeakMap<ObjRT, { readonly key: number[]; readonly centre: Vec3 }>()
  const worldCentreOf = (o: ObjRT): Vec3 => {
    const p = o.st.position, q = o.st.rotation, c = o.bc
    const known = worldCentres.get(o)
    if (known) {
      const k = known.key
      if (k[0] === p[0] && k[1] === p[1] && k[2] === p[2] && k[3] === q[0] && k[4] === q[1] && k[5] === q[2] && k[6] === q[3] && k[7] === c[0] && k[8] === c[1] && k[9] === c[2]) return known.centre
    }
    const centre = toWorld(p, q, c)
    worldCentres.set(o, { key: [p[0], p[1], p[2], q[0], q[1], q[2], q[3], c[0], c[1], c[2]], centre })
    return centre
  }

  /** The world box of a part of a hosted body, as `rayPartRaw` places it (its pose override, else the spec's position and rotation). */
  const implPartBox = (im: ImplRT, ps: PartSpec): SweepBounds => {
    const ov = im.poses.get(ps.id)
    return aabbOf(ps.shape, toWorld(im.position, im.rotation, ov?.pos ?? ps.position), quat.mul(im.rotation, ov?.q ?? quatFromEuler(...(ps.rotation ?? [0, 0, 0]))))
  }

  /**
   * The world box around every part of a hosted body (a vehicle), grown by `SWEEP_BROAD_SLACK`: a ray that misses it misses every part box, so it never
   * reaches the body's `surfaceRay`. Kept until the body moves, a part is posed (`posesVersion`) or `describe()` gives another spec (the contract hands back
   * the same object until something changes it). With it, the box of each part (`parts`, in the order of the list `source` they were made from, grown the
   * same): a ray that misses one never meets that part.
   */
  interface ImplBoxes { readonly spec: DestructibleSpec; readonly source: readonly PartSpec[]; readonly key: number[]; readonly bounds: SweepBounds; readonly parts: readonly SweepBounds[] }
  const implBounds = new WeakMap<ImplRT, ImplBoxes>()
  const implBoxesOf = (im: ImplRT): ImplBoxes => {
    const spec = im.impl.describe()
    const p = im.position, q = im.rotation
    const known = implBounds.get(im)
    if (known && known.spec === spec && known.source === spec.parts) {
      const k = known.key
      if (k[0] === p[0] && k[1] === p[1] && k[2] === p[2] && k[3] === q[0] && k[4] === q[1] && k[5] === q[2] && k[6] === q[3] && k[7] === im.posesVersion) return known
    }
    const min: Vec3 = [Infinity, Infinity, Infinity]
    const max: Vec3 = [-Infinity, -Infinity, -Infinity]
    const parts: SweepBounds[] = []
    for (const ps of spec.parts) {
      const box = implPartBox(im, ps)
      const part: SweepBounds = { min: [0, 0, 0], max: [0, 0, 0] }
      for (let k = 0; k < 3; k++) {
        part.min[k] = box.min[k] - SWEEP_BROAD_SLACK
        part.max[k] = box.max[k] + SWEEP_BROAD_SLACK
        min[k] = Math.min(min[k], part.min[k])
        max[k] = Math.max(max[k], part.max[k])
      }
      parts.push(part)
    }
    const boxes: ImplBoxes = { spec, source: spec.parts, key: [p[0], p[1], p[2], q[0], q[1], q[2], q[3], im.posesVersion], bounds: { min, max }, parts }
    implBounds.set(im, boxes)
    return boxes
  }
  const implBoundsOf = (im: ImplRT): SweepBounds => implBoxesOf(im).bounds

  /** The proxy of each hosted body placed where it stands (`DestructibleImpl.proxy`): placed again when the body moves or hands back another proxy. */
  const implProxies = new WeakMap<ImplRT, PlacedProxy>()
  const placedProxyOf = (im: ImplRT, source: readonly ProxyBox[]): PlacedProxy => {
    const p = im.position, q = im.rotation
    const known = implProxies.get(im)
    if (known && known.source === source) {
      const k = known.key
      if (k[0] === p[0] && k[1] === p[1] && k[2] === p[2] && k[3] === q[0] && k[4] === q[1] && k[5] === q[2] && k[6] === q[3]) return known
    }
    const placed = placeProxy(source, p, q, [p[0], p[1], p[2], q[0], q[1], q[2], q[3]])
    implProxies.set(im, placed)
    return placed
  }
  const proxyHit: ProxyHit = { t: 0, pathLen: 0, normal: [0, 0, 0] }
  const proxyPoint: Vec3 = [0, 0, 0]

  /** `hostedSolids` per hosted body, with what they were made from: the same list back until the spec, its place, a part's pose or (drawn pieces) the pieces change. */
  const implSolids = new WeakMap<ImplRT, { readonly spec: DestructibleSpec; readonly state: Readonly<ObjectState>; readonly key: number[]; readonly solids: readonly HostedSolid[]; readonly pieces?: ReturnType<NonNullable<DestructibleImpl['colliders']>>; readonly proxy?: readonly ProxyBox[] | undefined }>()
  const sameImplPlace = (k: readonly number[], im: ImplRT): boolean => {
    const p = im.position, q = im.rotation
    return k[0] === p[0] && k[1] === p[1] && k[2] === p[2] && k[3] === q[0] && k[4] === q[1] && k[5] === q[2] && k[6] === q[3] && k[7] === im.posesVersion
  }
  const implSolidsOf = (im: ImplRT): readonly HostedSolid[] => {
    const spec = im.impl.describe()
    const state = im.impl.state()
    const known = implSolids.get(im)
    if (known && known.spec === spec && known.state === state && im.impl.collidersPending?.() !== true && sameImplPlace(known.key, im)) return known.solids
    const pieces = im.impl.colliders?.()
    // a vehicle held by its pieces stands its proxy in for them (`HostedSolid.vehicle`); one the engine moves itself hands no pieces, and has no stand-in either. Without
    // proxy boxes its pieces stay the fixed world: a hull would pass through a car that has no stand-in
    const boxes = im.impl.collidesAs === 'vehicle' && pieces !== undefined && pieces.length > 0 ? im.impl.proxy?.() : undefined
    const proxy = boxes && boxes.length > 0 ? boxes : undefined
    const isVehicle = proxy !== undefined
    // a body whose state changes every update (a car burning) draws the same pieces: the same list back, so an engine does not measure hundreds of parts again each update
    if (pieces && known?.pieces && known.spec === spec && known.proxy === proxy && sameImplPlace(known.key, im) && pieces.length === known.pieces.length && pieces.every((piece, i) => piece === known.pieces?.[i])) {
      implSolids.set(im, { ...known, state })
      return known.solids
    }
    const held = pieces ? hostedPieces(pieces, im, isVehicle) : hostedSolids(spec, state, im)
    const solids = proxy ? [...held, ...hostedStandIns(proxy, im)] : held
    const p = im.position, q = im.rotation
    implSolids.set(im, { spec, state, key: [p[0], p[1], p[2], q[0], q[1], q[2], q[3], im.posesVersion], solids, ...(pieces ? { pieces } : {}), proxy })
    return solids
  }

  /** What the rays of one sweep can reach (`sweepScope`): objects and hosted bodies in the world's order, each with the parts it keeps in that order. */
  /** A cut band of a member a ray went through on its way, `t` metres from its origin (`raycastInternal`'s `passed`). */
  interface PassedCut {
    readonly o: ObjRT
    readonly p: PartRT
    readonly t: number
  }

  interface RayScope {
    readonly objects: readonly ObjRT[]
    readonly parts: ReadonlyMap<ObjRT, readonly PartRT[]>
    readonly impls: readonly ImplRT[]
    readonly implParts: ReadonlyMap<ImplRT, readonly PartSpec[]>
  }

  /**
   * The broad phase of `sweepBox`: the objects whose bounding sphere, and the parts whose bounding sphere (in the object's frame) or box (a hosted body's)
   * reach the bounds of every ray of the sweep. A ray only meets a part inside those bounds, so what is left out could never be the hit; the order of the
   * world is kept, so ties fall as before. Null when the bounds are not finite: then every object is tried.
   */
  const sweepScope = (origins: readonly Vec3[], d: Vec3, length: number, ignore: ReadonlySet<string>): RayScope | null => {
    const bounds = sweptBounds(origins, d, length)
    if (!bounds) return null
    const scoped: ObjRT[] = []
    const parts = new Map<ObjRT, PartRT[]>()
    // the ray grid names the objects whose sphere may reach the bounds (grown once more by the slack the sphere test below adds), in the world's order: a sweep in
    // a room of three hundred objects looked at every one of them, at every piece that slid, every step
    const gathered = objectsInBox(grownBy(bounds, SWEEP_BROAD_SLACK))
    const among = gathered >= 0 ? gridHits : objectsInOrder()
    const amongCount = gathered >= 0 ? gathered : among.length
    broadVisits = amongCount
    for (let oi = 0; oi < amongCount; oi++) {
      const o = among[oi]!
      if (!sphereTouchesBounds(bounds, worldCentreOf(o), o.br + SWEEP_BROAD_SLACK)) continue
      const local = boundsInFrame(bounds, o.st.position, o.st.rotation)
      const near = o.parts.filter((p) => !isLost(p) && (ignore.size === 0 || !ignore.has(`${o.id}\0${p.spec.id}`)) && sphereTouchesBounds(local, p.pos, p.bound + PART_BOUND_SLACK + SWEEP_BROAD_SLACK))
      if (near.length === 0) continue
      scoped.push(o)
      parts.set(o, near)
    }
    const scopedImpls: ImplRT[] = []
    const implParts = new Map<ImplRT, PartSpec[]>()
    for (const im of impls.values()) {
      if (!boundsTouch(bounds, implBoundsOf(im))) continue
      const near = im.impl.describe().parts.filter((ps) => !ignore.has(`${im.impl.id}\0${ps.id}`) && boundsTouch(bounds, implPartBox(im, ps)))
      if (near.length === 0) continue
      scopedImpls.push(im)
      implParts.set(im, near)
    }
    return { objects: scoped, parts, impls: scopedImpls, implParts }
  }

  /** Counts of the `sweepBox` running now (`sweepProbe`); null outside one, so no other ray pays for them. */
  let sweepCounts: { objectVisits: number; partVisits: number; shapeTests: number; blockTests: number; shapeTested: Set<string> } | null = null
  let lastSweep: SweepProbe = { objectVisits: 0, partVisits: 0, shapeTests: 0, blockTests: 0, shapeTested: [], broadVisits: 0 }
  /**
   * The box of the `sweepBox` running now (world frame: its centre and half extents); null outside one. Its rays stand in for the box's faces, but a bar is thinner
   * than the room between them: a bar meets the box where it comes within the box's half size of the box's centre line (`sweptReach`), not where a ray meets it.
   */
  let sweeping: { readonly center: Vec3; readonly half: Vec3 } | null = null
  /** Objects the broad phase of the sweep running now looked at (`SweepProbe.broadVisits`). */
  let broadVisits = 0

  /** The grid over each big object's part spheres, kept until a part is added or posed. */
  const partGrids = new WeakMap<ObjRT, { readonly count: number; readonly poses: number; readonly grid: PartGrid }>()
  /** How many times each object had a part posed: its grid only, not every big object's, is made again while a door swings. */
  const objectPoses = new WeakMap<ObjRT, number>()
  const gridCandidates: number[] = []
  // reused by every ray: the loop over them ends before another ray asks (a ray never casts another ray from inside it)
  const gridParts: PartRT[] = []
  const partGridOf = (o: ObjRT): PartGrid => {
    const cached = partGrids.get(o)
    const poses = objectPoses.get(o) ?? 0
    if (cached && cached.count === o.parts.length && cached.poses === poses) return cached.grid
    const grid = buildPartGrid(o.parts, PART_BOUND_SLACK)
    partGrids.set(o, { count: o.parts.length, poses, grid })
    return grid
  }
  /**
   * The parts a ray in the object's frame may meet, on a big object only the ones near it (the same result: the others miss their spheres): written into the
   * first places of `gridParts`, and the answer is how many; -1 for the plain scan of `o.parts`. A count, never a truncated length (see `PartGrid`).
   */
  const partsAlong = (o: ObjRT, lo: Vec3, ld: Vec3, maxDist: number): number => {
    // a ray of NaN (a body that blew up) keeps the plain scan, which answers nothing without throwing
    if (o.parts.length < PART_GRID_MIN_PARTS || !(Number.isFinite(lo[0]) && Number.isFinite(lo[1]) && Number.isFinite(lo[2]) && Number.isFinite(ld[0]) && Number.isFinite(ld[1]) && Number.isFinite(ld[2]))) return -1
    const count = partGridOf(o).candidates(lo, ld, maxDist, gridCandidates)
    for (let i = 0; i < count; i++) {
      const p = o.parts[gridCandidates[i]!]!
      if (i < gridParts.length) gridParts[i] = p
      else gridParts.push(p)
    }
    return count
  }

  /**
   * Each `moved` set of `o`'s parts becomes an object of its own (`id`), and what is left is built once as `o` again. One cut is `splitGroup`; several give
   * the objects, ids and part states of cutting them one after another (an open joint goes with a new object only when both its parts do), with the rest built
   * once; only the order of the open joints the rest keeps for show (`state().joints`, not simulated) may differ.
   */
  const splitInto = (o: ObjRT, cuts: readonly { readonly moved: ReadonlySet<string>; id: string }[]): string[] => {
    // an open joint between the two objects stays with the original
    const carryFor = (keep: (pid: string) => boolean, keepOpen: (a: string, b: string) => boolean = () => false): Carry => ({
      parts: new Map(o.parts.filter((p) => keep(p.spec.id)).map((p) => [p.spec.id, { st: p.st, rt: p.rt }])),
      joints: new Map([
        ...o.joints.filter((j) => (keep(j.spec.a) && keep(j.spec.b)) || (j.st.open && keepOpen(j.spec.a, j.spec.b))).map((j): [string, { st: JointState; step: number }] => [j.spec.id, { st: j.st, step: j.step }]),
        ...o.st.joints.filter((st) => st.open && !o.jointMap.has(st.id) && keepOpen(st.a, st.b)).map((st): [string, { st: JointState; step: number }] => [st.id, { st, step: 0 }]),
      ]),
      collapsed: [...o.collapsed].filter(keep),
      cast: o.cast,
    })
    const sub = (keep: (pid: string) => boolean): DestructibleSpec => {
      // every other field of the spec goes with both halves: the load sharing above all (a house sized for `all` that is solved as `nearest` after its first split
      // piece puts twice the load on the columns by the doors and crushes them), and the wind exposure
      const s: DestructibleSpec = { ...o.spec, parts: o.spec.parts.filter((p) => keep(p.id)), joints: (o.spec.joints ?? []).filter((j) => keep(j.a) && keep(j.b)) }
      if (o.spec.tags) s.tags = [...o.spec.tags]
      // the part and joint specs are never written after `add`, so the halves share them instead of deep-copying a whole house twice
      return s
    }
    const pos = o.st.position, rot = o.st.rotation
    const fresh = cuts.map(({ moved, id: nid }) => {
      const inNew = (pid: string) => moved.has(pid)
      return [nid, build(sub(inNew), nid, pos, rot, { ...carryFor(inNew, (a, b) => inNew(a) && inNew(b)), loose: true })] as const
    })
    const inOld = (pid: string) => cuts.every(({ moved }) => !moved.has(pid))
    const restCarry = carryFor(inOld, (a, b) => !cuts.some(({ moved }) => moved.has(a) && moved.has(b)))
    if (o.st.soil) restCarry.soil = o.st.soil
    if (o.soil?.sets.size) restCarry.soilSets = Object.fromEntries(o.soil.sets)
    const rest = build(sub(inOld), o.id, o.soil ? o.base.pos : pos, o.soil ? o.base.rot : rot, restCarry)
    if (o.origin) {
      // what `reset` builds again is what is left of the spec as added: each part kept, and each one a cut parted off a piece of that is kept
      const cutFrom = o.cutFrom ?? new Map<string, string>()
      const kept = new Set(rest.parts.map((p) => cutFrom.get(p.spec.id) ?? p.spec.id))
      rest.origin = { ...o.origin, parts: o.origin.parts.filter((ps) => kept.has(ps.id)), joints: (o.origin.joints ?? []).filter((j) => kept.has(j.a) && kept.has(j.b)) }
      rest.cutFrom = new Map([...cutFrom].filter(([id]) => rest.byId.has(id)))
    }
    dirtyHosted.delete(o)
    putObject(o.id, rest)
    for (const [nid, object] of fresh) putObject(nid, object)
    return fresh.map(([nid]) => nid)
  }

  let rayBroad: RayBroadPhase | null = null
  let surfaceTracer: PartSurfaceTracer | null = null
  // the objects the engine does not hold every part of, in `objects`' order: rebuilt only when the engine's answer or the set of objects changed
  let uncovered: ObjRT[] = []
  let uncoveredFor: { hook: RayBroadPhase | null; coverage: number; objects: number } = { hook: null, coverage: -1, objects: -1 }
  const metObjects: ObjRT[] = []
  const rayObjects: ObjRT[] = []
  // `objects` and `impls` as arrays in their order, kept until one is added or dropped: a ray walks them by index, and walking the maps made an iterator and a step
  // result per object for every ray (the air asks one per puff per frame, most of them short and asked of every object)
  let objectList: ObjRT[] = []
  let objectListFor = -1
  const objectsInOrder = (): readonly ObjRT[] => {
    if (objectListFor !== objectsRevision) {
      objectList = [...objects.values()]
      objectListFor = objectsRevision
    }
    return objectList
  }
  let implList: ImplRT[] = []
  let implListFor = -1
  const implsInOrder = (): readonly ImplRT[] => {
    if (implListFor !== implsRevision) {
      implList = [...impls.values()]
      implListFor = implsRevision
    }
    return implList
  }
  const NO_IMPLS: readonly ImplRT[] = []

  /**
   * The ray grid: each object's bounding sphere in the cells of `RAY_CELL` metres its box covers, so a short ray (the air's step, below the engine's broad
   * phase) asks only the objects in the cells its segment's box covers instead of every object of a house. An object bigger than `RAY_GRID_BIG` cells a side
   * (the ground) or outside the grid's reach is always asked. Kept, not rebuilt: an object is placed again only when it moved (`markMoved`) or the set of
   * objects changed; the cells' arrays are kept and reused, so a steady frame allocates nothing here. A cell is a metre: the rays it serves are a few centimetres
   * (the air's steps, a piece's slide) among debris a hand apart, and at 2 m each of them looked at some 37 objects of a blast's room besides the big ones.
   */
  const RAY_CELL = 1
  /** An object whose sphere spans this many cells on a side (8 m) is always asked, not placed: the house, the ground. */
  const RAY_GRID_BIG = 8
  /** Cells the grid reaches each way from the origin across the ground: 1024 cells of 1 m, ±1 km, as when a cell was 2 m. */
  const RAY_GRID_HALF = 1024
  /** Cells it reaches up and down: ±128 m (a tower, a crater). The cell key stays a small integer (`ix + iz·2048 + iy·2048²` < 2³⁰). */
  const RAY_GRID_HALF_UP = 128
  /** A ray whose box covers more cells than this scans every object (what the grid would gather is most of them): 512 m³, as before the cell was a metre. */
  const RAY_GRID_MAX_CELLS = 512
  interface GridSpan {
    x0: number
    y0: number
    z0: number
    x1: number
    y1: number
    z1: number
    big: boolean
    placed: boolean
  }
  const gridCells = new Map<number, ObjRT[]>()
  const gridCentre: [number, number, number] = [0, 0, 0]
  const gridSpans = new WeakMap<ObjRT, GridSpan>()
  const bigObjects: ObjRT[] = []
  let gridFor = -1
  let gridQuery = 0
  const gridHits: ObjRT[] = []
  // `| 0`: a whole number held as a small integer, so the key of a cell is never a heap number (a key that is one allocates at every lookup)
  const cellOf = (v: number): number => Math.floor(v / RAY_CELL) | 0
  const inGrid = (c: number): boolean => c >= -RAY_GRID_HALF && c < RAY_GRID_HALF
  const inGridUp = (c: number): boolean => c >= -RAY_GRID_HALF_UP && c < RAY_GRID_HALF_UP
  const cellKey = (ix: number, iy: number, iz: number): number => (ix + RAY_GRID_HALF + (iz + RAY_GRID_HALF) * 2048 + (iy + RAY_GRID_HALF_UP) * 4194304) | 0
  const cellAt = (key: number): ObjRT[] => {
    let cell = gridCells.get(key)
    if (!cell) {
      cell = []
      gridCells.set(key, cell)
    }
    return cell
  }
  const dropFrom = (list: ObjRT[], o: ObjRT): void => {
    const at = list.indexOf(o)
    if (at < 0) return
    list[at] = list[list.length - 1]!
    list.length--
  }
  const unplace = (o: ObjRT, span: GridSpan): void => {
    if (!span.placed) return
    span.placed = false
    if (span.big) {
      dropFrom(bigObjects, o)
      return
    }
    for (let iz = span.z0; iz <= span.z1; iz++) for (let iy = span.y0; iy <= span.y1; iy++) for (let ix = span.x0; ix <= span.x1; ix++) dropFrom(cellAt(cellKey(ix, iy, iz)), o)
  }
  const place = (o: ObjRT): void => {
    o.raySlot = slots.get(o.id) ?? 0
    let span = gridSpans.get(o)
    // the sphere's centre in the world, written into a kept array: an object that moves is placed again every frame
    const c = rotateVecInto(o.st.rotation, o.bc, gridCentre)
    c[0] += o.st.position[0]
    c[1] += o.st.position[1]
    c[2] += o.st.position[2]
    const r = o.br
    const x0 = cellOf(c[0] - r), y0 = cellOf(c[1] - r), z0 = cellOf(c[2] - r)
    const x1 = cellOf(c[0] + r), y1 = cellOf(c[1] + r), z1 = cellOf(c[2] + r)
    const big = !(x1 - x0 < RAY_GRID_BIG && y1 - y0 < RAY_GRID_BIG && z1 - z0 < RAY_GRID_BIG) || !(inGrid(x0) && inGridUp(y0) && inGrid(z0) && inGrid(x1) && inGridUp(y1) && inGrid(z1))
    if (span?.placed && span.big === big && (big || (span.x0 === x0 && span.y0 === y0 && span.z0 === z0 && span.x1 === x1 && span.y1 === y1 && span.z1 === z1))) return
    if (span) unplace(o, span)
    else {
      span = { x0, y0, z0, x1, y1, z1, big, placed: false }
      gridSpans.set(o, span)
    }
    span.x0 = x0
    span.y0 = y0
    span.z0 = z0
    span.x1 = x1
    span.y1 = y1
    span.z1 = z1
    span.big = big
    span.placed = true
    if (big) {
      bigObjects.push(o)
      return
    }
    for (let iz = z0; iz <= z1; iz++) for (let iy = y0; iy <= y1; iy++) for (let ix = x0; ix <= x1; ix++) cellAt(cellKey(ix, iy, iz)).push(o)
  }
  /** The grid brought up to date: every object placed again when the set of objects changed, else only the ones that moved. */
  const refreshGrid = (): void => {
    if (gridFor !== objectsRevision) {
      for (const cell of gridCells.values()) cell.length = 0
      bigObjects.length = 0
      const all = objectsInOrder()
      for (let i = 0; i < all.length; i++) {
        const span = gridSpans.get(all[i]!)
        if (span) span.placed = false
        place(all[i]!)
      }
      for (let i = 0; i < movedObjects.length; i++) movedObjects[i]!.rayMoved = false
      movedObjects.length = 0
      gridFor = objectsRevision
      return
    }
    for (let i = 0; i < movedObjects.length; i++) {
      const o = movedObjects[i]!
      o.rayMoved = false
      // an object dropped from the world since it moved is not placed again (its cells were emptied when the set of objects changed)
      if (objects.get(o.id) === o) place(o)
    }
    movedObjects.length = 0
  }
  /** Sorts the first `count` of what a short ray gathered into `objects`' order, in place: a handful of objects, and `Array.sort` allocates its work space at every call. */
  const sortBySlot = (list: ObjRT[], count: number): void => {
    for (let i = 1; i < count; i++) {
      const o = list[i]!
      let j = i - 1
      while (j >= 0 && list[j]!.raySlot > o.raySlot) {
        list[j + 1] = list[j]!
        j--
      }
      list[j + 1] = o
    }
  }
  /**
   * Gathers into the first places of `gridHits` the objects whose sphere may meet the segment from `origin` along `d` for `maxDist`, in `objects`' order (a tie
   * goes to the same object as the scan of all), and answers how many; -1 when the segment's box covers too many cells, or reaches past the grid: the scan of all
   * then. A count, not a length: an array whose length is set to 0 lets its store go, and the next push allocates it again (at every ray).
   */
  const objectsNear = (origin: Vec3, d: Vec3, maxDist: number): number => {
    if (!(maxDist < Infinity)) return -1
    const ex = origin[0] + d[0] * maxDist, ey = origin[1] + d[1] * maxDist, ez = origin[2] + d[2] * maxDist
    return objectsInCells(cellOf(Math.min(origin[0], ex)), cellOf(Math.min(origin[1], ey)), cellOf(Math.min(origin[2], ez)), cellOf(Math.max(origin[0], ex)), cellOf(Math.max(origin[1], ey)), cellOf(Math.max(origin[2], ez)))
  }
  /** `objectsNear` for a box (a sweep's bounds): the objects whose sphere may reach it, or -1 when it covers too many cells or reaches past the grid. */
  const objectsInBox = (bounds: SweepBounds): number =>
    objectsInCells(cellOf(bounds.min[0]), cellOf(bounds.min[1]), cellOf(bounds.min[2]), cellOf(bounds.max[0]), cellOf(bounds.max[1]), cellOf(bounds.max[2]))
  const objectsInCells = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): number => {
    if (!(inGrid(x0) && inGridUp(y0) && inGrid(z0) && inGrid(x1) && inGridUp(y1) && inGrid(z1))) return -1
    if ((x1 - x0 + 1) * (y1 - y0 + 1) * (z1 - z0 + 1) > RAY_GRID_MAX_CELLS) return -1
    refreshGrid()
    const stamp = ++gridQuery
    let count = 0
    for (let i = 0; i < bigObjects.length; i++) {
      bigObjects[i]!.rayStamp = stamp
      if (count < gridHits.length) gridHits[count] = bigObjects[i]!
      else gridHits.push(bigObjects[i]!)
      count++
    }
    for (let iz = z0; iz <= z1; iz++)
      for (let iy = y0; iy <= y1; iy++)
        for (let ix = x0; ix <= x1; ix++) {
          const cell = gridCells.get(cellKey(ix, iy, iz))
          if (!cell) continue
          for (let i = 0; i < cell.length; i++) {
            const o = cell[i]!
            if (o.rayStamp === stamp) continue
            o.rayStamp = stamp
            if (count < gridHits.length) gridHits[count] = o
            else gridHits.push(o)
            count++
          }
        }
    sortBySlot(gridHits, count)
    return count
  }
  const NO_SKIP: RaycastOptions = {}
  // the ray's unit direction, one kept array per depth: a host's surface ray asks a ray from inside one, and the outer ray still walks its direction after it
  const rayDirections: Array<[number, number, number]> = []
  let rayDepth = 0

  /** The objects a ray may meet, in the order `objects` holds them, so a tie goes to the same object as the scan of all of them; null when the scan of all is the cheaper way. */
  const candidatesOf = (hook: RayBroadPhase): ObjRT[] | null => {
    const asked = hook.candidates
    if (!asked) return null
    const coverage = asked.revision()
    if (uncoveredFor.hook !== hook || uncoveredFor.coverage !== coverage || uncoveredFor.objects !== objectsRevision) {
      uncovered = []
      for (const o of objects.values()) if (!asked.covers(o.id)) uncovered.push(o)
      uncoveredFor = { hook, coverage, objects: objectsRevision }
    }
    if (uncovered.length * 2 > objects.size) return null
    metObjects.length = 0
    for (const id of asked.met()) {
      const o = objects.get(id)
      if (o && asked.covers(id)) metObjects.push(o)
    }
    metObjects.sort((a, b) => slots.get(a.id)! - slots.get(b.id)!)
    rayObjects.length = 0
    let m = 0
    let u = 0
    while (m < metObjects.length || u < uncovered.length) {
      const takeMet = u >= uncovered.length || (m < metObjects.length && slots.get(metObjects[m]!.id)! < slots.get(uncovered[u]!.id)!)
      rayObjects.push(takeMet ? metObjects[m++]! : uncovered[u++]!)
    }
    return rayObjects
  }

  // `drawn`: a round, which lands where the part is drawn (`setSurfaceTracer`); every other ray (aim, reach, sight) keeps the shapes
  // `passed`: the cut bands of members the ray goes through on its way (a round meets the bars bared there, `severBars`)
  const raycastInternal = (origin: Vec3, dir: Vec3, maxDist: number, ignore?: Set<string>, worldOnly = false, precise = false, skip: RaycastOptions = NO_SKIP, scope?: RayScope, drawn = false, passed?: PassedCut[]): BestHit | null => {
    // the result `raycastInto` lends is this ray's only: a ray asked from inside this one (a host's surface ray) makes its own
    const into = bestInto
    bestInto = null
    const d = rayDirections[rayDepth] ?? (rayDirections[rayDepth] = [0, 0, 0])
    const length = Math.sqrt(dir[0] * dir[0] + dir[1] * dir[1] + dir[2] * dir[2])
    // `vec.normalize`'s answer, written over: the same arithmetic, the same fallback
    if (length < 1e-9) {
      d[0] = 0
      d[1] = 1
      d[2] = 0
    } else {
      d[0] = dir[0] / length
      d[1] = dir[1] / length
      d[2] = dir[2] / length
    }
    rayDepth++
    try {
      return rayFrom(origin, d, maxDist, into, ignore, worldOnly, precise, skip, scope, drawn, passed)
    } finally {
      rayDepth--
    }
  }
  const rayFrom = (origin: Vec3, d: Vec3, maxDist: number, into: BestInto | null, ignore: Set<string> | undefined, worldOnly: boolean, precise: boolean, skip: RaycastOptions, scope: RayScope | undefined, drawn: boolean, passed: PassedCut[] | undefined): (RayHit & { pathLen: number }) | null => {
    // the sweep's scope is its own broad phase; a ray of a pass (the air's: its probes reach a puff's size, a car's smoke about 74 a frame after its tank went) asks the
    // world's grid, as the air's shorter steps do: the engine's fat ray cost 40% of those frames, and both name every object the ray may meet; the engine's answers the rest
    const asked = rayBroad && !scope && skip.pass === undefined && rayBroad.begin(origin, d, maxDist) ? rayBroad : null
    const candidates = asked ? candidatesOf(asked) : null
    const outside = candidates ? null : asked
    const minRadius = skip.minObjectRadius ?? 0
    let best: (RayHit & { pathLen: number }) | null = null
    const counts = sweepCounts
    const near = scope || candidates ? -1 : objectsNear(origin, d, maxDist)
    const visited = scope ? scope.objects : (candidates ?? (near >= 0 ? gridHits : objectsInOrder()))
    const visitedCount = near >= 0 ? near : visited.length
    for (let oi = 0; oi < visitedCount; oi++) {
      const o = visited[oi]!
      if (counts) counts.objectVisits++
      if ((skip.skipLoose && o.loose) || o.br < minRadius) continue
      if (outside && !outside.mayMeet(o.id)) continue
      if (raySphereMiss(origin, d, worldCentreOf(o), o.br, best ? Math.min(maxDist, best.distance) : maxDist)) continue
      // the ray in the object's frame, so each part is first tried against its bounding sphere there: a house of a thousand bricks turns a handful
      const turn = o.st.rotation
      objectTurnBack[0] = -turn[0]
      objectTurnBack[1] = -turn[1]
      objectTurnBack[2] = -turn[2]
      objectTurnBack[3] = turn[3]
      objectOrigin[0] = origin[0] - o.st.position[0]
      objectOrigin[1] = origin[1] - o.st.position[1]
      objectOrigin[2] = origin[2] - o.st.position[2]
      const lo = rotateVecInto(objectTurnBack, objectOrigin, objectOrigin)
      const ld = rotateVecInto(objectTurnBack, d, objectDirection)
      // the sweep's probe counts every part it visits: it keeps the plain scan
      const scoped = scope?.parts.get(o)
      const gathered = scoped || counts ? -1 : partsAlong(o, lo, ld, maxDist)
      const along = scoped ?? (gathered >= 0 ? gridParts : o.parts)
      const alongCount = gathered >= 0 ? gathered : along.length
      for (let pi = 0; pi < alongCount; pi++) {
        const p = along[pi]!
        if (counts) counts.partVisits++
        if (isLost(p) || ignore?.has(`${o.id}\0${p.spec.id}`)) continue
        if (partSphereMiss(lo, ld, p, maxDist)) continue
        if (counts) {
          counts.shapeTests++
          counts.shapeTested.add(o.id)
        }
        const r = rayPartInto(o.st.position, o.st.rotation, p.spec, p.q, origin, d, p.pos)
        // a round, a case piece or a body flying from inside the gap units left in a part (a charge gone off in the hole it made) meets the part from where it starts;
        // a ray of sight or aim from there keeps seeing past it, as before
        if ((passed || skip.body) && r && r.t0 < 0 && r.t1 > 0 && p.st.chipped?.length && inGap(p, toLocal(p.pos, p.q, objLocal(o, origin)))) {
          r.t0 = 0
          r.n = vec.scale(d, -1)
        }
        // a bare cage (`PartState.stripped`: its concrete gone) is its bars, not the shape the concrete filled: a round still meets the part and goes on through it,
        // cutting the bars it meets (`ballistic`, `cutCageBars`); any other ray (sight, a body flying, a sweep) meets the first bar standing along it (`cageAlong`),
        // from where it starts, or passes between them. The pole whose base was stripped stood in the way as an invisible tube of its old concrete
        const bare = !passed && p.st.stripped === true
        if (r && bare) {
          const bar = r.t1 > 0 ? cageAlong(o, p, origin, d, Math.max(0, r.t0), r.t1) : null
          if (bar === null) continue
          r.t0 = bar
          r.n = vec.scale(d, -1)
        }
        // from inside a tube's bore (a round through its near wall) the ray meets the face of the far wall, not the round round both
        else if (r && r.t0 < 0 && r.t1 > 0) inBore(o, p, origin, d, r)
        if (!r || r.t0 < 0 || r.t0 > maxDist) continue
        if (bare) {
          if (!best || r.t0 < best.distance) best = keepBest(into, o.id, p.spec.id, vec.madd(origin, d, r.t0), copyOf(r.n), r.t0, p.spec.reinforcement?.diameter ?? 0)
          continue
        }
        // the hole a blow opened and the opening of a frame are in the object's frame: the ray's point goes there first
        if (p.st.opening && insideOpening(o, p, objLocal(o, vec.madd(origin, d, r.t0)))) continue
        if (p.spec.apertures && throughAperture(p, objLocal(o, vec.madd(origin, d, r.t0)))) continue
        const cutBand = !!p.st.chipped && insideChip(p, objLocal(o, vec.madd(origin, d, Math.min(r.t0 + CHIP_PROBE_DEPTH, (r.t0 + r.t1) / 2))))
        if (cutBand) {
          // a round goes on, cutting the bars it meets (`severBars`); a body flying (`RaycastOptions.body`) or a box swept (`sweepBox`) meets the first of them, or passes between them
          if (passed) {
            passed.push({ o, p, t: r.t0 })
            continue
          }
          const bar = skip.body || sweeping ? barAlong(o, p, origin, d, r.t0, r.t1) : null
          if (bar === null) continue
          r.t0 = bar
          r.n = vec.scale(d, -1)
        }
        // where a block came out of the part's face the ray goes on through the gap to the concrete that is left (or out of the part); a body flying at a
        // member not cut there (`RaycastOptions.body`: a grenade at a pole) meets the core behind the cover the block was (`coreStands`), never the far side of the member
        const entry = p.st.chipped?.length && !cutBand ? toLocal(p.pos, p.q, objLocal(o, vec.madd(origin, d, Math.min(r.t0 + CHIP_PROBE_DEPTH, (r.t0 + r.t1) / 2)))) : null
        const gap = entry ? (skip.body && coreStands(p, entry) ? coreBehind(o, p, origin, d, r.t0, r.t1) : pastChips(o, p, origin, d, r.t0, r.t1)) : null
        if (gap === 'through') continue
        if (gap) {
          r.t0 = gap.t
          r.n = gap.n
        }
        // a shot meets what is drawn, not the shape around it: the drawn surface inside the span, or nothing when the ray crosses only the shape's air
        else if (drawn && surfaceTracer) {
          const drawn = surfaceTracer({ object: o.id, part: p.spec.id, origin, direction: d, near: Math.max(0, r.t0 - SURFACE_SLACK), far: r.t1 + SURFACE_SLACK })
          if (drawn === null) continue
          // a face drawn where the shape's is (a box drawn as a box) keeps the shape's: the same hit, and ties between objects go as before
          if (drawn && drawn.distance <= maxDist && Math.abs(drawn.distance - r.t0) > SURFACE_SAME) {
            r.t0 = drawn.distance
            r.n = [drawn.normal[0], drawn.normal[1], drawn.normal[2]]
          }
        }
        if (!best || r.t0 < best.distance) {
          // on a member cast in the wall the ray meets the member (`castIn`)
          if (p.castIn) {
            const point = vec.madd(origin, d, r.t0)
            const normal = copyOf(r.n)
            const member = castMemberAt(o, { p, point, normal, dir: d, pathLen: r.t1 - r.t0 }, origin, d)
            best = member ? keepBest(into, o.id, member.p.spec.id, member.point, member.normal, r.t0, member.pathLen) : keepBest(into, o.id, p.spec.id, point, normal, r.t0, r.t1 - r.t0)
          } else {
            rayPoint[0] = origin[0] + d[0] * r.t0
            rayPoint[1] = origin[1] + d[1] * r.t0
            rayPoint[2] = origin[2] + d[2] * r.t0
            best = keepBest(into, o.id, p.spec.id, rayPoint, r.n, r.t0, r.t1 - r.t0)
          }
        }
      }
    }
    const hosted = worldOnly ? NO_IMPLS : scope ? scope.impls : implsInOrder()
    for (let ii = 0; ii < hosted.length; ii++) {
      const im = hosted[ii]!
      if (counts) counts.objectVisits++
      // a body with a proxy answers the air by it (`RaycastOptions.bodies`): a few boxes, never its parts or its drawn surface
      const proxy = skip.bodies === 'proxy' || skip.bodies === 'none' ? im.impl.proxy?.() : undefined
      if (proxy) {
        if (skip.bodies === 'none') continue
        const placed = placedProxyOf(im, proxy)
        const far = best ? Math.min(maxDist, best.distance) : maxDist
        if (rayMissesBounds(origin, d, far, placed.bounds) || !rayProxyInto(placed, origin, d, far, proxyHit)) continue
        proxyPoint[0] = origin[0] + d[0] * proxyHit.t
        proxyPoint[1] = origin[1] + d[1] * proxyHit.t
        proxyPoint[2] = origin[2] + d[2] * proxyHit.t
        best = keepBest(into, im.impl.id, PROXY_PART, proxyPoint, proxyHit.normal, proxyHit.t, proxyHit.pathLen, true)
        continue
      }
      // a ray that misses the box around the whole body meets none of its parts (and never pays for its surface): the sweep's scope already culled it
      const boxes = !scope && broadPhase ? implBoxesOf(im) : null
      if (boxes && rayMissesBounds(origin, d, maxDist, boxes.bounds)) continue
      let boxHit: (RayHit & { pathLen: number }) | null = null
      const implParts = scope?.implParts.get(im) ?? im.impl.describe().parts
      // and one that misses a part's box never meets the part: the smoke of a burning car, inside the box of the whole body, tried every part of it (49 thousand a frame
      // in the room); the sweep's probe counts every part it visits, so it keeps the plain scan
      const partBoxes = boxes && !counts && boxes.source === implParts ? boxes.parts : null
      for (let si = 0; si < implParts.length; si++) {
        const ps = implParts[si]!
        if (counts) counts.partVisits++
        if (ignore?.has(`${im.impl.id}\0${ps.id}`)) continue
        if (partBoxes && rayMissesBounds(origin, d, maxDist, partBoxes[si]!)) continue
        if (counts) {
          counts.shapeTests++
          counts.shapeTested.add(im.impl.id)
        }
        const ov = im.poses.get(ps.id)
        const r = rayPartInto(im.position, im.rotation, ps, ov?.q ?? specTurnOf(ps), origin, d, ov?.pos ?? ps.position)
        if (!r || r.t1 < 0 || r.t0 > maxDist) continue
        if (r.t0 < 0) {
          // from inside a box (a round in the cabin): only the impl's own surface says what it meets
          if (precise && im.impl.surfaceRay) boxHit = boxHit ?? { object: im.impl.id, part: ps.id, point: origin, normal: copyOf(r.n), distance: 0, pathLen: r.t1 }
          continue
        }
        if (!boxHit || r.t0 < boxHit.distance) boxHit = { object: im.impl.id, part: ps.id, point: vec.madd(origin, d, r.t0), normal: copyOf(r.n), distance: r.t0, pathLen: r.t1 - r.t0 }
      }
      if (!boxHit) continue
      if (precise && im.impl.surfaceRay) {
        const far = best ? Math.min(maxDist, best.distance) : maxDist
        const implId = im.impl.id
        const s = im.impl.surfaceRay({ origin, direction: d, maxDistance: far, ...(skip.pass !== undefined ? { pass: skip.pass } : {}), ...(ignore ? { ignored: (part: string) => ignore.has(`${implId}\0${part}`) } : {}) })
        if (s && (!best || s.distance < best.distance)) best = keepBest(into, implId, s.part, s.point, s.normal, s.distance, s.pathLen)
      } else if (!best || boxHit.distance < best.distance) best = into ? keepBest(into, boxHit.object, boxHit.part, boxHit.point, boxHit.normal, boxHit.distance, boxHit.pathLen) : boxHit
    }
    return best
  }

  // impl hosting
  const implHit = (im: ImplRT, hit: Hit): HitResult => {
    let h = hit
    if (hit.space === 'local') {
      h = { ...hit, space: 'world', point: toWorld(im.position, im.rotation, hit.point) }
      if (hit.direction) h.direction = rotateVec(im.rotation, hit.direction)
    }
    const start = cur.length
    for (const e of im.impl.hit(h) ?? []) emit(e.time === undefined ? { ...e, time } : e)
    const mine = cur.slice(start)
    const res: HitResult = { object: im.impl.id, damage: 0, penetrated: false, exitEnergy: 0, events: mine, point: hit.point }
    for (const e of mine) {
      if (e.type === 'damage') res.damage += e.amount
      if (e.type === 'hole' && e.hole.through) res.penetrated = true
      if (res.part === undefined && 'part' in e) res.part = (e as { part: string }).part
    }
    return res
  }

  const implJointPos = (im: ImplRT, a: string, b: string): Vec3 | null => {
    const parts = im.impl.describe().parts
    const pa = parts.find((p) => p.id === a), pb = parts.find((p) => p.id === b)
    if (!pa || !pb) return null
    const A = aabbOf(pa.shape, pa.position, quatFromEuler(...(pa.rotation ?? [0, 0, 0])))
    const B = aabbOf(pb.shape, pb.position, quatFromEuler(...(pb.rotation ?? [0, 0, 0])))
    const pos: Vec3 = [0, 0, 0]
    for (let k = 0; k < 3; k++) pos[k] = (Math.max(A.min[k], B.min[k]) + Math.min(A.max[k], B.max[k])) / 2
    return toWorld(im.position, im.rotation, pos)
  }

  /** Find the part a hit lands on: a short ray along `dir`, else the nearest part within `tol`. */
  /**
   * A blow located on a wall where a member is cast in it (`PartRT.castIn`) lands on the member: the wall's box reaches over the pillar that closes its end,
   * so the ray meets the wall first, but there is concrete there, not brick. The member's own entry, or null when the point is clear of every member.
   */
  function castMemberAt(o: ObjRT, at: Loc, origin: Vec3, d: Vec3): Loc | null {
    const cast = at.p.castIn
    if (!cast?.length) return null
    const lp = toLocal(at.p.pos, at.p.q, objLocal(o, at.point))
    // the wall's coat runs over the member too: a blow on the plaster over the pillar is on the pillar
    const coat = (at.p.spec.layers ?? []).reduce((sum, layer) => sum + layer.thickness, 0)
    const reach = CAST_REACH + coat
    for (const b of cast) {
      const q = b.part
      if (isLost(q) || !insideBox(lp, { min: [b.min[0] - reach, b.min[1] - reach, b.min[2] - reach], max: [b.max[0] + reach, b.max[1] + reach, b.max[2] + reach] })) continue
      const r = rayPart(o, q, origin, d)
      if (!r || r.t1 <= 0) continue
      const t0 = Math.max(r.t0, 0)
      return { p: q, point: vec.madd(origin, d, t0), normal: r.t0 >= 0 ? r.n : at.normal, dir: d, pathLen: Math.max(r.t1 - t0, 1e-4) }
    }
    return null
  }

  const locate = (o: ObjRT, point: Vec3, dir: Vec3 | undefined, tol: number, only?: PartRT): Loc | null => {
    const cands = only ? [only] : o.parts
    if (dir && vec.length(dir) > 1e-9) {
      const d = vec.normalize(dir)
      const origin = vec.madd(point, d, -0.05)
      let best: Loc | null = null
      let bestT = Infinity
      let inside: Loc | null = null
      for (const p of cands) {
        if (isLost(p)) continue
        const r = rayPart(o, p, origin, d)
        if (!r) continue
        if (r.t0 >= 0 && r.t0 <= 0.15) {
          if (r.t0 < bestT) {
            bestT = r.t0
            best = { p, point: vec.madd(origin, d, r.t0), normal: r.n, dir: d, pathLen: Math.max(r.t1 - r.t0, 1e-4) }
          }
        } else if (r.t0 < 0 && r.t1 > 0 && !inside) {
          inside = { p, point, normal: vec.scale(d, -1), dir: d, pathLen: Math.max(r.t1 - 0.05, p.thickness) }
        }
      }
      if (best) return castMemberAt(o, best, origin, d) ?? best
      if (inside) return castMemberAt(o, inside, origin, d) ?? inside
    }
    let np: PartRT | null = null
    let nd = Infinity
    for (const p of cands) {
      if (isLost(p)) continue
      const dd = distToPart(o, p, point)
      if (dd < nd) {
        nd = dd
        np = p
      }
    }
    if (!np || nd > tol) return null
    const { c, q } = partXf(o, np)
    const sp = surfacePoint(np.spec.shape, toLocal(c, q, point))
    const normal = rotateVec(q, sp.normal)
    return { p: np, point: toWorld(c, q, sp.point), normal, dir: dir && vec.length(dir) > 1e-9 ? vec.normalize(dir) : vec.scale(normal, -1), pathLen: np.thickness }
  }

  // -------------------------------------------------------------------------------------------------------------------------------------------
  // Marks on parts
  // -------------------------------------------------------------------------------------------------------------------------------------------

  const markDamaged = (p: PartRT) => {
    if (p.st.status === 'intact') p.st.status = 'damaged'
  }

  const addDent = (o: ObjRT, p: PartRT, wp: Vec3, wn: Vec3, radius: number, depth: number, src?: string) => {
    const dent: Dent = { point: objLocal(o, wp), normal: objLocalDir(o, wn), radius, depth }
    const arr = p.st.dents
    let ni = -1, nd = Infinity
    for (let i = 0; i < arr.length; i++) {
      const dd = vec.distance(arr[i].point, dent.point)
      if (dd < nd) {
        nd = dd
        ni = i
      }
    }
    if (ni >= 0 && (arr.length >= maxDents || nd < arr[ni].radius * 0.6)) {
      arr[ni].depth = Math.min(0.1, Math.max(arr[ni].depth, depth) + depth * 0.3)
      arr[ni].radius = Math.max(arr[ni].radius, radius)
    } else arr.push(dent)
    markDamaged(p)
    emit({ ...base(o, src), type: 'dent', part: p.spec.id, dent, worldPoint: wp })
  }

  const addHole = (o: ObjRT, p: PartRT, wp: Vec3, wn: Vec3, diameter: number, through: boolean, exit?: Vec3, src?: string, round?: Pick<Hole, 'caliber' | 'penetration'>) => {
    const hole: Hole = { point: objLocal(o, wp), normal: objLocalDir(o, wn), diameter, through, ...round }
    p.st.holes.push(hole)
    if (p.st.holes.length > maxHoles) p.st.holes.shift()
    markDamaged(p)
    emit({ ...base(o, src), type: 'hole', part: p.spec.id, hole, worldPoint: wp, ...(exit ? { exitPoint: exit } : {}), ...(p.spec.powder ? { powder: { ...p.spec.powder } } : {}) })
    setStage(o, p, 1, {}, src)
    return hole
  }

  const addCrack = (o: ObjRT, p: PartRT, wp: Vec3, wn: Vec3, length: number, src?: string, stair?: Crack['stair']) => {
    const crack: Crack = { point: objLocal(o, wp), normal: objLocalDir(o, wn), length: Math.min(length, Math.max(p.bound, 0.05)), rays: 5 + Math.floor(rnd() * 5), ...(stair ? { stair } : {}) }
    p.st.cracks.push(crack)
    if (p.st.cracks.length > 16) p.st.cracks.shift()
    markDamaged(p)
    emit({ ...base(o, src), type: 'crack', part: p.spec.id, crack, worldPoint: wp })
    setStage(o, p, 1, {}, src)
  }

  const debris = (o: ObjRT, p: PartRT, kind: DebrisKind, point: Vec3, normal: Vec3, count: number, speed: number, src?: string, material?: MaterialId) =>
    emit({ ...base(o, src), type: 'debris', part: p.spec.id, kind, point, normal, count, speed, ...(material && material !== p.spec.material ? { material } : {}) })

  /** Litres per second out of a hole: 0.1 through a 9 mm hole, 0.5 under pressure, less for a thick liquid once the flow through it turns laminar (about 800 mPa·s). */
  const holeRate = (hole: Hole, pressurized: boolean, viscosity = 1) => ((pressurized ? 0.5 : 0.1) * (hole.diameter / 0.009)) / (1 + Math.max(0, viscosity - 1) / LAMINAR_VISCOSITY)

  // -------------------------------------------------------------------------------------------------------------------------------------------
  // Failure, joints
  // -------------------------------------------------------------------------------------------------------------------------------------------

  const detachEvents = (o: ObjRT, opened: JointRT[], by: 'break' | 'tool' | 'part_lost', src?: string) => {
    for (const j of opened) emit({ ...base(o, src), type: 'detach', joint: j.spec.id, parts: [j.spec.a, j.spec.b], by, groups: o.st.groups.map((g) => [...g]) })
  }

  /**
   * The structure of `o` changed (a part lost, joints opened). Inside an operation (`run`) it is solved once, when something reads it (`settleStructure`) or when the
   * operation ends, and the detach events of every change come out then, in the order the changes happened; outside one, at once.
   */
  const loosened = (o: ObjRT, opened: JointRT[], by: 'break' | 'tool' | 'part_lost', src?: string) => {
    tornAcross(o, opened.filter((j) => ![o.parts[j.ia], o.parts[j.ib]].some((q) => q?.rt.hinges?.some((h) => h.joint === j.spec.id && h.moment > 0))))
    if (runDepth === 0) {
      solveStructure(o)
      recomputeGroups(o)
      detachEvents(o, opened, by, src)
      return
    }
    let changes = pendingStructure.get(o)
    if (!changes) pendingStructure.set(o, (changes = []))
    changes.push({ opened, by, ...(src === undefined ? {} : { src }), ...(blow === undefined ? {} : { blow }) })
  }

  /** Solves `o` if a change waits (`loosened`), before what reads its loads, stresses or groups. */
  const settleStructure = (o: ObjRT) => {
    const changes = pendingStructure.get(o)
    if (!changes) return
    pendingStructure.delete(o)
    solveStructure(o)
    recomputeGroups(o)
    for (const c of changes) if (c.opened.length > 0) pendingDetaches.push({ o, ...c })
  }

  const emitDetaches = () => {
    const outer = blow
    try {
      for (const d of pendingDetaches.splice(0)) {
        blow = d.blow
        detachEvents(d.o, d.opened, d.by, d.src)
      }
    } finally {
      blow = outer
    }
  }

  const settleAllStructure = () => {
    while (pendingStructure.size > 0) for (const o of [...pendingStructure.keys()]) settleStructure(o)
  }

  /**
   * How what lies on a part over a `resting` joint stands, in the object's frame: half its height and its half-widths across (the level axes of its box), or null when it
   * is not a box (it only slides). Remembered per joint.
   */
  const restingStances = new WeakMap<JointRT, RestingStance | null>()
  const restingStance = (o: ObjRT, j: JointRT): RestingStance | null => {
    const known = restingStances.get(j)
    if (known !== undefined) return known
    const a = o.parts[j.ia]
    const b = o.parts[j.ib]
    const upper = a.pos[1] >= b.pos[1] ? a : b
    let stance: RestingStance | null = null
    if (isPlated(upper.spec.shape)) {
      const axes = [0, 1, 2].map((k) => rotateVec(upper.q, [k === 0 ? 1 : 0, k === 1 ? 1 : 0, k === 2 ? 1 : 0]))
      const up = axes.reduce((best, axis, k) => (Math.abs(axis[1]) > Math.abs(axes[best][1]) ? k : best), 0)
      const level = [0, 1, 2].filter((k) => k !== up)
      stance = { halfHeight: upper.dims[up] / 2, across: level.map((k) => ({ x: axes[k][0], z: axes[k][2], half: upper.dims[k] / 2 })) }
    }
    restingStances.set(j, stance)
    return stance
  }

  /**
   * Whether what lies on a part over a `resting` joint goes, with the object tilted so that its up axis leans by `upY` toward (`towardX`, `towardZ`) of its own frame: it
   * slides off past `RESTING_HOLD_COS`, or goes over sooner when it stands narrower that way than it is tall (a book upright on a shelf tipped along the shelf goes at
   * atan(thickness / height), about 10°; tipped toward its spine, only when it slides).
   */
  const restingLetsGo = (o: ObjRT, j: JointRT, tilt: ObjectTilt): boolean => {
    if (tilt.upY < RESTING_HOLD_COS) return true
    const stance = restingStance(o, j)
    if (!stance) return false
    const width = stance.across.reduce((sum, axis) => sum + Math.abs(axis.x * tilt.towardX + axis.z * tilt.towardZ) * axis.half, 0)
    return tilt.upY < Math.cos(Math.atan2(width, stance.halfHeight))
  }

  /** Gravity is all that holds a `resting` joint: tipped past its hold (`restingLetsGo`: the object's up axis leaning away from the world's), what lay on a part falls off. */
  const slideOffResting = (o: ObjRT, rotation: Quat) => {
    const upY = 1 - 2 * (rotation[0] * rotation[0] + rotation[2] * rotation[2])
    if (upY >= 1 - 1e-9) return
    // the world's up in the object's frame: its level part is where the object leans away from
    const worldUp = rotateVec(quat.conjugate(rotation), [0, 1, 0])
    const level = Math.hypot(worldUp[0], worldUp[2])
    const tilt: ObjectTilt = { upY, towardX: -worldUp[0] / level, towardZ: -worldUp[2] / level }
    const opened = o.joints.filter((j) => j.spec.kind === 'resting' && !j.st.open && restingLetsGo(o, j, tilt))
    if (opened.length === 0) return
    run(() => {
      for (const j of opened) {
        j.st.open = true
        j.st.openedBy = 'break'
      }
      loosened(o, opened, 'break')
      collapseCheck(o)
    })
  }

  const checkDestroyed = (o: ObjRT, src?: string) => {
    if (!o.st.destroyed && o.parts.length > 0 && o.parts.every(isLost)) {
      o.st.destroyed = true
      emit({ ...base(o, src), type: 'destroyed' })
    }
  }

  /**
   * Whether a hole of `host` reaches the part's box (object space): the host lost or fallen, its `opening` (a disc in its plane), or a unit knocked out of it.
   * Only the plane counts: a pipe clamped on the outside of a wall is reached by the hole in the wall behind it.
   */
  const holeReaches = (host: PartRT, box: { min: Vec3; max: Vec3 }): boolean => {
    if (isLost(host) || host.st.status === 'collapsed') return true
    const op = host.st.opening
    // no opening and no unit knocked out: no hole to reach the box
    if (!op && !host.st.chipped?.length) return false
    const [u, v] = planeAxes(host.thin)
    const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => toLocal(host.pos, host.q, [i & 1 ? box.max[0] : box.min[0], i & 2 ? box.max[1] : box.min[1], i & 4 ? box.max[2] : box.min[2]]))
    const lo = [0, 1, 2].map((k) => Math.min(...corners.map((c) => c[k]!)))
    const hi = [0, 1, 2].map((k) => Math.max(...corners.map((c) => c[k]!)))
    if (op) {
      const lc = toLocal(host.pos, host.q, op.center)
      if (Math.hypot(clamp(lc[u]!, lo[u]!, hi[u]!) - lc[u]!, clamp(lc[v]!, lo[v]!, hi[v]!) - lc[v]!) <= op.radius + HOLE_SLACK) return true
    }
    return (host.st.chipped ?? []).some((cell) => [u, v].every((k) => cell.center[k]! + cell.size[k]! / 2 + HOLE_SLACK >= lo[k]! && cell.center[k]! - cell.size[k]! / 2 - HOLE_SLACK <= hi[k]!))
  }

  /**
   * The parts embedded in a host (`PartSpec.hostedIn`) that a hole of it reaches now show (`reveal`), and their joint to the host opens: the hole takes its
   * stretch off the host, and the rest of the run stays where it is. What else joins a part (the next stretch of its run) keeps holding it. True when any opened.
   */
  const revealHosted = (o: ObjRT): boolean => {
    const opened: JointRT[] = []
    const shown: PartRT[] = []
    for (const p of o.hosted ?? []) {
      const host = o.byId.get(p.spec.hostedIn!)!
      if (!holeReaches(host, aabbOf(p.spec.shape, p.pos, p.q))) continue
      p.st.exposed = true
      shown.push(p)
      for (const j of o.byPart.get(p.spec.id) ?? []) {
        if (j.st.open || (j.spec.a !== host.spec.id && j.spec.b !== host.spec.id)) continue
        j.st.open = true
        j.st.openedBy = 'break'
        opened.push(j)
      }
    }
    if (shown.length === 0) return false
    o.hosted = o.hosted!.filter((p) => !p.st.exposed)
    if (o.hosted.length === 0) {
      delete o.hosted
      delete o.hostedHosts
    } else {
      o.hostedHosts = new Set(o.hosted.map((p) => p.spec.hostedIn!))
    }
    // it shows before it comes off, so what draws the piece that detaches finds it drawn
    for (const p of shown) emit({ ...base(o), type: 'reveal', part: p.spec.id, host: p.spec.hostedIn! })
    if (opened.length > 0) {
      loosened(o, opened, 'break')
      collapseCheck(o)
    }
    return true
  }

  const revealScratch: ObjRT[] = []
  const updateScratch: ObjRT[] = []
  const revealHostedIn = (): boolean => {
    if (dirtyHosted.size === 0) return false
    hostedRuns++
    for (const o of dirtyHosted) if (objects.get(o.id) !== o) dirtyHosted.delete(o)
    revealScratch.length = 0
    // in world order, as the full scan went: the reveals, and the structure they loosen, keep their order whatever order the marks came in
    if (dirtyHosted.size === 1) for (const o of dirtyHosted) revealScratch.push(o)
    else for (const o of objects.values()) if (dirtyHosted.has(o)) revealScratch.push(o)
    let any = false
    try {
      for (let i = 0; i < revealScratch.length; i++) {
        const o = revealScratch[i]!
        // unmarked one at a time: a reveal that throws leaves the rest marked for the next operation
        if (!dirtyHosted.delete(o) || !o.hosted) continue
        hostedObjects++
        if (revealHosted(o)) any = true
      }
    } finally {
      revealScratch.length = 0
    }
    return any
  }

  const partLost = (o: ObjRT, p: PartRT, src?: string) => {
    markHostedDirty(o, p.spec.id)
    const opened: JointRT[] = []
    for (const j of o.byPart.get(p.spec.id) ?? []) {
      if (j.st.open) continue
      j.st.open = true
      j.st.openedBy = 'part_lost'
      opened.push(j)
    }
    loosened(o, opened, 'part_lost', src)
    collapseCheck(o, src)
    checkDestroyed(o, src)
  }

  /**
   * Distance from a world point to the joint's contact region: the overlap box of the two parts' bounds (or, when they only nearly touch, the box
   * of the gap between them). Measuring to the joint centre would make a thick part untouchable: a blow on a trunk's surface is half the trunk's
   * width away from a joint that sits on its axis.
   */
  const jointReach = (o: ObjRT, j: JointRT, point: Vec3): number => {
    const A = partWorldAabb(o, o.parts[j.ia]), B = partWorldAabb(o, o.parts[j.ib])
    let d2 = 0
    for (let k = 0; k < 3; k++) {
      const lo = Math.min(Math.max(A.min[k], B.min[k]), Math.min(A.max[k], B.max[k]))
      const hi = Math.max(Math.max(A.min[k], B.min[k]), Math.min(A.max[k], B.max[k]))
      const d = point[k] < lo ? lo - point[k] : point[k] > hi ? point[k] - hi : 0
      d2 += d * d
    }
    return Math.sqrt(d2)
  }
  /** The share of a blunt blow a joint takes at `beyond` m past its contact region: whole at it, a half at `BLUNT_JOINT_FALLOFF`, falling as the square past it. */
  const bluntShare = (beyond: number): number => 1 / (1 + (beyond / BLUNT_JOINT_FALLOFF) ** 2)
  /** How far from the contact region a blow still counts: half the smallest dimension of the smaller part, at least 6 cm. */
  const jointReachLimit = (o: ObjRT, j: JointRT): number => {
    const pa = o.parts[j.ia], pb = o.parts[j.ib]
    const small = pa.dims[0] * pa.dims[1] * pa.dims[2] <= pb.dims[0] * pb.dims[1] * pb.dims[2] ? pa : pb
    return Math.max(0.06, 0.5 * Math.min(small.dims[0], small.dims[1], small.dims[2]))
  }

  /** Length of the joint's contact region: the longest side of the overlap box of the two parts' bounds (a wall's bed runs the whole wall). */
  const jointLengths = new WeakMap<JointRT, { readonly pa: PartRT; readonly pb: PartRT; readonly poses: readonly [Vec3, Quat, Vec3, Quat, Vec3, Quat]; readonly length: number }>()
  const jointLength = (o: ObjRT, j: JointRT): number => {
    const pa = o.parts[j.ia], pb = o.parts[j.ib]
    // the length reads the object's pose and the two parts' poses only; each is replaced, never changed in place, when it moves (`setPartPose`, `applySoilPose`)
    const kept = jointLengths.get(j)
    if (kept && kept.pa === pa && kept.pb === pb) {
      const [pos, rot, apos, aq, bpos, bq] = kept.poses
      if (pos === o.st.position && rot === o.st.rotation && apos === pa.pos && aq === pa.q && bpos === pb.pos && bq === pb.q) return kept.length
    }
    const A = partWorldAabb(o, pa), B = partWorldAabb(o, pb)
    let len = 0
    for (let k = 0; k < 3; k++) len = Math.max(len, Math.min(A.max[k], B.max[k]) - Math.max(A.min[k], B.min[k]))
    jointLengths.set(j, { pa, pb, poses: [o.st.position, o.st.rotation, pa.pos, pa.q, pb.pos, pb.q], length: len })
    return len
  }

  /** A joint of a part laid on its foundation (a wall on its ground beam): the bed the whole wall stands on. */
  const onFoundation = (o: ObjRT, j: JointRT): boolean => o.parts[j.ia].spec.structure?.role === 'foundation' || o.parts[j.ib].spec.structure?.role === 'foundation'

  /** The stretches of each long joint blasts and blows have broken, along its length (the mortar bed of a wall), merged: each breaks its own stretch, not the whole bed. */
  const wornStretches = new WeakMap<JointRT, Array<[number, number]>>()
  /**
   * Share of the joint's length the blasts have broken, with the one at `point`: the `span` around where each fell along the joint. Three grenades at three
   * pillars of a wall break three stretches of its bed, not the bed.
   */
  const wornShare = (o: ObjRT, j: JointRT, point: Vec3, span: number): number => {
    const A = partWorldAabb(o, o.parts[j.ia]), B = partWorldAabb(o, o.parts[j.ib])
    const lo = [0, 1, 2].map((k) => Math.max(A.min[k]!, B.min[k]!)), hi = [0, 1, 2].map((k) => Math.min(A.max[k]!, B.max[k]!))
    const axis = [0, 1, 2].reduce((best, k) => (hi[k]! - lo[k]! > hi[best]! - lo[best]! ? k : best), 0)
    const length = hi[axis]! - lo[axis]!
    if (length <= span) return 1
    const at = clamp(point[axis]!, lo[axis]!, hi[axis]!)
    const from = Math.max(lo[axis]!, at - span / 2), to = Math.min(hi[axis]!, at + span / 2)
    // the stretches kept merged: a wall struck again and again where it was struck keeps one stretch there, not one per blow
    const worn: Array<[number, number]> = []
    for (const [a, b] of [...(wornStretches.get(j) ?? []), [from, to] as [number, number]].sort((x, y) => x[0] - y[0])) {
      const last = worn[worn.length - 1]
      if (last && a <= last[1]) last[1] = Math.max(last[1], b)
      else worn.push([a, b])
    }
    wornStretches.set(j, worn)
    let covered = 0, end = -Infinity
    for (const [a, b] of worn) {
      covered += Math.max(0, b - Math.max(a, end))
      end = Math.max(end, b)
    }
    return covered / length
  }

  /** A part that carries nothing (`structure.role` absent or `none`): trim, or any part of a loose thing. */
  const isTrim = (p: PartRT): boolean => (p.spec.structure?.role ?? 'none') === 'none'

  /**
   * Trim held flat on a part that carries by its whole back (`BONDING_JOINTS`: a ceramic tile in its adhesive on a wall, an MDF or wood skirting board nailed to it),
   * of a material that breaks rather than bends: the bond holds every bit of it where it is, so a blow breaks it where it lands. The pieces of the material's own
   * size (`unitsOf`: its `fragmentSize`) around the point come off and the rest stays on the wall, as the units of a wall do; it falls as one only once its bond opens.
   */
  const bondedPlate = (o: ObjRT, p: PartRT): boolean => isPlateTrim(p) && (o.byPart.get(p.spec.id) ?? []).some((j) => !j.st.open && bondsPlate(o, j))

  /**
   * Trim shaped and made to break where it is struck when it is bonded (`bondedPlate`): a plate of a material that breaks rather than bends, wider than one of its
   * pieces. Not glass: its cracks run across the whole pane, glued or not (a mirror on a wall shatters as one).
   */
  const isPlateTrim = (p: PartRT): boolean => {
    if (!isTrim(p) || p.spec.units || p.spec.reinforcement || p.mat.ductility >= 0.5 || p.mat.fracture === 'none' || p.mat.tags?.includes('glass') === true || p.spec.shape.kind !== 'box') return false
    const [u, v] = planeAxes(p.thin)
    return p.dims[p.thin] <= PLATE_ASPECT * Math.min(p.dims[u], p.dims[v]) && gridOf(p).length >= 2
  }

  /**
   * The bond of a plate on the part that carries it (`BONDING_JOINTS`). A blow does not wear it as a whole: the adhesive under the pieces a blow breaks goes with them
   * (`chipUnits`), and the rest of the plate stays bonded; it opens only with its carrier (the wall going) or a tool.
   */
  const bondsPlate = (o: ObjRT, j: JointRT): boolean => {
    if (!BONDING_JOINTS.has(j.spec.kind)) return false
    const a = o.parts[j.ia], b = o.parts[j.ib]
    return (isPlateTrim(a) && !isTrim(b) && backOn(a, b)) || (isPlateTrim(b) && !isTrim(a) && backOn(b, a))
  }

  /** Whether the plate lies with its face on the carrier (the two boxes meet over most of the face both ways), not by an edge or a foot (a pole set in the ground). */
  const backOn = (plate: PartRT, carrier: PartRT): boolean => {
    const A = aabbOf(plate.spec.shape, plate.spec.position, plate.q)
    const B = aabbOf(carrier.spec.shape, carrier.spec.position, carrier.q)
    const face = (k: number): number => (Math.min(A.max[k]!, B.max[k]!) - Math.max(A.min[k]!, B.min[k]!)) / Math.max(A.max[k]! - A.min[k]!, 1e-9)
    // the face's two axes, in the object's frame: the box's two widest sides
    const sides = [0, 1, 2].sort((x, y) => (A.max[y]! - A.min[y]!) - (A.max[x]! - A.min[x]!)).slice(0, 2)
    return sides.every((k) => face(k) >= PLATE_BACK_SHARE)
  }

  /** The share of a bonded plate still on its carrier: what the blows took out of it (`PartRuntime.removed`) is gone from its mass. */
  const bondedShareLeft = (p: PartRT): number => {
    const whole = p.st.mass + (p.rt.removed ?? 0)
    return whole > 0 ? p.st.mass / whole : 0
  }

  /** What a blow left of a bonded plate: its hit points follow the face left on the wall, and a remnant under `BONDED_REMNANT` comes off broken. */
  const settleBonded = (o: ObjRT, p: PartRT, origin: Vec3 | null, dir: Vec3 | null, src?: string) => {
    if (isLost(p)) return
    const share = bondedShareLeft(p)
    p.st.hp = Math.max(1, Math.min(p.st.hp, p.st.maxHp * share))
    if (share < BONDED_REMNANT) failPart(o, p, origin, dir, 0, 4, src)
  }

  /** The joint of an embedded part to its host, while no hole has reached the part: only that hole opens it (`revealHosted`). */
  const holdsEmbedded = (o: ObjRT, j: JointRT): boolean => {
    const a = o.parts[j.ia], b = o.parts[j.ib]
    return (a.embedded === true && a.spec.hostedIn === b.spec.id && a.st.exposed !== true) || (b.embedded === true && b.spec.hostedIn === a.spec.id && b.st.exposed !== true)
  }

  /**
   * Wears the joints of `p` by `amount`. `span` (metres) is how much of a joint's length the blow reaches: a joint longer than that takes only its share
   * (a bullet loosens the mortar bed under it, not the whole bed of a ten-metre wall), so a row of shots does not bring a wall down. A blow breaks at
   * most that stretch: however hard, it takes no more than its share of the joint's strength, so the bed of a wall gives way once blows broke it all along.
   */
  const wearJoints = (o: ObjRT, p: PartRT, amount: number, near?: Vec3, radius = 0.06, src?: string, split = false, span?: number, blast?: { point: Vec3; reach: number }, blow?: Vec3) => {
    if (amount <= 0) return
    const mine = o.byPart.get(p.spec.id)
    if (!mine) return
    if (split) {
      let closed = 0
      for (const j of mine) if (!j.st.open) closed++
      if (closed > 0) amount /= closed
    }
    for (const j of mine) {
      if (j.st.open) continue
      // the rebar of a reinforced part (a cage, or the tension steel of `structure.rebar`) ties it to the next one: blows do not wear it, only a torch
      // or a saw cuts it (or the part itself giving way)
      if (j.spec.kind === 'rebar' && (isReinforced(o.parts[j.ia].spec) || isReinforced(o.parts[j.ib].spec))) continue
      if (holdsEmbedded(o, j)) continue
      if (bondsPlate(o, j)) continue
      if (near && jointReach(o, j, near) > Math.max(radius, jointReachLimit(o, j))) continue
      // a blast shakes loose only the joints near it: the trim fixed on a part (a baseboard, a paving slab) and the ends of a long member alike
      if (blast && jointReach(o, j, blast.point) > Math.max(blast.reach, jointReachLimit(o, j))) continue
      // a blow is taken where it lands: a joint past the contact region takes less of it the farther it is (a knock at the foot of a trunk leaves its crown, 6 m up, on)
      const shaken = blow ? amount * bluntShare(Math.max(0, jointReach(o, j, blow) - jointReachLimit(o, j))) : amount
      // a blow takes a stretch of a bed of a wall laid in units (`laidInUnits`) whichever side of it is struck, the wall or the bond beam on it; any other joint it wears whole
      const stretch = blow && !laidInUnits(o.parts[j.ia].spec) && !laidInUnits(o.parts[j.ib].spec) ? undefined : span
      j.st.hp -= stretch === undefined ? shaken : Math.min(shaken, j.st.maxHp) * Math.min(1, stretch / Math.max(jointLength(o, j), 1e-6))
      // the bed of a wall on its foundation holds while most of its length is whole: blasts at a few places along it break those stretches, not the bed
      if (j.st.hp <= 0 && blast && span !== undefined && onFoundation(o, j) && wornShare(o, j, blast.point, span) < JOINT_OPEN_SHARE) j.st.hp = Math.min(j.st.maxHp, 1)
      // so do the beds of a wall laid in units (on its ground beam, under its bond beam) under blows: a pole that fell against the end of a 10 m garden wall tore both
      // its beds whole, and the whole wall went over
      if (j.st.hp <= 0 && blow && stretch !== undefined && wornShare(o, j, blow, stretch) < JOINT_OPEN_SHARE) j.st.hp = Math.min(j.st.maxHp, 1)
      if (j.st.hp <= 0) {
        j.st.hp = 0
        j.st.open = true
        j.st.openedBy = 'break'
        loosened(o, [j], 'break', src)
        collapseCheck(o, src)
      }
    }
  }

  /**
   * Whether a thin non-structural masonry lining (`<= 2 cm`) sits bonded flat (`BONDING_JOINTS`) against a solid masonry backing (`>= 4x` thicker along `p.thin`),
   * so it bears on its backing rather than flexing across its face like an unsupported plate under distant blast overpressure.
   */
  const isBackedMasonryLining = (o: ObjRT, p: PartRT): boolean => {
    if (o.hasStructure || p.spec.units || p.spec.reinforcement || !p.mat.tags?.includes('masonry')) return false
    const a = aabbOf(p.spec.shape, p.pos, p.q)
    const axisLocal: Vec3 = [0, 0, 0]
    axisLocal[p.thin] = 1
    const dir = rotateVec(p.q, axisLocal)
    const thinAxis: 0 | 1 | 2 = Math.abs(dir[0]) >= Math.abs(dir[1]) && Math.abs(dir[0]) >= Math.abs(dir[2]) ? 0 : Math.abs(dir[1]) >= Math.abs(dir[2]) ? 1 : 2
    const t = a.max[thinAxis]! - a.min[thinAxis]!
    if (t <= 0 || t > 0.02) return false
    const mine = o.byPart.get(p.spec.id)
    if (!mine) return false
    const [u, v] = planeAxes(thinAxis)
    for (const j of mine) {
      if (j.st.open || !BONDING_JOINTS.has(j.spec.kind)) continue
      const partner = o.parts[j.ia] === p ? o.parts[j.ib] : o.parts[j.ia]
      if (isLost(partner) || !partner.mat.tags?.includes('masonry')) continue
      const b = aabbOf(partner.spec.shape, partner.pos, partner.q)
      if (b.max[thinAxis]! - b.min[thinAxis]! < t * 4) continue
      const tGap = Math.max(0, Math.max(a.min[thinAxis]! - b.max[thinAxis]!, b.min[thinAxis]! - a.max[thinAxis]!))
      if (tGap <= 0.015 && Math.min(a.max[u]!, b.max[u]!) > Math.max(a.min[u]!, b.min[u]!) && Math.min(a.max[v]!, b.max[v]!) > Math.max(a.min[v]!, b.min[v]!)) return true
    }
    return false
  }

  /**
   * Opens close-range `mortar` joints on discrete masonry blocks when the reflected blast force (`pressure * loaded`) overcomes the tensile bond
   * of its mortar beds (`mortar.failureMPa * total shared face area`), freeing individual bricks/blocks to tumble without magic wear constants.
   */
  const wearMasonryMortarByBlast = (o: ObjRT, p: PartRT, pressure: number, loaded: number, point: Vec3, reach: number, src?: string): void => {
    const mine = o.byPart.get(p.spec.id)
    if (!mine) return
    const mortarMPa = materials.get('mortar')?.failureMPa
    if (mortarMPa === undefined) return
    const pBox = aabbOf(p.spec.shape, p.pos, p.q)
    const active: Array<{ j: JointRT; area: number }> = []
    let totalArea = 0
    for (const j of mine) {
      if (j.st.open || j.spec.kind !== 'mortar') continue
      const partner = o.parts[j.ia] === p ? o.parts[j.ib] : o.parts[j.ia]
      if (!partner.mat.tags?.includes('masonry')) continue
      if (jointReach(o, j, point) > Math.max(reach, jointReachLimit(o, j))) continue
      const area = sharedFaceArea(pBox, aabbOf(partner.spec.shape, partner.pos, partner.q))
      if (area <= 0) continue
      active.push({ j, area })
      totalArea += area
    }
    if (totalArea <= 0) return
    const loadRatio = (pressure * loaded) / (mortarMPa * 1e6 * totalArea)
    if (loadRatio <= 1) return
    const opened: JointRT[] = []
    for (const { j } of active) {
      j.st.hp -= (loadRatio - 1) * j.st.maxHp
      if (j.st.hp <= 0) {
        j.st.hp = 0
        j.st.open = true
        j.st.openedBy = 'break'
        opened.push(j)
      }
    }
    if (opened.length > 0) {
      loosened(o, opened, 'break', src)
      collapseCheck(o, src)
    }
  }

  /**
   * A blow that stops the object's own motion (`stopMotion`: a loose piece landing, a piece thrown into a wall) stops every unit of its laid masonry with it: each
   * mortar joint takes the inertia of the unit it holds and lets go when that passes its bond (`bond-impact.ts`). A body of brick laid on mortar does not land as one
   * slab: it comes apart at its joints into bricks and the clumps whose joints held. So does masonry of whole blocks bonded by mortar joints (a wall of brick
   * parts, the class `wearMasonryMortarByBlast` opens). An object still anchored is not moving as a whole and is left as it is, but for a piece cut
   * off another (`splitGroup`): a piece that lands is moving, and the anchored course it took with it holds nothing.
   */
  const stopOwnMotion = (o: ObjRT, energy: number, direction: Vec3, src?: string) => {
    const kept = o.parts.filter((p) => !isLost(p))
    if (energy <= 0 || (!o.loose && kept.some((p) => p.anchored))) return
    const isBonded = (p: PartRT): boolean => isLaidMasonry(p) || (!o.hasStructure && !p.spec.units && !p.spec.reinforcement && p.mat.tags?.includes('masonry') === true)
    const mass = kept.reduce((sum, p) => sum + p.st.mass, 0)
    const boxes = new Map(kept.map((p) => [p, partWorldAabb(o, p)]))
    let length = 0
    for (let k = 0; k < 3; k++) length += (Math.max(...kept.map((p) => boxes.get(p)!.max[k])) - Math.min(...kept.map((p) => boxes.get(p)!.min[k]))) * Math.abs(direction[k])
    const opened: JointRT[] = []
    for (const j of o.joints) {
      if (j.st.open || j.spec.kind !== 'mortar') continue
      const a = o.parts[j.ia], b = o.parts[j.ib]
      if (!boxes.has(a) || !boxes.has(b) || !isBonded(a) || !isBonded(b)) continue
      const bond = a.mat.strength?.tensileMPa !== undefined && (b.mat.strength?.tensileMPa ?? Infinity) >= a.mat.strength.tensileMPa ? a.mat : b.mat
      if (bond.strength?.tensileMPa === undefined || bond.strength.elasticGPa === undefined) continue
      const deceleration = stopDeceleration(energy, mass, impactDuration(Math.max(length, 1e-3), bond.strength.elasticGPa, bond.density))
      if (!bondBreaks(Math.min(a.st.mass, b.st.mass), deceleration, sharedFaceArea(boxes.get(a)!, boxes.get(b)!), bond.strength.tensileMPa)) continue
      j.st.hp = 0
      j.st.open = true
      j.st.openedBy = 'break'
      opened.push(j)
    }
    if (opened.length > 0) loosened(o, opened, 'break', src)
  }

  // -------------------------------------------------------------------------------------------------------------------------------------------
  // Damage stages: spall, breach, reinforcement cage
  // -------------------------------------------------------------------------------------------------------------------------------------------

  const setStage = (o: ObjRT, p: PartRT, stage: DamageStage, extra: { opening?: { center: Vec3; radius: number }; fragments?: Fragment[] } = {}, src?: string) => {
    if (!p.staged || (p.st.stage ?? 0) >= stage) return
    p.st.stage = stage
    emit({ ...base(o, src), type: 'stage', part: p.spec.id, stage, ...extra })
  }

  /** The face code (`faceCode`) of the face of the part a world outward normal points out of: +/-1 across the thin axis, +/-2 and +/-3 across the others. */
  const faceOf = (o: ObjRT, p: PartRT, worldNormal: Vec3): number => faceOfNormal(p.layers, p.thin, rotateVec(quat.conjugate(partXf(o, p).q), worldNormal))

  /**
   * The `normal` a `spall` of a face across a thick axis carries (world outward normal of that face, any of the six of a part covered all round); the
   * faces across the thin axis carry none, the renderer finds them from the drawn box.
   */
  const spallNormal = (o: ObjRT, p: PartRT, face: number): { normal?: Vec3 } => {
    if (Math.abs(face) === 1) return {}
    const local: Vec3 = [0, 0, 0]
    local[faceAxis(p.thin, face)] = face > 0 ? 1 : -1
    return { normal: rotateVec(partXf(o, p).q, local) }
  }

  /**
   * A hit that lands on or at the edge of a torn patch of a coat that tears (cloth, paper) tears it further: the patch grows by the hit's own patch
   * (areas add), reaches the hit, and stays centred where it was, never past the area of the face it is on.
   */
  const widenTear = (o: ObjRT, p: PartRT, torn: TornPatch, lp: Vec3, normal: Vec3, radius: number, src?: string) => {
    const spalls = p.rt.spalls!
    const s = spalls[torn.spall]!
    const axis = faceAxis(p.thin, s[1])
    const faceArea = p.dims.reduce((area, size, k) => (k === axis ? area : area * size), 1)
    const reach = Math.hypot(lp[0] - s[2], lp[1] - s[3], lp[2] - s[4])
    const r = Math.min(Math.sqrt(faceArea / Math.PI), Math.max(Math.sqrt(s[5] * s[5] + radius * radius), reach))
    if (r <= s[5]) return
    spalls[torn.spall] = [s[0], s[1], s[2], s[3], s[4], r]
    markDamaged(p)
    const centre = toWorld(o.st.position, o.st.rotation, [s[2], s[3], s[4]])
    emit({ ...base(o, src), type: 'spall', part: p.spec.id, layer: torn.layer.index, point: centre, area: Math.PI * r * r, ...spallNormal(o, p, s[1]) })
    debris(o, p, torn.layer.mat.hitDebris, toWorld(o.st.position, o.st.rotation, lp), normal, 5, 2, src, torn.layer.mat.id)
  }

  /**
   * The outer coat at a hit comes off in a patch of `radius`, or tears further where it is already torn. `tearRadius` is the patch a coat that tears
   * (cloth, paper) loses to the blow, when it is not `radius`: a round punches a hole in cloth about its own width, it does not flake off a crater of it as
   * from plaster (a hit within `radius` of a tear still runs into the tear).
   */
  const spallOuter = (o: ObjRT, p: PartRT, wp: Vec3, face: number, normal: Vec3, radius: number, src?: string, tearRadius = radius) => {
    if (p.layers.length === 0) return
    const lp = objLocal(o, wp)
    const torn = tornPatchAt(p.layers, p.rt.spalls, face, lp, radius)
    if (torn) return widenTear(o, p, torn, lp, normal, tearRadius, src)
    const layer = outerLayer(p.layers, p.rt.spalls, face, lp)
    if (!layer) return
    const patch = layer.mat.fracture === 'tear' ? tearRadius : radius
    const spalls = (p.rt.spalls ??= [])
    spalls.push([layer.index, face, lp[0], lp[1], lp[2], patch])
    if (spalls.length > MAX_SPALLS) spalls.shift()
    markDamaged(p)
    emit({ ...base(o, src), type: 'spall', part: p.spec.id, layer: layer.index, point: wp, area: Math.PI * patch * patch, ...spallNormal(o, p, face) })
    debris(o, p, layer.mat.hitDebris, wp, normal, 5, 2, src, layer.mat.id)
    setStage(o, p, 1, {}, src)
  }

  /**
   * A crater in the bare surface of a part (concrete): the surface around the hit flakes off with its dust, drawn as a spall of the core (`layer` -1), on the face
   * the round hit (`normal`, world): a square pillar has no thin axis to find it by, and a crater laid on the guessed face was laid nowhere (bugs-rua R34).
   */
  const crater = (o: ObjRT, p: PartRT, wp: Vec3, normal: Vec3, radius: number, src?: string, depth?: number) => {
    markDamaged(p)
    emit({ ...base(o, src), type: 'spall', part: p.spec.id, layer: -1, point: wp, area: Math.PI * radius * radius, normal: [normal[0], normal[1], normal[2]], ...(depth !== undefined ? { depth } : {}) })
    debris(o, p, p.mat.breakDebris, wp, normal, 6, 1.5, src)
    setStage(o, p, 1, {}, src)
  }

  const insideOpening = (o: ObjRT, p: PartRT, objectPoint: Vec3): boolean => !!p.st.opening && inDiscOf(p, p.st.opening, objectPoint)

  /** The point (object frame) is in the open part of one of the part's `apertures`: a ray that enters there passes, unless it lands on a bar. */
  const throughAperture = (p: PartRT, objectPoint: Vec3): boolean => {
    const [u, v] = planeAxes(p.thin)
    const lp = toLocal(p.pos, p.q, objectPoint)
    return (p.spec.apertures ?? []).some((ap) => {
      const du = lp[u] - (ap.offset?.[0] ?? 0)
      const dv = lp[v] - (ap.offset?.[1] ?? 0)
      if (Math.abs(du) > ap.size[0] / 2 || Math.abs(dv) > ap.size[1] / 2) return false
      if (!ap.bars || ap.bars.spacing <= 0) return true
      const along = ap.bars.axis === 0 ? du + ap.size[0] / 2 : dv + ap.size[1] / 2
      return Math.abs(along - Math.round(along / ap.bars.spacing) * ap.bars.spacing) > ap.bars.width / 2
    })
  }

  /** Square metres of wall a blow removes: the volume its damage takes out, over the thickness it crosses. */
  const breachAreaOf = (p: PartRT, damage: number, blast: boolean): number =>
    (damage / (p.mat.hpPerKg * p.mat.density) / Math.max(p.thickness, 0.005)) * (blast ? breachBlastFactor : 1)

  const localHolesOf = (p: PartRT): LocalHole[] =>
    p.st.holes.map((h) => ({ point: toLocal(p.pos, p.q, h.point), normal: rotateVec(quat.conjugate(p.q), h.normal), diameter: h.diameter }))

  const unitsOf = (p: PartRT) => p.spec.units ?? { size: [p.mat.fragmentSize?.[1] ?? 0.2, p.mat.fragmentSize?.[1] ?? 0.2, p.thickness] as Vec3, bond: 'stack' as const }

  /** The length and height of a unit of the part's courses, as its grid lays them (merged units when the wall is too big for one cell a brick). */
  const unitSpan = (p: PartRT): [number, number] => {
    const [u, v] = planeAxes(p.thin)
    const first = gridOf(p)[0]
    const size = unitsOf(p).size
    return first && first.size[u] > size[0] + 1e-6 ? [first.size[u], first.size[v]] : [Math.min(size[0], p.dims[u]), Math.min(size[1], p.dims[v])]
  }

  const FRAGMENT_SHAPE = { shatter: 'shard', splinter: 'splinter', tear: 'scrap' } as const

  /**
   * A block of a material that shatters, split across its face into four shards at a cut a random way off its middle each way (between `SHARD_CUT` of its sides). The cuts
   * come from the block's own place, not the world's stream: the same block breaks the same way, and what the world draws next is not moved by it.
   */
  const shardsOfCell = (cell: UnitCell, u: number, v: number): UnitCell[] => {
    const own = createRng(seedOf(cell.center[0], cell.center[1], cell.center[2]))
    const cu = SHARD_CUT[0] + (SHARD_CUT[1] - SHARD_CUT[0]) * own.next(), cv = SHARD_CUT[0] + (SHARD_CUT[1] - SHARD_CUT[0]) * own.next()
    const out: UnitCell[] = []
    for (const [a0, a1] of [[0, cu], [cu, 1]] as const) for (const [b0, b1] of [[0, cv], [cv, 1]] as const) {
      const size: Vec3 = [cell.size[0], cell.size[1], cell.size[2]]
      const center: Vec3 = [cell.center[0], cell.center[1], cell.center[2]]
      size[u] = cell.size[u] * (a1 - a0)
      size[v] = cell.size[v] * (b1 - b0)
      center[u] = cell.center[u] - cell.size[u] / 2 + cell.size[u] * (a0 + a1) / 2
      center[v] = cell.center[v] - cell.size[v] / 2 + cell.size[v] * (b0 + b1) / 2
      out.push({ ...cell, center, size })
    }
    return out
  }

  /**
   * The way what a blow at `hitW` (world; `c`, `q` the part's world frame) crushes out of `p` at a point of it (part frame) leaves it, when `p` is a member cast round
   * its cage (`wornLocally`: a pillar, a beam, a pole); undefined for any other part. The member's own concrete either side of what is crushed confines it along its axis,
   * the concrete over it (the member's weight and what it carries) keeps it from going up, and what the member bears on (a beam's wall) from going down: it leaves level
   * through the side faces, out of the section, away from the blow, never along the axis, never up or down beyond what the blow's own way `dir` gives it (added by the
   * caller; a block of a beam's underside sent down was driven into the wall block under it, both thrown at once, and the two pushed the beam's whole stack up), and never back against that way: a blow drives what it
   * crushes on, so a block beside a round's path deeper in the member (a gap the rounds opened) goes aside and on, not back out of the face the round came in by. A point in line with the blow across the section goes out of
   * the face nearest it, one in the middle of the section the blow's way; nothing up or along (zero) when that is all there is.
   */
  const memberHeading = (p: PartRT, c: Vec3, q: Quat, hitW: Vec3, dir: Vec3 | null): ((x: Vec3) => Vec3) | undefined => {
    if (!wornLocally(p)) return undefined
    const along = alongOf(p)
    const hitL = toLocal(c, q, hitW)
    const level = (local: Vec3): Vec3 | null => {
      local[along] = 0
      let w = rotateVec(q, local)
      w[1] = 0
      if (dir) w = vec.madd(w, dir, -Math.min(0, vec.dot(w, dir)) / Math.max(vec.dot(dir, dir), 1e-12))
      return vec.length(w) > 1e-6 ? vec.normalize(w) : null
    }
    return (x) => {
      const way = dir ? toLocal([0, 0, 0], q, dir) : ([0, 0, 0] as Vec3)
      return level(vec.sub(x, hitL)) ?? level([x[0], x[1], x[2]]) ?? level(way) ?? [0, 0, 0]
    }
  }

  /**
   * Unit-sized fragments of `cells` (part-local), thrown from `hitW`; the holes that fell on a unit stay on it as `marks`. `inner`: drawn in the colour of
   * the inside of the material (a brick knocked out of its plaster), not the part's paint.
   */
  // `of`: the middle of the block a piece broke from (`bondShells`): it flies the way the blow drove its block, and takes its share of `mass` by its volume, not its face
  const cellFragments = (o: ObjRT, p: PartRT, cells: ReadonlyArray<UnitCell & { turn?: Quat; of?: Vec3 }>, hitW: Vec3, dir: Vec3 | null, speed: number, mass: number, tag: string, inner = false, knownHoles?: readonly LocalHole[], drive = CHIP_DRIVE): Fragment[] => {
    const { c, q } = partXf(o, p)
    const holes = knownHoles ?? (p.st.holes.length > 0 ? localHolesOf(p) : [])
    const [u, v] = planeAxes(p.thin)
    const faceArea = (cell: UnitCell & { of?: Vec3 }) => (cell.of ? cell.size[0] * cell.size[1] * cell.size[2] : cell.size[u] * cell.size[v])
    const total = cells.reduce((sum, cell) => sum + faceArea(cell), 0) || 1
    const shape = p.spec.units ? 'chunk' : FRAGMENT_SHAPE[p.mat.fracture as keyof typeof FRAGMENT_SHAPE] ?? 'chunk'
    // laid units come out whole at their joints: their faces are the units' own, not a broken inside (cast concrete is broken through)
    const laid = !!p.spec.units && p.spec.units.mortar !== p.spec.material
    // a covering that shatters (a ceramic tile on its floor or wall) does not come off in the blocks the world counts it by: each breaks into shards of sizes that vary
    const pieces: ReadonlyArray<UnitCell & { turn?: Quat; of?: Vec3 }> = shape === 'shard' && bondedPlate(o, p) ? cells.flatMap((cell) => shardsOfCell(cell, u, v)) : cells
    const outOfSection = memberHeading(p, c, q, hitW, dir)
    const member = !!outOfSection
    return pieces.map((cell, i) => {
      const cw = toWorld(c, q, cell.center)
      const out = outOfSection ? outOfSection(cell.of ?? cell.center) : vec.normalize(vec.sub(cell.of ? toWorld(c, q, cell.of) : cw, hitW), [0, 1, 0])
      const dv = dir ? vec.normalize(vec.madd(out, dir, drive)) : out
      const k = speed * (0.6 + 0.8 * rnd())
      const marks = marksInBox(cell.center, cell.size, undefined, holes)
      // a laid unit is its own block without the mortar around it (the joint crumbles): the units of one blow come out apart, not face to face with their neighbours
      const size: Vec3 = [cell.size[0], cell.size[1], cell.size[2]]
      if (laid) for (const a of [u, v]) size[a] = Math.max(size[a] * MIN_UNIT_SHARE, size[a] - MORTAR_JOINT)
      return {
        id: `${p.spec.id}#${tag}${i}`, part: p.spec.id, material: p.spec.material, shape, center: cw, size, rotation: cell.turn ? quat.mul(q, cell.turn) : q,
        // (the lift a chip takes off a wall's face: none out of a member, whose concrete gives it no push up; the draw is kept so what follows draws as before)
        velocity: [dv[0] * k, dv[1] * k + (member ? 0 : 0.5) * rnd(), dv[2] * k], angularVelocity: bornSpin(cell.size, 8, rnd),
        mass: (mass * faceArea(cell)) / total, ...(marks.length > 0 ? { marks } : {}), ...(inner && laid ? { unit: true } : inner ? { inner } : {}),
      }
    })
  }

  /**
   * The plaster on the units a blow knocked out: it does not stay on the bricks, it breaks off in flakes a few centimetres across that fly with them
   * (one flake per `PLASTER_FLAKE_AREA` m² of face, at most `MAX_PLASTER_FLAKES`), from each face the plaster is on.
   */
  const plasterFlakes = (o: ObjRT, p: PartRT, cells: readonly UnitCell[], hitW: Vec3, speed: number, tag: string): Fragment[] => {
    const layer = p.layers.find((l) => l.mat.fracture === 'crumble')
    if (!layer || cells.length === 0) return []
    const { c, q } = partXf(o, p)
    const [u, v] = planeAxes(p.thin)
    const faces = thinSidesOf(layer.def)
    const area = cells.reduce((sum, cell) => sum + cell.size[u] * cell.size[v], 0) * faces.length
    const count = Math.min(MAX_PLASTER_FLAKES, Math.ceil(area / PLASTER_FLAKE_AREA))
    // off a member they leave through its faces, as its concrete does (`memberHeading`)
    const heading = memberHeading(p, c, q, hitW, null)
    const out: Fragment[] = []
    for (let i = 0; i < count; i++) {
      const cell = cells[Math.floor(rnd() * cells.length)]!
      const face = faces[i % faces.length]!
      const local: Vec3 = [cell.center[0], cell.center[1], cell.center[2]]
      local[u] += (rnd() - 0.5) * cell.size[u]
      local[v] += (rnd() - 0.5) * cell.size[v]
      local[p.thin] = cell.center[p.thin] + face * (cell.size[p.thin] / 2 - layer.def.thickness / 2)
      const size: Vec3 = [0, 0, 0]
      size[u] = 0.04 + 0.12 * rnd()
      size[v] = 0.03 + 0.09 * rnd()
      size[p.thin] = layer.def.thickness
      const cw = toWorld(c, q, local)
      const out0 = heading ? heading(local) : vec.normalize(vec.sub(cw, hitW), [0, 1, 0])
      const k = speed * (0.4 + 0.9 * rnd())
      out.push({
        id: `${p.spec.id}#${tag}${i}`, part: p.spec.id, material: layer.def.material, shape: 'scrap', center: cw, size, rotation: q,
        velocity: [out0[0] * k, out0[1] * k + (heading ? 0 : 0.5) * rnd(), out0[2] * k], angularVelocity: bornSpin(size, 12, rnd),
        mass: layer.mat.density * size[0] * size[1] * size[2],
      })
    }
    return out
  }

  const worldBars = (o: ObjRT, p: PartRT, bars: ReadonlyArray<readonly [Vec3, Vec3]>): Array<[Vec3, Vec3]> => {
    const { c, q } = partXf(o, p)
    return bars.map(([a, b]) => [toWorld(c, q, a), toWorld(c, q, b)])
  }

  /** A blow that made through damage of `area` m² at `wp` (world): adds up with the earlier ones within the breach radius, and opens the part past its threshold. */
  const addBreach = (o: ObjRT, p: PartRT, wp: Vec3, area: number, energy: number, dir: Vec3 | null, src?: string) => {
    if (!p.staged || area <= 0 || (p.st.stage ?? 0) >= 2 || p.st.stripped || isLost(p)) return
    const lp = objLocal(o, wp)
    const list = (p.rt.breach ??= [])
    list.push([lp[0], lp[1], lp[2], area])
    if (list.length > MAX_SPALLS) list.shift()
    let total = 0
    const sum: Vec3 = [0, 0, 0]
    for (const [x, y, z, a] of list) {
      if (vec.distance([x, y, z], lp) > breachRadius) continue
      total += a
      sum[0] += x * a
      sum[1] += y * a
      sum[2] += z * a
    }
    if (total < (p.spec.breach?.area ?? BREACH_AREA)) return
    openBreach(o, p, [sum[0] / total, sum[1] / total, sum[2] / total], total, energy, dir, src)
  }

  /** The unit grid of a part with `units`, at the cap a breach uses (the same cells every time, so a unit keeps its index). Not saved: it is rebuilt from the spec. */
  const unitGrids = new WeakMap<PartRT, UnitCell[]>()
  /** The point (part-local) lies inside the box, a millimetre in from its faces. */
  function insideBox(point: Vec3, b: { min: Vec3; max: Vec3 }): boolean {
    return [0, 1, 2].every((k) => point[k]! > b.min[k]! + CAST_TOLERANCE && point[k]! < b.max[k]! - CAST_TOLERANCE)
  }

  /**
   * The cast members (parts with `reinforcement`) set in the box of a part laid in units (`units`, none of its own steel): a pillar closing the end of a wall, a
   * lintel or a bond beam inside it. Each is kept on the wall as a part-local box (`PartRT.castIn`).
   */
  function markCastMembers(o: ObjRT, known?: ReadonlyMap<string, readonly CastEntry[]>): void {
    if (known) {
      castFromKnown(o, known)
      return
    }
    // the members sorted by their lowest point, so a wall looks only at the ones that start below its top (a tower has thousands of each)
    const cast = o.parts
      .filter((q) => q.spec.reinforcement)
      .map((q) => ({ q, m: aabbOf(q.spec.shape, q.pos, q.q) }))
      .sort((a, b) => a.m.min[1]! - b.m.min[1]!)
    if (!cast.length) return
    const tallest = Math.max(...cast.map(({ m }) => m.max[1]! - m.min[1]!))
    /** The first member that starts at or above `y`. */
    const firstFrom = (y: number): number => {
      let lo = 0, hi = cast.length
      while (lo < hi) {
        const mid = (lo + hi) >> 1
        if (cast[mid]!.m.min[1]! < y) lo = mid + 1
        else hi = mid
      }
      return lo
    }
    const overlaps = (box: { min: Vec3; max: Vec3 }, m: { min: Vec3; max: Vec3 }): boolean => {
      for (let k = 0; k < 3; k++) if (Math.min(box.max[k]!, m.max[k]!) - Math.max(box.min[k]!, m.min[k]!) <= CAST_TOLERANCE) return false
      return true
    }
    for (const p of o.parts) {
      if (!p.spec.units || p.spec.reinforcement) continue
      const box = aabbOf(p.spec.shape, p.pos, p.q)
      const boxes: { min: Vec3; max: Vec3; part: PartRT }[] = []
      for (let i = firstFrom(box.min[1]! - tallest); i < cast.length; i++) {
        const { q, m } = cast[i]!
        if (m.min[1]! >= box.max[1]! - CAST_TOLERANCE) break
        if (!overlaps(box, m)) continue
        // its corners in the wall's frame
        const min: Vec3 = [Infinity, Infinity, Infinity], max: Vec3 = [-Infinity, -Infinity, -Infinity]
        for (let c = 0; c < 8; c++) {
          const local = toLocal(p.pos, p.q, [c & 1 ? m.max[0]! : m.min[0]!, c & 2 ? m.max[1]! : m.min[1]!, c & 4 ? m.max[2]! : m.min[2]!])
          for (let k = 0; k < 3; k++) {
            min[k] = Math.min(min[k]!, local[k]!)
            max[k] = Math.max(max[k]!, local[k]!)
          }
        }
        boxes.push({ min, max, part: q })
      }
      if (boxes.length) {
        p.castIn = boxes
        o.cast.set(p.spec.id, boxes.map((b) => ({ member: b.part.spec.id, min: b.min, max: b.max })))
      } else delete p.castIn
    }
  }

  /**
   * `markCastMembers` for a half of a split: the members of its walls are those the whole found that are still in it, in the same order (the order of the whole's
   * members by their lowest point; the half's parts keep the whole's order, so its own sort is that subsequence). The boxes are the same numbers: both specs are the same.
   */
  function castFromKnown(o: ObjRT, known: ReadonlyMap<string, readonly CastEntry[]>): void {
    for (const p of o.parts) {
      if (!p.spec.units || p.spec.reinforcement) continue
      const kept: CastEntry[] = []
      const boxes: { min: Vec3; max: Vec3; part: PartRT }[] = []
      for (const entry of known.get(p.spec.id) ?? []) {
        const part = o.byId.get(entry.member)
        if (!part) continue
        kept.push(entry)
        boxes.push({ min: entry.min, max: entry.max, part })
      }
      if (boxes.length) {
        p.castIn = boxes
        o.cast.set(p.spec.id, kept)
      } else delete p.castIn
    }
  }

  /**
   * How deep the blocks of a member worn where it is hit are cast (`wornLocally`): as deep as they are wide across its face (the lesser of `units.size[0]` and
   * `[1]`), so the grid is layered across its thickness (`unitGrid`) in blocks as wide as those across its width. A tube's are as deep as its wall (`units.size[2]`). Cast as deep as the member (`units.size[2]`),
   * a charge on the face across its thin axis met every block of the section at once and one on the other face a single row: the same charge cut it from one
   * side and not from the other.
   */
  const unitDepth = (p: PartRT): number | undefined => (wornLocally(p) ? (ringOf(p) ? unitsOf(p).size[2] : Math.min(unitsOf(p).size[0], unitsOf(p).size[1])) : undefined)

  /** A solid member worn where it is hit: its grid is shared out evenly across its section (`unitGrid`'s `even`). A tube keeps the grid its wall is picked from (`ringCells`). */
  const solidMember = (p: PartRT): boolean => wornLocally(p) && !ringOf(p)

  const gridOf = (p: PartRT): UnitCell[] => {
    let grid = unitGrids.get(p)
    if (!grid) unitGrids.set(p, (grid = ringCells(p, unitGrid(p.dims, p.thin, unitsOf(p), BREACH_GRID_CAP, unitDepth(p), solidMember(p)))))
    return grid
  }

  /**
   * The blocks of a tube (`ringOf`) are only those of its wall: a block whose middle lies within a quarter of a block of the ring stays, the ones in the bore and outside
   * the round are no concrete. A solid part keeps its whole grid.
   */
  const ringCells = (p: PartRT, grid: UnitCell[]): UnitCell[] => {
    const ring = ringOf(p)
    if (!ring) return grid
    return grid.filter((cell) => {
      const r = offAxis(cell.center)
      const slack = Math.min(cell.size[0], cell.size[2]) / 4
      return r >= ring.inner - slack && r <= ring.outer + slack
    })
  }

  /** The cells of the part's grid where a member is cast in it (`PartRT.castIn`): no unit is laid there, so none comes out; the member holds what is beside it. */
  const castCellSets = new WeakMap<PartRT, Set<number>>()
  const castCells = (p: PartRT): Set<number> => {
    let set = castCellSets.get(p)
    if (!set) {
      const cast = p.castIn ?? []
      set = new Set(cast.length ? gridOf(p).flatMap((cell, i) => (cast.some((b) => insideBox(cell.center, b)) ? [i] : [])) : [])
      castCellSets.set(p, set)
    }
    return set
  }
  /** A unit of the part's grid is laid there (not where a member is cast) and still in the wall. */
  const laidAt = (p: PartRT, worn: Readonly<Record<number, number>> | undefined, i: number): boolean => worn?.[i] !== -1 && !castCells(p).has(i)

  /**
   * A ray that meets the box of a part where units came out of it (`PartState.chipped`): it goes on through the cells that are gone to the face of what
   * is left, which it meets there (the side of the gap it reaches, its normal facing the ray), or out of the part (`through`). Null when the ray meets the
   * part's box on material still there. Without it a round fired into the corner a burst took off a pillar strikes the corner's old face in the air, and
   * its mark hangs there (the hole the house renderer draws is where the concrete was).
   */
  const pastChips = (o: ObjRT, p: PartRT, origin: Vec3, d: Vec3, t0: number, t1: number): { t: number; n: Vec3 } | 'through' | null => {
    const chipped = p.st.chipped
    if (!chipped?.length) return null
    const toPart = quat.conjugate(p.q)
    const lo = toLocal(p.pos, p.q, objLocal(o, origin))
    const ld = rotateVec(toPart, objLocalDir(o, d))
    const EPS = 1e-4
    // only the blocks out whose height (along the wall's rows) the ray's span reaches: every point it asks about lies on the span, so the first block met is the same,
    // and a ray past a pole's gaps no longer tries each of the hundreds a burst took out at every step (in order, so a point on two blocks' face picks as before)
    const v = planeAxes(p.thin)[1]
    const vFrom = Math.min(lo[v] + ld[v] * t0, lo[v] + ld[v] * t1) - SPAN_SLACK, vTo = Math.max(lo[v] + ld[v] * t0, lo[v] + ld[v] * t1) + SPAN_SLACK
    const cells = chipped.filter((c) => c.center[v] + c.size[v] / 2 >= vFrom && c.center[v] - c.size[v] / 2 <= vTo)
    const counts = sweepCounts
    if (counts) counts.blockTests += chipped.length
    const ring = ringOf(p)
    let t = t0
    let axis = -1
    // where the ray last came out of a tube's bore onto its far wall (`ringOf`): the face it meets there looks at the axis
    let bore: Vec3 | null = null
    for (let step = 0; step < 2 * cells.length + 2; step++) {
      const at = vec.madd(lo, ld, t + EPS)
      if (counts) counts.blockTests += cells.length
      const cell = cells.find((c) => Math.abs(at[0] - c.center[0]) <= c.size[0] / 2 && Math.abs(at[1] - c.center[1]) <= c.size[1] / 2 && Math.abs(at[2] - c.center[2]) <= c.size[2] / 2)
      if (!cell) {
        // past a gap in a tube's wall the ray is in its bore: it crosses it to the far wall, where it meets the concrete (or another gap)
        // (the wall's blocks are square, the ring is round: past the last block out the ray may stand where no block of the wall is laid, in the bore all the same)
        const out = ring && offAxis(at) < ring.outer && !inStandingBlock(p, at) ? boreExit(lo, ld, ring.inner) : null
        if (out === null) break
        if (out >= t1 - EPS) return 'through'
        t = out + 2 * EPS
        bore = vec.madd(lo, ld, t)
        axis = -1
        continue
      }
      bore = null
      // where the ray leaves this cell: the nearest of the three far faces
      let out = Infinity
      for (let a = 0; a < 3; a++) {
        if (Math.abs(ld[a]) < 1e-9) continue
        const face = cell.center[a] + Math.sign(ld[a]) * cell.size[a] / 2
        const ta = (face - lo[a]) / ld[a]
        if (ta < out) {
          out = ta
          axis = a
        }
      }
      if (!Number.isFinite(out) || out >= t1 - EPS) return 'through'
      // just past the face, in what is left (a point on it would still count as in the gap)
      t = out + 2 * EPS
    }
    if (bore) {
      const r = offAxis(bore) || 1
      return { t, n: rotateVec(o.st.rotation, rotateVec(p.q, [-bore[0] / r, 0, -bore[2] / r])) }
    }
    if (axis < 0) return null
    const local: Vec3 = [0, 0, 0]
    local[axis] = -Math.sign(ld[axis])
    return { t, n: rotateVec(o.st.rotation, rotateVec(p.q, local)) }
  }

  /**
   * A ray that starts inside the round of a tube (`ringOf`, `r`: in its bore, or in its wall heading for the bore): it enters the part where it comes out of the bore onto the
   * face of the far wall, the face looking at the axis.
   */
  const inBore = (o: ObjRT, p: PartRT, origin: Vec3, d: Vec3, r: { t0: number; t1: number; n: Vec3 }): void => {
    const ring = ringOf(p)
    if (!ring) return
    const lo = toLocal(p.pos, p.q, objLocal(o, origin))
    const ld = rotateVec(quat.conjugate(p.q), objLocalDir(o, d))
    // from in the wall itself (a ray that starts inside the concrete leaves it, as from any part) the bore is still ahead when the line crosses it
    const t = boreExit(lo, ld, ring.inner)
    if (t === null || t <= 0 || t >= r.t1) return
    const at = vec.madd(lo, ld, t)
    const radius = offAxis(at) || 1
    r.t0 = t
    r.n = rotateVec(o.st.rotation, rotateVec(p.q, [-at[0] / radius, 0, -at[2] / radius]))
  }

  /** How far along `d` a round that entered a tube's wall at `entry` (world) crosses it: to the bore from outside, out of the round from the bore. Null for a solid part. */
  const tubeCrossing = (o: ObjRT, p: PartRT, entry: Vec3, d: Vec3): number | null => {
    const ring = ringOf(p)
    if (!ring) return null
    const lo = toLocal(p.pos, p.q, objLocal(o, entry))
    const ld = rotateVec(quat.conjugate(p.q), objLocalDir(o, d))
    const a = ld[0] * ld[0] + ld[2] * ld[2]
    if (a < 1e-12) return null
    const b = 2 * (lo[0] * ld[0] + lo[2] * ld[2])
    const root = (radius: number, far: boolean): number | null => {
      const disc = b * b - 4 * a * (lo[0] * lo[0] + lo[2] * lo[2] - radius * radius)
      return disc < 0 ? null : (-b + (far ? 1 : -1) * Math.sqrt(disc)) / (2 * a)
    }
    // from outside, the near root of the bore (a round past its edge, missing the bore, goes on to the far side of the round)
    const intoBore = offAxis(lo) >= ring.inner - 1e-6 ? root(ring.inner, false) : null
    if (intoBore !== null && intoBore > 0) return intoBore
    return root(ring.outer, true)
  }

  /** Whether a point (part frame) lies in a block of the part that is still there. */
  const inStandingBlock = (p: PartRT, lp: Vec3): boolean => {
    const gone = p.rt.chips ?? {}
    const grid = gridOf(p)
    const counts = sweepCounts
    // only the rows of the grid at the point's height (`unitRowsWithin`): a block of another row cannot hold it. Asked at every step of a ray in a pole's bore, the
    // whole wall's blocks were 70% of a sweep in the RPG's blast at the pole
    for (const [from, to] of unitRowsWithin(grid, p.thin, lp, 0)) {
      if (counts) counts.blockTests += to - from
      for (let i = from; i < to; i++) {
        const c = grid[i]!
        if (gone[i] !== -1 && Math.abs(lp[0] - c.center[0]) <= c.size[0] / 2 && Math.abs(lp[1] - c.center[1]) <= c.size[1] / 2 && Math.abs(lp[2] - c.center[2]) <= c.size[2] / 2) return true
      }
    }
    return false
  }

  /** How far along `ld` from `lo` (part frame) a line inside a tube's bore of radius `inner` reaches its wall again: the far root round the axis (y); null along the axis. */
  const boreExit = (lo: Vec3, ld: Vec3, inner: number): number | null => {
    const a = ld[0] * ld[0] + ld[2] * ld[2]
    if (a < 1e-12) return null
    const b = 2 * (lo[0] * ld[0] + lo[2] * ld[2])
    const c = lo[0] * lo[0] + lo[2] * lo[2] - inner * inner
    const disc = b * b - 4 * a * c
    return disc < 0 ? null : (-b + Math.sqrt(disc)) / (2 * a)
  }

  /** Where a ray into the gaps a member's cover left meets its core: through the gap as `pastChips` goes, but never past the cover's depth into the member. */
  const coreBehind = (o: ObjRT, p: PartRT, origin: Vec3, d: Vec3, t0: number, t1: number): { t: number; n: Vec3 } | 'through' | null => {
    const gap = pastChips(o, p, origin, d, t0, t1)
    // a tube has no core behind its cover: through a gap in its wall is its bore, and past it the far wall (`pastChips`)
    if (ringOf(p)) return gap
    const core = Math.min(t1, t0 + REBAR_COVER)
    if (gap === null || (gap !== 'through' && gap.t <= core)) return gap
    return { t: core, n: vec.scale(d, -1) }
  }

  /** The point (part frame) is inside one of the units knocked out of the part. */
  const inGap = (p: PartRT, lp: Vec3): boolean =>
    (p.st.chipped ?? []).some((c) => Math.abs(lp[0] - c.center[0]) <= c.size[0] / 2 && Math.abs(lp[1] - c.center[1]) <= c.size[1] / 2 && Math.abs(lp[2] - c.center[2]) <= c.size[2] / 2)

  /** The object-local point falls in a unit that was knocked out of the part (`PartState.chipped`). */
  /**
   * A block of a member's concrete that broke off is its cover: the core between the bars is still behind it, and takes the rounds (and anything that flies
   * at it) until the member is cut there. `lp`: a point in the part's frame.
   */
  const coreStands = (p: PartRT, lp: Vec3): boolean => {
    if (!p.spec.reinforcement || !isMember(memberDims(p), p.spec.structure?.role) || p.st.stripped) return false
    const along = alongOf(p)
    const bands = Math.max(1, Math.round(p.dims[along] / MEMBER_BAND))
    const band = clamp(Math.floor(((lp[along] + p.dims[along] / 2) / p.dims[along]) * bands), 0, bands - 1)
    return (p.rt.bands?.[band] ?? 0) < MEMBER_CUT_LOSS
  }

  const insideChip = (p: PartRT, objectPoint: Vec3): boolean => {
    const cells = p.st.chipped
    if (!cells?.length) return false
    const [u, v] = planeAxes(p.thin)
    const lp = toLocal(p.pos, p.q, objectPoint)
    if (coreStands(p, lp)) return false
    return cells.some((c) => Math.abs(lp[u] - c.center[u]) <= c.size[u] / 2 && Math.abs(lp[v] - c.center[v]) <= c.size[v] / 2)
  }

  /**
   * A round on a reinforced member wears its section where it lands (`MEMBER_CRATER_CALIBRES`, `MEMBER_CUT_LOSS`): returns false for any other part, which
   * takes the shot unit by unit (`chipUnits`). Past the cover the bars show there; the block of concrete the craters dug across breaks off (`cellDug`); past
   * the cut the band's concrete comes out (what is above stays on its bars), and what rested on the member no longer bears on it.
   */
  /** The point of a member's axis `at` metres along its `along` axis from its middle (part frame): where a band cut through it holds its hinge. */
  const alongAt = (along: number, at: number): Vec3 => {
    const point: Vec3 = [0, 0, 0]
    point[along] = at
    return point
  }

  /** `point` moved by `by` along the axis `along` (a new copy). */
  const alongShift = (point: Vec3, along: number, by: number): Vec3 => {
    const moved: Vec3 = [point[0], point[1], point[2]]
    moved[along] += by
    return moved
  }

  /** A member whose shots `wearMember` takes where they land (a pillar, a beam, cast with its bars): its hit points do not decide its concrete. */
  const wornLocally = (p: PartRT): boolean => !!p.spec.reinforcement && !!p.spec.units && p.spec.units.mortar === p.spec.material && isMember(memberDims(p), p.spec.structure?.role) && (p.spec.shape.kind === 'box' || !!ringOf(p))

  /** How far along the unit `d` from `from` the line enters the box at `center` of `size` (0 when `from` is inside it); Infinity when it misses it or the box is behind. */
  const rayIntoBox = (from: Vec3, d: Vec3, center: Vec3, size: Vec3): number => {
    let near = 0
    let far = Infinity
    for (let k = 0; k < 3; k++) {
      const lo = center[k]! - size[k]! / 2 - from[k]!, hi = center[k]! + size[k]! / 2 - from[k]!
      if (Math.abs(d[k]!) < 1e-12) {
        if (lo > 1e-9 || hi < -1e-9) return Infinity
        continue
      }
      const a = lo / d[k]!, b = hi / d[k]!
      near = Math.max(near, Math.min(a, b))
      far = Math.min(far, Math.max(a, b))
      if (near > far + 1e-9) return Infinity
    }
    return near
  }

  /** Metres across the unit `cell` along the shot `ld` (part frame), its sides along the member `along` left out: how deep the craters must dig to break it out. */
  const cellAcross = (cell: UnitCell, ld: Vec3, along: number): number => {
    let across = Infinity
    for (let a = 0; a < 3; a++) if (a !== along && Math.abs(ld[a]) > 1e-3) across = Math.min(across, cell.size[a] / Math.abs(ld[a]))
    return across
  }

  /** How far along the unit `d` from `from`, inside the box of `size` centred on the origin, the line leaves it. */
  const rayOutOfBox = (from: Vec3, d: Vec3, size: Vec3): number => {
    let far = Infinity
    for (let k = 0; k < 3; k++) {
      if (Math.abs(d[k]!) < 1e-12) continue
      far = Math.min(far, Math.max((-size[k]! / 2 - from[k]!) / d[k]!, (size[k]! / 2 - from[k]!) / d[k]!))
    }
    return Math.max(0, far)
  }

  // `through`: a gun's round went through the part (undefined for a piece of a case, which wears as a blast does)
  const wearMember = (o: ObjRT, p: PartRT, entry: Vec3, d: Vec3, E: number, caliber: number, penMm: number | undefined, through: boolean | undefined, src?: string): boolean => {
    const ring = ringOf(p)
    if (!p.spec.reinforcement || !p.spec.units || !isMember(memberDims(p), p.spec.structure?.role) || p.st.stripped || isLost(p) || (p.spec.shape.kind !== 'box' && !ring)) return false
    const along = alongOf(p)
    // the entry lies on the face, where the cells of that side end: a hair along the shot it is inside the block it hit, whatever the rounding (`CHIP_PROBE_DEPTH`)
    const lp = toLocal(p.pos, p.q, objLocal(o, vec.madd(entry, d, CHIP_PROBE_DEPTH)))
    const ld = rotateVec(quat.conjugate(p.q), objLocalDir(o, d))
    // the depth of the member along the shot, and how far the round goes into its concrete
    let depth = Infinity
    for (let a = 0; a < 3; a++) if (a !== along && Math.abs(ld[a]) > 1e-3) depth = Math.min(depth, p.dims[a] / Math.abs(ld[a]))
    if (!Number.isFinite(depth)) return true
    const into = (penMm ?? E / Math.max(p.mat.penetration, 1e-6)) / 1000
    // a tube's wall is what the round crosses before the bore, not the whole round of it
    const round = through !== undefined
    const h = Math.min(into, depth, round && ring ? ring.outer - ring.inner : Infinity)
    const r = Math.min((MEMBER_CRATER_CALIBRES * caliber) / 1000, h)
    // a round: the crater of the face, the tunnel of its calibre past it and the scab of the far face when it went through; a piece of a case: a cone as deep as it went
    const dug = round ? Math.min((ROUND_CRATER_CALIBRES * caliber) / 1000, h) : h
    const cone = (Math.PI / 3) * r * r * dug
    const volume = round ? cone + Math.PI * (caliber / 2000) ** 2 * (h - dug) + (through ? cone : 0) : cone
    // a tube's section is the ring of its wall
    const section = ring ? ringArea(ring) : p.dims.reduce((product, size, a) => (a === along ? product : product * size), 1)
    const bands = Math.max(1, Math.round(p.dims[along] / MEMBER_BAND))
    const band = clamp(Math.floor(((lp[along] + p.dims[along] / 2) / p.dims[along]) * bands), 0, bands - 1)
    const height = p.dims[along] / bands
    const worn = (p.rt.bands ??= {})
    const before = worn[band] ?? 0
    const after = Math.min(1, before + volume / (section * height))
    worn[band] = after
    markDamaged(p)
    // the bars show where a block of the concrete broke off (`knockOutUnits` bares them), not under a crater: the concrete over them is still there
    const grid = gridOf(p)
    const gone = (p.rt.chips ??= {})
    if (before >= 1 || after < MEMBER_CUT_LOSS) {
      // the craters past the cover add up in the block of concrete they land in: once they dug across it, it breaks off there, the bars and the blocks
      // around it stay (a pellet or a pistol round only pits the cover)
      if (h <= REBAR_COVER) return true
      // the block the round meets first along its way: the one it entered, or past a block already gone the one behind it (a layered member, `unitDepth`)
      let hit = -1
      let nearest = Infinity
      for (let i = 0; i < grid.length; i++) {
        if (gone[i] === -1) continue
        const t = rayIntoBox(lp, ld, grid[i]!.center, grid[i]!.size)
        if (t < nearest) {
          nearest = t
          hit = i
        }
      }
      if (hit < 0) return true
      const wear = (p.rt.cellWear ??= {})
      const dugIn = (p.rt.cellDug ??= {})
      const cell = grid[hit]!
      wear[hit] = (wear[hit] ?? 0) + volume
      if (round) dugIn[hit] = (dugIn[hit] ?? 0) + dug * (through ? 2 : 1)
      // a block at the face the round came in by is cover: it spalls off once the craters dug across it. One behind it (past a block already out) is held between the bars
      // and the blocks round it, with no free face to spall from: the craters wear the section there (`MEMBER_CUT_LOSS`), and it goes with the band when that is cut
      const back = rayOutOfBox(lp, vec.scale(ld, -1), p.dims)
      const surface = vec.madd(lp, ld, -back)
      // a tube's wall has a free face on both sides: a block of its far wall, reached through the bore, spalls off into it as the near one did
      let behind = false
      for (let i = 0; i < grid.length && !behind && !ring; i++) if (gone[i] === -1 && rayIntoBox(surface, ld, grid[i]!.center, grid[i]!.size) < back + nearest) behind = true
      const block = cell.size[0] * cell.size[1] * cell.size[2]
      // a tube's block is cut from a grid over its round, a sliver of it at the edge: the craters must dig across the wall there, not across the sliver
      if (behind || (round ? dugIn[hit]! < (ring ? ring.outer - ring.inner : cellAcross(cell, ld, along)) : wear[hit]! < MEMBER_UNIT_LOSS * block)) return true
      // the cover of the block that broke off goes out of the section whole, not only the craters in it: the concrete of it outside the stirrups (`REBAR_COVER` deep
      // from each face) carries nothing once it spalled. What of it lies inside the cage is core, held by the stirrups, and only goes with the band when that is cut
      const coverOf = (k: number): number => {
        // a tube's bars stand in the middle of its wall: the half of the block outside them is its cover
        if (ring) return k * clamp((ring.outer - (ring.inner + ring.outer) / 2) / (ring.outer - ring.inner), 0, 1)
        const inCore = [0, 1, 2].reduce((product, a) => {
          if (a === along) return product * cell.size[a]!
          const half = p.dims[a]! / 2 - REBAR_COVER
          return product * Math.max(0, Math.min(cell.center[a]! + cell.size[a]! / 2, half) - Math.max(cell.center[a]! - cell.size[a]! / 2, -half))
        }, 1)
        return Math.max(0, k - inCore)
      }
      // the craters already counted in it come off what the cover adds, in the same share
      const share = coverOf(block) / block
      const lo = cell.center[along]! - cell.size[along]! / 2, hi = cell.center[along]! + cell.size[along]! / 2
      const rest = (share * Math.max(0, block - wear[hit]!)) / cell.size[along]!
      const touched: number[] = []
      for (let b = 0; b < bands; b++) {
        const b0 = -p.dims[along] / 2 + b * height
        const overlap = Math.min(hi, b0 + height) - Math.max(lo, b0)
        if (overlap <= 1e-9 || (worn[b] ?? 0) >= 1) continue
        worn[b] = Math.min(1, (worn[b] ?? 0) + (rest * overlap) / (section * height))
        touched.push(b)
      }
      knockOutUnits(o, p, entry, E, [hit], src, d)
      // every band the block took past the cut is cut now, the one the round hit or the one next to it
      for (const b of touched) if (!isLost(p) && (worn[b] ?? 0) >= MEMBER_CUT_LOSS && worn[b]! < 1) cutBand(o, p, b, grid, gone, worn, entry, E, d, src)
      return true
    }
    cutBand(o, p, band, grid, gone, worn, entry, E, d, src)
    return true
  }

  /** A band of a member whose section the rounds took: its concrete goes; above it the concrete stays on its bars (they hold it, cast with the bond beam on them), only the cut is open. */
  const cutBand = (o: ObjRT, p: PartRT, band: number, grid: readonly UnitCell[], gone: Record<number, number>, worn: Record<number, number>, entry: Vec3, E: number, d: Vec3, src?: string): void => {
    const along = alongOf(p)
    const bands = Math.max(1, Math.round(p.dims[along] / MEMBER_BAND))
    const height = p.dims[along] / bands
    const bandCenter = -p.dims[along] / 2 + (band + 0.5) * height
    const out: number[] = []
    for (let i = 0; i < grid.length; i++) {
      if (gone[i] === -1) continue
      if (Math.abs(grid[i]!.center[along] - bandCenter) <= height / 2 + 1e-6) out.push(i)
    }
    worn[band] = 1
    if (out.length > 0) knockOutUnits(o, p, entry, E, out, src, d)
    giveAtCut(o, p, src, { at: alongAt(along, bandCenter), d })
  }

  /**
   * A shot or a blow on a wall of units (`PartSpec.units`) wears the unit it lands on, and a little the ones around it within `radius`, until it gives
   * way at `chipEnergy` joules per kilogram of its mass. A blow knocks the whole unit out; a shot breaks it where it lands: a crater a few centimetres across
   * (`craterAcross`) goes through the unit, the rest of it stays in the wall, and its bits fly out of both faces (most out of the far one, along the shot). A unit whose
   * craters took most of its face (`CRATER_SPENT`) lets its rest go. Each gives a `chip` event with the piece that came out and its fragments
   * (`PartState.chipped`), and what goes through it passes. The face area that came out adds up like through damage (`addBreach`), so enough of it
   * close together opens the part. A reinforced part keeps its units (the cage holds them: it crumbles in a breach): a round (`round`: its calibre and how
   * deep it went, m) takes only its crater out of the unit it lands on, none of the units round it, and the unit comes out once the craters dug across it
   * (`ROUND_CRATER_CALIBRES`, `PartRuntime.cellDug`).
   */
  const chipUnits = (o: ObjRT, p: PartRT, kind: 'ballistic' | 'blunt', wp: Vec3, hitEnergy: number, dir: Vec3 | null, radius: number, src?: string, round?: { readonly caliber: number; readonly into: number; readonly through: boolean }) => {
    const bonded = bondedPlate(o, p)
    if ((!bonded && (!p.spec.units || !p.staged)) || chipEnergy <= 0 || p.st.stripped || isLost(p) || (p.st.stage ?? 0) >= 2) return
    // the material says what a blow of this kind takes out of it: joules per kg of a unit, and the part of each blow that only scars the surface
    const rule = p.mat.hits?.[kind]
    const perKg = rule?.unitJoules ?? chipEnergy
    const energy = Math.max(0, hitEnergy - (rule?.floor ?? 0))
    // a round on a reinforced part: the cage holds the concrete between its bars, the round breaks out only its crater
    const armed = kind === 'ballistic' && !!p.spec.reinforcement && round !== undefined
    if (perKg <= 0 || (energy <= 0 && !armed)) return
    const [u, v] = planeAxes(p.thin)
    const lp = toLocal(p.pos, p.q, objLocal(o, wp))
    const grid = gridOf(p)
    const worn = (p.rt.chips ??= {})
    const cut = (p.rt.craters ??= {})
    const out: UnitCell[] = []
    const wholeBefore = Object.values(worn).filter((w) => w === -1).length
    const shot = kind === 'ballistic'
    // the rows too far from the blow hold no unit within `radius`: the units are visited in the same order, only the ones that would be skipped are not
    for (const [from, to] of unitRowsWithin(grid, p.thin, lp, radius)) for (let i = from; i < to; i++) {
      const cell = grid[i]!
      if (!laidAt(p, worn, i)) continue
      const gap = Math.hypot(Math.max(0, Math.abs(lp[u] - cell.center[u]) - cell.size[u] / 2), Math.max(0, Math.abs(lp[v] - cell.center[v]) - cell.size[v] / 2))
      if (gap > radius) continue
      if (armed) {
        if (gap > 0) continue
        const dugIn = (p.rt.cellDug ??= {})
        dugIn[i] = (dugIn[i] ?? 0) + Math.min(ROUND_CRATER_CALIBRES * round.caliber, round.into, cell.size[p.thin]) * (round.through ? 2 : 1)
        if (dugIn[i]! < cell.size[p.thin]) continue
        worn[i] = -1
        out.push({ ...cell, crater: true } as UnitCell)
        continue
      }
      const share = gap === 0 ? 1 : CHIP_SPLASH * (1 - gap / radius)
      const total = (worn[i] ?? 0) + energy * share
      const mass = p.mat.density * cell.size[0] * cell.size[1] * cell.size[2]
      if (total < perKg * mass) {
        worn[i] = total
        continue
      }
      // a blow knocks the unit out
      if (!shot) {
        worn[i] = -1
        out.push(cell)
        continue
      }
      // the shot breaks the unit where it lands (the point nearest to it on the unit): a crater through it, the rest stays
      const size: Vec3 = [cell.size[0], cell.size[1], cell.size[2]]
      const center: Vec3 = [cell.center[0], cell.center[1], cell.center[2]]
      for (const a of [u, v]) {
        const w = Math.min(cell.size[a], craterAcross(hitEnergy) * (0.85 + 0.3 * rnd()))
        const lo = cell.center[a] - cell.size[a] / 2 + w / 2, hi = cell.center[a] + cell.size[a] / 2 - w / 2
        size[a] = w
        center[a] = clamp(lp[a], lo, hi)
        // at a free edge of the part (its ends, its top) nothing holds the corner: the crater tears off the piece out to the edge
        const [from, to] = tornToEdge({ p, cell, a, b: a === u ? v : u, at: lp[a], crater: [center[a] - w / 2, center[a] + w / 2], reach: w * EDGE_REACH, gone: (k) => worn[k] === -1 })
        size[a] = to - from
        center[a] = (from + to) / 2
      }
      const taken = (cut[i] ?? 0) + size[u] * size[v]
      if (taken >= cell.size[u] * cell.size[v] * CRATER_SPENT) {
        // a shot that would leave little of it takes the rest too, broken in pieces
        worn[i] = -1
        out.push({ ...cell, crater: true } as UnitCell)
        continue
      }
      worn[i] = 0
      cut[i] = taken
      out.push({ center, size, crater: true } as UnitCell)
    }
    if (out.length === 0) return
    const { c, q } = partXf(o, p)
    const chipped = (p.st.chipped ??= [])
    const holes = localHolesOf(p)
    for (const cell of out) {
      const mass = Math.min(p.st.mass, p.mat.density * cell.size[0] * cell.size[1] * cell.size[2])
      const center = toWorld(c, q, cell.center)
      const speed = clamp(Math.sqrt((2 * energy * 0.05) / Math.max(mass, 0.05)), 0.5, 6)
      const tag = `c${chipped.length}_`
      const fragments = (cell as { crater?: boolean }).crater ? craterFragments(o, p, cell, dir, speed, mass, tag) : cellFragments(o, p, [cell], wp, dir, speed, mass, tag, true)
      p.st.holes = p.st.holes.filter((_, k) => marksInBox(cell.center, cell.size, undefined, [holes[k]!]).length === 0)
      chipped.push({ center: [cell.center[0], cell.center[1], cell.center[2]], size: [cell.size[0], cell.size[1], cell.size[2]] })
      p.st.mass = Math.max(0, p.st.mass - mass)
      p.rt.removed = (p.rt.removed ?? 0) + mass
      markDamaged(p)
      setStage(o, p, 1, {}, src)
      emit({ ...base(o, src), type: 'chip', part: p.spec.id, center, size: [cell.size[0], cell.size[1], cell.size[2]], rotation: q, fragments })
      debris(o, p, p.mat.breakDebris, center, vec.scale(dir ?? [0, 1, 0], -1), 6, 2, src)
    }
    markHostedDirty(o, p.spec.id)
    // what the units that came out held up and nothing else holds comes down
    if (Object.values(worn).filter((w) => w === -1).length > wholeBefore) dropUnsupported(o, p, src)
    if (p.spec.reinforcement) exposeRebar(o, p, src)
    for (const cell of out) addBreach(o, p, toWorld(c, q, cell.center), cell.size[u] * cell.size[v], energy, dir, src)
    if (bonded) settleBonded(o, p, wp, dir, src)
    if (p.structural && !isLost(p)) {
      solveStructure(o)
      collapseCheck(o, src)
    }
  }

  /**
   * The span of a crater along axis `a` of the part (`crater`, inside the unit `cell`), carried out to the side of the unit when that side is free and the
   * hit lands within `reach` of it: nothing holds that corner, so the shot tears the piece off. A side is free at the ends of the wall, at its top (not at
   * its bottom, which stands on what holds it) and where the unit next to it was knocked out, so the edge a torn corner leaves tears off in turn.
   */
  const tornToEdge = (o: TornToEdgeOptions): [number, number] => {
    const { p, cell, a, b, at, crater, reach, gone } = o
    const half = p.dims[a] / 2
    const lo = cell.center[a] - cell.size[a] / 2, hi = cell.center[a] + cell.size[a] / 2
    const free = (side: number, sign: number): boolean => {
      if (sign > 0 ? side >= half - 1e-6 : side <= -half + 1e-6) return sign > 0 || a !== planeAxes(p.thin)[1]
      const probe = side + sign * 1e-3
      return gridOf(p).some((c, k) => gone(k) && Math.abs(probe - c.center[a]) <= c.size[a] / 2 && Math.abs(cell.center[b] - c.center[b]) <= c.size[b] / 2)
    }
    if (at - lo <= reach && free(lo, -1)) return [lo, Math.max(crater[1], lo)]
    if (hi - at <= reach && free(hi, 1)) return [Math.min(crater[0], hi), hi]
    return crater
  }

  /** Metres across the crater a round of `energy` joules breaks through a unit: 6 cm for a pistol round, 10 for a rifle round. */
  const craterAcross = (energy: number): number => clamp(0.03 + 0.0012 * Math.sqrt(Math.max(0, energy)), 0.03, 0.14)

  /**
   * The bits of a unit a shot broke through (`cell`, part-local: the crater, or the rest of a unit the craters spent): small irregular pieces of the
   * inside of the material, two in three thrown out of the far face along the shot, the rest back out of the face it hit.
   */
  const craterFragments = (o: ObjRT, p: PartRT, cell: UnitCell, dir: Vec3 | null, speed: number, mass: number, tag: string): Fragment[] => {
    const { c, q } = partXf(o, p)
    const [u, v] = planeAxes(p.thin)
    const d = dir ?? rotateVec(q, [p.thin === 0 ? 1 : 0, p.thin === 1 ? 1 : 0, p.thin === 2 ? 1 : 0])
    // which face of the part the shot leaves by, in part axes
    const exitSign = Math.sign(rotateVec(quat.conjugate(q), d)[p.thin]) || 1
    const bit = Math.max(0.01, Math.min(cell.size[u], cell.size[v]) / 3)
    const n = clamp(Math.round((cell.size[u] * cell.size[v]) / (bit * bit * 3)), 4, 10) + Math.floor(rnd() * 3)
    const out: Fragment[] = []
    for (let i = 0; i < n; i++) {
      const back = i % 3 === 2
      const lc: Vec3 = [cell.center[0], cell.center[1], cell.center[2]]
      lc[u] += (rnd() - 0.5) * cell.size[u] * 0.7
      lc[v] += (rnd() - 0.5) * cell.size[v] * 0.7
      lc[p.thin] += (back ? -exitSign : exitSign) * (p.thickness / 2 + 0.01)
      const size: Vec3 = [0, 0, 0]
      size[u] = bit * (0.6 + 0.8 * rnd())
      size[v] = bit * (0.5 + 0.7 * rnd())
      size[p.thin] = bit * (0.4 + 0.6 * rnd())
      const spread: Vec3 = [(rnd() - 0.5) * 0.9, (rnd() - 0.3) * 0.9, (rnd() - 0.5) * 0.9]
      const k = speed * (back ? 0.4 + 0.4 * rnd() : 0.7 + 0.8 * rnd())
      const vdir = vec.normalize(vec.add(back ? vec.scale(d, -1) : d, spread))
      out.push({
        id: `${p.spec.id}#${tag}${i}`, part: p.spec.id, material: p.spec.material, shape: 'chunk', center: toWorld(c, q, lc), size, rotation: q,
        velocity: [vdir[0] * k, vdir[1] * k + 0.5 * rnd(), vdir[2] * k], angularVelocity: bornSpin(size, 20, rnd),
        mass: mass / n, inner: true,
      })
    }
    return out
  }

  /**
   * The bars of a reinforced part that show (all of them once it is stripped, else those inside its opening and its knocked-out units), bowed out of the
   * part's plane by its overload (`stress` past 1) so the cage bends under the load it carries until the part gives way. Emitted as one `expose` with
   * every bar that shows, so a renderer can replace the part's cage with it.
   */
  // `bowed`: the bars bow under the stress of the part (it needs the loads of the moment, `settleStructure`); a cut that let go of what stood on the part leaves them straight
  const exposeRebar = (o: ObjRT, p: PartRT, src?: string, bowed = true) => {
    if (bowed) settleStructure(o)
    const r = p.spec.reinforcement
    if (!r) return
    // an opening a blast is making now: its steel is torn as near as the charge is before the bars are shown
    if (blastTear && tornBy(o, p, blastTear)) {
      markHostedDirty(o, p.spec.id)
      releaseOverOpening(o, p, src)
    }
    const { all, straight, bow, bend, mover } = drawnBars(o, p, r, bowed)
    let bars = straight
    // the lumps on the bars go where the bars are drawn: bowed by the charge, and bent by the overload as each piece of bar is (`bendBar`)
    const { c, q } = partXf(o, p)
    const lumps = clingingLumps(p, all, r.diameter, mover, bend).map((l) => ({ center: toWorld(c, q, l.center), size: l.size, rotation: quat.mul(q, l.turn), block: l.index, bar: [toWorld(c, q, l.bar[0]), toWorld(c, q, l.bar[1])] as [Vec3, Vec3], ...(l.cast ? { cast: l.cast } : {}) }))
    if (bow > 0) bars = bars.flatMap((bar, i) => bendBar(bar, p.thin, bow * BAR_BOW, i))
    // a member's stirrups show where its concrete went, around the bars they hold
    const stirrups = memberStirrups(p.dims, undefined, p.spec.structure?.role, ringOf(p))
    if (stirrups.length > 0 && bars.length > 0) {
      const hoops: Array<[Vec3, Vec3]> = []
      if (p.st.stripped) hoops.push(...stirrups)
      else if (ringOf(p)) {
        // the hoops of a tube's spiral are chords round it: a leg shows where its middle lay in a block that came out
        for (const box of [...(p.st.chipped ?? []), ...(p.rt.bared ?? [])]) hoops.push(...stirrups.filter(([a, b]) => [0, 1, 2].every((k) => Math.abs((a[k]! + b[k]!) / 2 - box.center[k]!) <= box.size[k]! / 2)))
      } else for (const box of [...(p.st.chipped ?? []), ...(p.rt.bared ?? [])]) hoops.push(...clipBarsToVolume(stirrups, box.center, box.size))
      bars = [...bars, ...hoops.map(([a, b]): [Vec3, Vec3] => [tiedTo(mover, a), tiedTo(mover, b)])]
    }
    // a hoop's leg in a block that is both knocked out and bared is drawn once (CLAUDE.md §13)
    emit({ ...base(o, src), type: 'expose', part: p.spec.id, bars: worldBars(o, p, belowCut(p, mergeBars(bars))), ...(lumps.length > 0 ? { lumps } : {}) })
  }

  /**
   * The bars of `p` (part frame) as drawn before an overload bends them (`straight`): the whole cage once stripped, else the pieces in its opening and its knocked-out
   * units, torn by a charge at contact and bowed by a blast (`barBow`); `all` its whole cage; `bow` how much the overload bends them (`bendBar`) and `bend` where
   * a point of them is drawn then (`bentAt`; none when it does not). What `exposeRebar` draws and where a lump falls from (`dropAboveCut`) are both from here (CLAUDE.md §17).
   */
  const drawnBars = (
    o: ObjRT, p: PartRT, r: NonNullable<PartSpec['reinforcement']>, bowed: boolean,
  ): { all: Bar[]; straight: Array<[Vec3, Vec3]>; bow: number; bend?: (x: Vec3) => Vec3; mover: ReturnType<typeof barMover> } => {
    const [u, v] = planeAxes(p.thin)
    const all = barsOf(p, r.spacing)
    let bars: Array<[Vec3, Vec3]>
    if (p.st.stripped) bars = all
    else {
      bars = []
      // a tube's blocks lie all round its axis: a bar shows in a block it passes through, not in every block in line with it across the bore
      const ring = ringOf(p)
      const clip = (box: { readonly center: Vec3; readonly size: Vec3 }) => (ring ? clipBarsToVolume(all, box.center, box.size) : clipBarsToBox(all, u, v, box.center, box.size))
      for (const cell of p.st.chipped ?? []) bars.push(...clip(cell))
      for (const box of p.rt.bared ?? []) bars.push(...clip(box))
      const op = p.st.opening
      if (op) {
        const lc = toLocal(p.pos, p.q, op.center)
        bars.push(...clipBarsToDisc(all, u, v, [lc[u], lc[v]], op.radius + 0.05))
      }
      // a stretch of bar in a knocked-out block, in a bared box and in the opening is one stretch of steel, drawn once (CLAUDE.md §13)
      bars = mergeBars(bars)
      // the steel a charge at contact tore out of the opening: cut there, its ends curled away from the blast
      const torn = p.st.torn
      if (torn) {
        const tc = toLocal(p.pos, p.q, torn.center)
        bars = tearBarsByDisc(bars, { u, v, thin: p.thin }, [tc[u], tc[v]], torn.radius, torn.side * TORN_BAR_CURL)
      }
    }
    // the stretches a charge bowed are drawn bowed (`barBow`): the bar the world buckles is the bar on screen (CLAUDE.md §17)
    // and the free ends of the bars a cut parted are bent by the same blasts as cantilevers (`mouthCurls`): the stub's and the piece's that came down alike (CLAUDE.md §17)
    const mover = barMover(o, p, all, r.diameter)
    const straight = blastBowed(o, p, bars, r.diameter, mover)
    const bow = bowed ? clamp(((p.st.stress ?? 0) - 1) / 0.5, 0, 1) : 0
    return { all, straight, bow, mover, ...(bow > 0 ? { bend: (x: Vec3) => bentAt(straight, x, p.thin, bow * BAR_BOW, r.diameter) } : {}) }
  }

  /**
   * The blocks a bar of `p` still grips (`PartRuntime.clinging`), as boxes in the part's frame (`index` the block's cell): each round the bar it hangs on (the bar's piece
   * through the block, as far as the bars stand, `belowCut`), moved with the bar where a charge bowed it (`barBow`) and where the overload bends it (`bend`). A block's
   * box is its cell's drawn in (CLAUDE.md §13: no face on the standing blocks' or the next lump's) by `LUMP_INSET` times one more than the class of its bar
   * (`lumpRow`, by where the bar lies in the section), in all three axes: a bar bowed onto the next bar's lump, either way across the section, is 2 mm off each of its faces. A tube's
   * is narrowed across the bar to what lies between the bar and the wall's faces, so it never stands out of the round. A block whose bar is gone (cut above
   * `cutThrough`) went with it: it is not drawn. The blocks of one piece (`clingingPiece`) next to each other on the same bar are one lump, the box round them all, where the
   * bar holds them alike (a bar bent or bowed between two of them cracked the concrete there: the concrete takes no strain the steel's bend asks of it) and on the
   * same side of `apart` (a cut through the piece, asked by the block's place in `clinging`). Where the bar kept only the bond zone of a block (`clingingBox`) that box is
   * drawn in place of the block's. `bar` is the piece of the bar it grips, moved as the lump is, from end to end of the lump's blocks: a renderer draws the
   * lump's broken faces round it. `entries` are the places in `clinging` of the blocks of each lump.
   */
  const clingingLumps = (
    p: PartRT, all: ReadonlyArray<readonly [Vec3, Vec3]>, diameter: number, mover: ReturnType<typeof barMover>, bend?: (x: Vec3) => Vec3, apart?: (entry: number) => boolean,
  ): Array<{ index: number; cells: number[]; entries: number[]; center: Vec3; size: Vec3; bar: [Vec3, Vec3]; turn: Quat; cast?: LumpCast }> => {
    const clinging = p.rt.clinging
    if (!clinging?.length) return []
    const pieces = p.rt.clingingPiece ?? []
    const kept = p.rt.clingingBox ?? []
    const grid = gridOf(p)
    const along = alongOf(p)
    const ring = ringOf(p)
    const out: Array<{ index: number; entry: number; box: UnitCell; center: Vec3; size: Vec3; bar: number; piece: number; shift: Vec3; on: [Vec3, Vec3]; turn: Quat; cast?: LumpCast }> = []
    // the faces of the member: the outer sides of its outer blocks
    const extent = { lo: [Infinity, Infinity, Infinity] as Vec3, hi: [-Infinity, -Infinity, -Infinity] as Vec3 }
    for (const c of grid) for (const k of [0, 1, 2]) [extent.lo[k], extent.hi[k]] = [Math.min(extent.lo[k]!, c.center[k]! - c.size[k]! / 2), Math.max(extent.hi[k]!, c.center[k]! + c.size[k]! / 2)]
    for (const [n, index] of clinging.entries()) {
      const cell = grid[index] ? (kept[n] ?? grid[index]) : undefined
      const bar = cell ? all.findIndex((b) => clipBarsToVolume(belowCut(p, [b]), cell.center, cell.size).length > 0) : -1
      if (!cell || bar < 0) continue
      const piece = clipBarsToVolume(belowCut(p, [all[bar]!]), cell.center, cell.size)[0]!
      const on = vec.scale(vec.add(piece[0], piece[1]), 0.5)
      const inset = LUMP_INSET * (1 + lumpRow(p, all, all[bar]!))
      let center: Vec3 = [cell.center[0], cell.center[1], cell.center[2]]
      let size = cell.size.map((v) => Math.max(v - 2 * inset, LUMP_INSET)) as Vec3
      // a tube's lump is laid in the wall round its bar, not in the block the world counts it by: across the wall (its own x) from face to face less the drawing gap
      // (`LUMP_INSET`), the cover the pole is cast with on both sides of the bar (`ringBarRadius`: 20 mm on a φ10 in 50 mm, over the 15 mm of NBR 8451-1 / DIS-ETE-011
      // 4.3.5.1), and round the wall (its own z) as far either side of the bar as that cover, its corners within the outer round. The class of its bar (`lumpRow`) offsets
      // only its ends along the bar: the lumps of the next bars lie across the wall turned a bay round from it, no face of theirs on its planes (CLAUDE.md §13). The blocks are a device of the world: a
      // block's side a few mm from the bar is no crack, and the square across the axes that fit in the round wherever round it the bar was left it 2.5 to 9 mm of cover.
      let radial = quat.identity()
      let cast: LumpCast | undefined
      if (ring && along === 1) {
        const r = Math.max(offAxis(on), 1e-9)
        radial = quat.fromAxisAngle([0, 1, 0], Math.atan2(-on[2]!, on[0]!))
        const hi = Math.max(ring.outer - LUMP_INSET - r, diameter / 2)
        const cover = Math.min(r - ring.inner, ring.outer - r)
        const half = Math.max(Math.min(cover, Math.sqrt(Math.max(ring.outer ** 2 - (r + hi) ** 2, 0))) - LUMP_INSET, diameter / 2 + LUMP_INSET)
        // the inner face is hollow: the box reaches it at the lump's sides, where it comes nearest the axis
        const lo = Math.min(Math.sqrt(Math.max((ring.inner + LUMP_INSET) ** 2 - half ** 2, 0)) - r, -diameter / 2)
        const mid = r + (lo + hi) / 2
        center = [(on[0]! / r) * mid, cell.center[1]!, (on[2]! / r) * mid]
        size = [hi - lo, size[1], 2 * half]
        cast = { tube: { axis: [-mid, 0, 0], way: [0, 1, 0], inner: ring.inner + LUMP_INSET, outer: ring.outer - LUMP_INSET } }
      } else {
        // the sides of its block on a face of the member, across the bar: the member's own faces, as cast
        const way = barAxis(all[bar]!)
        const sides = [0, 1, 2].filter((k) => k !== way).flatMap((k) => [
          ...(Math.abs(cell.center[k]! - cell.size[k]! / 2 - extent.lo[k]!) <= 1e-6 ? [[k === 0 ? -1 : 0, k === 1 ? -1 : 0, k === 2 ? -1 : 0] as Vec3] : []),
          ...(Math.abs(cell.center[k]! + cell.size[k]! / 2 - extent.hi[k]!) <= 1e-6 ? [[k === 0 ? 1 : 0, k === 1 ? 1 : 0, k === 2 ? 1 : 0] as Vec3] : []),
        ])
        cast = sides.length > 0 ? { sides } : undefined
      }
      const moved = mover.move(on)
      const shift = vec.sub(bend ? bend(moved) : moved, on)
      // on the free end of a parted bar the lump turns with the bar it is on (`mouthCurls`): its middle and the piece of bar it grips go round the arc with it
      const curl = mover.turn(on)
      const turn = quat.mul(curl, radial)
      const at = (x: Vec3): Vec3 => vec.add(vec.add(on, shift), rotateVec(curl, vec.sub(x, on)))
      out.push({ index, entry: n, box: cell, center: at(center), size, bar, piece: pieces[n] ?? -1 - n, shift, on: [at(piece[0]), at(piece[1])], turn, ...(cast ? { cast } : {}) })
    }
    // the blocks of a piece on one bar, side by side along it and moved alike, are one lump
    const joined = out.map((_, n) => n)
    const root = (n: number): number => (joined[n] === n ? n : (joined[n] = root(joined[n]!)))
    out.forEach((a, n) => {
      const ca = a.box
      out.forEach((b, k) => {
        if (k <= n || a.bar !== b.bar || vec.distance(a.shift, b.shift) > 1e-9 || (apart && apart(a.entry) !== apart(b.entry))) return
        // a tube's lumps are laid round their bar, not in their blocks: two blocks the bar runs between, at one height, are the one lump of concrete round it there,
        // whatever blow broke them out
        const way = barAxis(all[a.bar]!)
        if (ring && along === 1 && Math.abs(a.center[way]! - b.center[way]!) < (a.size[way]! + b.size[way]!) / 2 - 1e-6) {
          joined[root(k)] = root(n)
          return
        }
        if (a.piece !== b.piece) return
        const cb = b.box
        // side by side along the bar they are on, which runs along the member (a pillar's, a wall's upright) or across it (a wall's or a slab's cross bar)
        const touch = [0, 1, 2].every((ax) => (ax === way ? Math.abs(Math.abs(ca.center[ax]! - cb.center[ax]!) - (ca.size[ax]! + cb.size[ax]!) / 2) <= 1e-6 : Math.abs(ca.center[ax]! - cb.center[ax]!) <= 1e-6))
        if (touch) joined[root(k)] = root(n)
      })
    })
    const lumps = new Map<number, { index: number; cells: number[]; entries: number[]; lo: Vec3; hi: Vec3; bar: Vec3[]; way: number; turn: Quat; cast?: LumpCast }>()
    // the box round them all is taken in the lump's own axes (`turn`: a tube's lump lies across the wall), where each block's box is
    out.forEach((l, n) => {
      const turn = lumps.get(root(n))?.turn ?? l.turn
      const mid = rotateVec(quat.conjugate(turn), l.center)
      const lo = vec.madd(mid, l.size, -0.5), hi = vec.madd(mid, l.size, 0.5)
      const lump = lumps.get(root(n))
      if (!lump) lumps.set(root(n), { index: l.index, cells: [l.index], entries: [l.entry], lo, hi, bar: [...l.on], way: barAxis(all[l.bar]!), turn, ...(l.cast ? { cast: l.cast } : {}) })
      else {
        lump.cells.push(l.index)
        lump.entries.push(l.entry)
        lump.bar.push(...l.on)
        for (const k of [0, 1, 2]) [lump.lo[k], lump.hi[k]] = [Math.min(lump.lo[k]!, lo[k]!), Math.max(lump.hi[k]!, hi[k]!)]
      }
    })
    // the bar through a lump of blocks in a row along it: from its lowest end to its highest along the bar (`way`, which is not the member's for a cross bar)
    const ends = (points: Vec3[], way: number): [Vec3, Vec3] => {
      const by = [...points].sort((a, b) => a[way]! - b[way]!)
      return [by[0]!, by[by.length - 1]!]
    }
    return [...lumps.values()].map(({ index, cells, entries, lo, hi, bar, way, turn, cast }) => ({ index, cells, entries, center: rotateVec(turn, vec.scale(vec.add(lo, hi), 0.5)), size: vec.sub(hi, lo), bar: ends(bar, way), turn, ...(cast ? { cast } : {}) }))
  }

  /**
   * The class (0, 1 or 2) of the lumps on the bar `bar` of `p` by where the bar lies in the section: its row across `thin` plus its column across the other axis of the
   * section, counted over the bars of the cage that run along the member, modulo 3. The next bar in either axis (the one a blast bows a bar onto) is of another class,
   * and so is the one two rows or columns away.
   */
  const lumpRow = (p: PartRT, all: ReadonlyArray<readonly [Vec3, Vec3]>, bar: readonly [Vec3, Vec3]): number => {
    const along = alongOf(p)
    const across = [0, 1, 2].find((k) => k !== along && k !== p.thin)
    const below = (axis: number): number => {
      const levels = new Set<number>()
      // a bar of the cage that runs along the member (no stirrup) lower than `bar` across `axis`
      for (const [a, b] of all) if ([0, 1, 2].every((k) => k === along || Math.abs(a[k]! - b[k]!) <= 1e-6) && a[axis]! < bar[0][axis]! - 1e-6) levels.add(Math.round(a[axis]! * 1e4))
      return levels.size
    }
    return (below(p.thin) + (across === undefined ? 0 : below(across))) % 3
  }

  /**
   * Where the point `x` of a bar (part frame) lying on the pieces `bars` is drawn once each piece is bent at its middle by `amount` of its length (`bendBar`, the
   * piece's index giving the side): moved across along `thin` as much as the bent piece is there.
   */
  const bentAt = (bars: ReadonlyArray<readonly [Vec3, Vec3]>, x: Vec3, thin: number, amount: number, diameter: number): Vec3 => {
    let best = -1, bestT = 0, bestD = Infinity
    bars.forEach(([a, b], i) => {
      const ab = vec.sub(b, a)
      const t = clamp(vec.dot(vec.sub(x, a), ab) / Math.max(1e-12, vec.dot(ab, ab)), 0, 1)
      const d = vec.distance(x, vec.madd(a, ab, t))
      if (d < bestD) [best, bestT, bestD] = [i, t, d]
    })
    if (best < 0 || bestD > diameter) return x
    const [a, b] = bars[best]!
    const out: Vec3 = [x[0], x[1], x[2]]
    out[thin] += (best % 2 === 0 ? 1 : -1) * amount * vec.distance(a, b) * (1 - Math.abs(2 * bestT - 1))
    return out
  }

  /**
   * Where a point of a hoop (part frame) is drawn on the free end of the bars a cut parted (`mouthCurls`): a hoop is tied to the bars it rings, so each point of it goes as
   * the nearest of them goes at its level; elsewhere it stays.
   */
  const tiedTo = (mover: ReturnType<typeof barMover>, x: Vec3): Vec3 => {
    let best: MouthCurl | undefined
    let bestD = Infinity
    for (const c of mover.curls) {
      const s = c.sign * (x[c.along]! - c.grip)
      if (s < 0 || s > c.length) continue
      const d = Math.hypot(...[0, 1, 2].filter((k) => k !== c.along).map((k) => x[k]! - c.line[k]!))
      if (d < bestD) [best, bestD] = [c, d]
    }
    if (!best) return x
    const on: Vec3 = [best.line[0], best.line[1], best.line[2]]
    on[best.along] = x[best.along]!
    return vec.add(vec.sub(x, on), mover.move(on))
  }

  /** Where `p` was cast in its object (its spec's place and turn): the frame the bows of its bars are kept in (`barBow`), which a piece the host moved since still shares. */
  const restOf = (p: PartRT): { pos: Vec3; q: Quat } => ({ pos: p.spec.position ?? [0, 0, 0], q: quatFromEuler(...(p.spec.rotation ?? [0, 0, 0])) })

  /** The stretches a charge bowed (`barBow`) in the frame of `p`. */
  const localBows = (p: PartRT): BowedStretch[] => {
    const rest = restOf(p)
    const inv = quat.conjugate(rest.q)
    return (p.rt.barBow ?? []).map((b) => ({ base: toLocal(rest.pos, rest.q, b.base), axis: rotateVec(inv, b.axis), push: rotateVec(inv, b.push), span: b.span, bow: b.bow }))
  }

  /** Where the point `x` of a bar (part frame) is moved to by the stretches bowed (`localBows`). */
  const bowedAt = (local: readonly BowedStretch[], x: Vec3, diameter: number): Vec3 => {
    let out = x
    for (const b of local) out = vec.madd(out, b.push, stretchBow(b, x, diameter))
    return out
  }

  /**
   * The joints `opened` between two pieces of one reinforced member laid on along its axis as they were cast (`restOf`): the bars ran on across each and tore there, and each
   * side keeps that end as a mouth (`PartRuntime.mouths`), whatever becomes of the other side.
   */
  const tornAcross = (o: ObjRT, opened: readonly JointRT[]): void => {
    for (const j of opened) {
      const a = o.parts[j.ia], b = o.parts[j.ib]
      if (!a || !b || a === b || !a.spec.reinforcement || !b.spec.reinforcement || !a.spec.units || !b.spec.units) continue
      for (const [p, q] of [[a, b], [b, a]] as const) {
        const along = alongOf(p)
        const mine = restOf(p), theirs = restOf(q)
        const axis = rotateVec(mine.q, alongAt(along, 1))
        if (Math.abs(vec.dot(axis, rotateVec(theirs.q, alongAt(alongOf(q), 1)))) < 0.99) continue
        const sign = vec.dot(vec.sub(theirs.pos, mine.pos), axis) > 0 ? 1 : -1
        const mouths = (p.rt.mouths ??= [])
        if (!mouths.some((m) => m.sign === sign)) mouths.push({ at: (sign * p.dims[along]!) / 2, sign, joint: j.spec.id })
      }
    }
  }

  /** The ends of `p` along its axis where a cut parted its bars (part frame, along the axis, and the way out of `p` there): a torn joint (`tornAcross`) or the cut whose last bar went (`cutThrough`). */
  const mouthsOf = (o: ObjRT, p: PartRT): Array<{ at: number; sign: 1 | -1 }> => {
    const along = alongOf(p)
    const half = p.dims[along]! / 2
    const axis = rotateVec(p.q, alongAt(along, 1))
    const out = [...(p.rt.mouths ?? [])]
    const cut = p.rt.cutThrough
    if (cut !== undefined && Math.abs(axis[1]) > 1e-6) {
      const at = (cut - p.pos[1]) / axis[1]
      const sign = axis[1] > 0 ? 1 : -1
      if (Math.abs(at) < half) return [...out.filter((m) => m.sign !== sign), { at, sign }]
    }
    return out
  }

  /**
   * The turn (radians, its way the way the bar bends, part frame) a blast of `tnt` kg at `charge` (part frame) gives the free end of the bar of `p` through `line` that a cut
   * already parted at the end of `p` the way `sign` goes (`mouthsOf`), bare from there for `length` m back to where the concrete grips it. Past the cut the bar is held at one
   * end only, a cantilever, and nothing stretches it (no membrane force: the clamped bow, `barBowOf`, does not hold there). Rigid-plastic, the kinetic energy the impulse gives
   * the free stretch, K = ∫½·m·V₀² ds with V₀ = 4·i·sin φ/(ρ·π·d) at each point from its own distance to the charge, φ the angle between the bar and the line from the charge (only the impulse across the bar bends it) (taken only where E_r = ½ρV₀² / (σ₀²/2E) is above
   * `BAR_BOW_ENERGY_RATIO`, as for the bow), is all spent turning plastic hinges at M₀ = σ₀d³/6: the bar turns Θ = K/M₀ in all (N. Jones, Structural Impact, Cambridge
   * 1989, ch. 3: the rigid-plastic beam under an impulsive velocity; the cantilever, Parkes 1955, whose plastic hinge travels along it from the free end and leaves it curved
   * behind), away from the charge across the bar at the middle of the stretch: the bars round a member open out from the charge each its own way, a fan.
   */
  const curlTurn = (p: PartRT, line: Vec3, sign: 1 | -1, grip: number, length: number, charge: Vec3, tnt: number): Vec3 => {
    const r = p.spec.reinforcement
    if (!r || !(length > 0)) return [0, 0, 0]
    const steel = materials.get(r.material)
    const fy = rebarYield(r)
    const density = steel?.density ?? STEEL_DENSITY
    const elastic = (steel?.bending?.elasticGPa ?? STEEL_ELASTIC_GPA) * 1e9
    const d = r.diameter
    const mass = (density * Math.PI * d * d) / 4
    const along = alongOf(p)
    const at = (s: number): Vec3 => {
      const x: Vec3 = [line[0], line[1], line[2]]
      x[along] = grip + sign * s
      return x
    }
    const n = Math.max(1, Math.ceil(length / BOW_STEP))
    const toMouth = alongAt(along, sign)
    let energy = 0
    for (let k = 0; k < n; k++) {
      const from = vec.sub(at(((k + 0.5) * length) / n), charge)
      const distance = vec.length(from)
      // only the share of the impulse across the bar bends it: the blast comes in along the line from the charge, and what runs along the bar does no bending work
      const across = distance > 1e-9 ? vec.length(vec.madd(from, toMouth, -vec.dot(from, toMouth))) / distance : 1
      const speed = (4 * blastImpulse(tnt, distance, flexure) * across) / (density * Math.PI * d)
      if ((density * speed * speed * elastic) / (fy * fy) >= BAR_BOW_ENERGY_RATIO) energy += (0.5 * mass * speed * speed * length) / n
    }
    const away = vec.sub(at(length / 2), charge)
    const push = vec.madd(away, toMouth, -vec.dot(away, toMouth))
    const side = vec.length(push)
    return energy > 0 && side > 1e-9 ? vec.scale(push, energy / ((fy * d ** 3) / 6) / side) : [0, 0, 0]
  }

  /** The free stretch of the bar of `p` through `line` (part frame) at each end a cut parted (`mouthsOf`): where the concrete grips it (along the axis) and its length. */
  const freeEnds = (o: ObjRT, p: PartRT, line: Vec3): Array<{ sign: 1 | -1; grip: number; length: number }> => {
    const mouths = mouthsOf(o, p)
    if (mouths.length === 0) return []
    const along = alongOf(p)
    const half = p.dims[along]! / 2
    const runs = bareRuns(p, line, along)
    // with both ends parted, each end is free as far as the middle between them
    const reach = mouths.length > 1 ? Math.abs(mouths[0]!.at - mouths[1]!.at) / 2 : Infinity
    return mouths.flatMap((m) => {
      const length = Math.min(reach, (m.sign > 0 ? runs.high : runs.low) - (half - m.sign * m.at))
      return length > 1e-6 ? [{ sign: m.sign, grip: m.at - m.sign * length, length }] : []
    })
  }

  /**
   * The turn (radians, at most `full`) the free end of the bar of `p` through `line` (part frame) curls to before its arc, from where the concrete grips it (`end`) the way
   * `bend`, meets something solid: the ground (`groundHeight`) or a block of the member's concrete still cast (its cells, not bared). There the bar strikes and stops: the
   * energy left goes into the blow, not into bending it on through (CLAUDE.md §12: nothing passes through what is there). Arcs of a growing turn are tried in steps of
   * `CURL_STEP` / 2, each at points `BOW_STEP` / 2 apart.
   */
  const curlStop = (o: ObjRT, p: PartRT, line: Vec3, end: { sign: 1 | -1; grip: number; length: number }, bend: Vec3, full: number, diameter: number): number => {
    const along = alongOf(p)
    const gone = p.rt.chips
    const root: Vec3 = [line[0], line[1], line[2]]
    root[along] = end.grip
    // the blocks still cast within the free length of where the bar leaves the concrete: the only ones its arc can reach
    const cast = gridOf(p).filter((cell, i) => gone?.[i] !== -1 && [0, 1, 2].every((k) => Math.abs(cell.center[k]! - root[k]!) <= cell.size[k]! / 2 + end.length))
    const { c, q } = partXf(o, p)
    const ground = options.groundHeight ?? 0
    const toMouth = alongAt(along, end.sign)
    const points = Math.max(2, Math.ceil(end.length / (BOW_STEP / 2)))
    const solid = (x: Vec3): boolean =>
      toWorld(c, q, x)[1] < ground || cast.some((cell) => [0, 1, 2].every((k) => Math.abs(x[k]! - cell.center[k]!) < cell.size[k]! / 2 - diameter / 2))
    const steps = Math.max(1, Math.ceil(full / (CURL_STEP / 2)))
    let clear = 0
    for (let k = 1; k <= steps; k++) {
      const turn = (full * k) / steps
      const kappa = turn / end.length
      for (let j = 1; j <= points; j++) {
        const s = (end.length * j) / points
        if (solid(vec.madd(vec.madd(root, toMouth, Math.sin(kappa * s) / kappa), bend, (1 - Math.cos(kappa * s)) / kappa))) return clear
      }
      clear = turn
    }
    return full
  }

  /**
   * The free ends of the bars of `p` (`all`, part frame) as drawn: the turns the blasts left on them (`barCurl`) spread over the free stretch each has now (`freeEnds`) as
   * one arc, curvature Θ/L (the travelling hinge at M₀ leaves the stretch it crosses curved alike).
   */
  const mouthCurls = (o: ObjRT, p: PartRT, all: ReadonlyArray<readonly [Vec3, Vec3]>, diameter: number): MouthCurl[] => {
    const curls = p.rt.barCurl
    if (!curls?.length) return []
    const along = alongOf(p)
    const out: MouthCurl[] = []
    for (const bar of all) {
      if (barAxis(bar) !== along) continue
      const line = bar[0]
      for (const end of freeEnds(o, p, line)) {
        let turn: Vec3 = [0, 0, 0]
        for (const c of curls) if (c.toMouth[along]! * end.sign > 0.99 && [0, 1, 2].every((k) => k === along || Math.abs(c.line[k]! - line[k]!) <= diameter)) turn = vec.add(turn, c.turn)
        const full = vec.length(turn)
        if (!(full > 1e-9)) continue
        const bend = vec.scale(turn, 1 / full)
        const angle = curlStop(o, p, line, end, bend, full, diameter)
        if (angle > 1e-9) out.push({ line, along, grip: end.grip, sign: end.sign, length: end.length, kappa: angle / end.length, bend })
      }
    }
    return out
  }

  /**
   * How the bars of `p` are moved where a charge bent them (part frame): `move` a point of a bar to where it is drawn, by the bows of its stretches (`bowedAt`) or, on the
   * free end of a bar a cut parted (`mouthCurls`), along the arc it was bent into from where the concrete grips it (that point bowed as the rest); `turn` the turn of the bar
   * there, for what it holds (a lump) to turn with it; `curls` the free ends.
   */
  const barMover = (o: ObjRT, p: PartRT, all: ReadonlyArray<readonly [Vec3, Vec3]>, diameter: number): { move: (x: Vec3) => Vec3; turn: (x: Vec3) => Quat; curls: MouthCurl[]; local: BowedStretch[] } => {
    const local = localBows(p)
    const curls = mouthCurls(o, p, all, diameter)
    const curlOf = (x: Vec3): { c: MouthCurl; s: number } | undefined => {
      for (const c of curls) {
        const s = c.sign * (x[c.along]! - c.grip)
        if (s < -1e-9 || s > c.length + 1e-9) continue
        if ([0, 1, 2].some((k) => k !== c.along && Math.abs(x[k]! - c.line[k]!) > diameter)) continue
        return { c, s: clamp(s, 0, c.length) }
      }
      return undefined
    }
    const turn = (x: Vec3): Quat => {
      const hit = curlOf(x)
      return hit ? quat.fromAxisAngle(vec.normalize(vec.cross(alongAt(hit.c.along, hit.c.sign), hit.c.bend)), hit.c.kappa * hit.s) : quat.identity()
    }
    const move = (x: Vec3): Vec3 => {
      const bowed = bowedAt(local, x, diameter)
      const hit = curlOf(x)
      if (!hit) return bowed
      const { c, s } = hit
      const grip: Vec3 = [x[0], x[1], x[2]]
      grip[c.along] = c.grip
      const ks = c.kappa * s
      const gripMoved = vec.sub(bowedAt(local, grip, diameter), grip)
      const out = vec.add(x, gripMoved)
      const onArc = vec.madd(vec.madd(out, alongAt(c.along, c.sign), Math.sin(ks) / c.kappa - s), c.bend, (1 - Math.cos(ks)) / c.kappa)
      // the bow an earlier blast left on the stretch stays in it (a plastic set is kept): the arc carries it round, turned as the bar is there
      return vec.add(onArc, rotateVec(turn(x), vec.sub(vec.sub(bowed, x), gripMoved)))
    }
    return { move, turn, curls, local }
  }

  /**
   * The bars of `p` (part frame) bent where a charge bowed them (`barBow`): a piece of bar in a bowed stretch is cut in lengths of `BOW_STEP` and each point moved across
   * the bar by the clamped bar's lasting shape, W·(1 + cos 2πs/L)/2 the way the blast pushed it.
   */
  const blastBowed = (o: ObjRT, p: PartRT, bars: Array<[Vec3, Vec3]>, diameter: number, mover: ReturnType<typeof barMover>): Array<[Vec3, Vec3]> => {
    const { local, curls, move } = mover
    if (local.length === 0 && curls.length === 0) return bars
    return bars.flatMap(([a, b]): Array<[Vec3, Vec3]> => {
      const length = vec.distance(a, b)
      const touched = local.some((w) => {
        const sa = vec.dot(vec.sub(a, w.base), w.axis), sb = vec.dot(vec.sub(b, w.base), w.axis)
        return Math.min(sa, sb) < w.span / 2 && Math.max(sa, sb) > -w.span / 2 && vec.length(vec.madd(vec.sub(a, w.base), w.axis, -sa)) <= diameter
      })
      // a piece on the free end of a parted bar is drawn along its arc, in pieces that turn by `CURL_STEP` at most
      const curl = curls.find((c) => [0, 1, 2].every((k) => k === c.along || (Math.abs(a[k]! - c.line[k]!) <= diameter && Math.abs(b[k]! - c.line[k]!) <= diameter)) && Math.max(c.sign * (a[c.along]! - c.grip), c.sign * (b[c.along]! - c.grip)) > 0)
      if (!touched && !curl) return [[a, b]]
      const n = Math.max(1, Math.ceil(length / BOW_STEP), curl ? Math.ceil((length * curl.kappa) / CURL_STEP) : 0)
      const points = Array.from({ length: n + 1 }, (_, k) => move(vec.add(a, vec.scale(vec.sub(b, a), k / n))))
      return points.slice(1).map((q, k) => [points[k]!, q])
    })
  }

  /** The bars (part space) as far as they still stand: up to the cut through the member whose last bar went (`PartRuntime.cutThrough`), all of them while it has none. */
  const belowCut = (p: PartRT, bars: ReadonlyArray<readonly [Vec3, Vec3]>): Array<[Vec3, Vec3]> => {
    const cut = p.rt.cutThrough
    if (cut === undefined) return bars.map(([a, b]) => [a, b])
    const height = (x: Vec3) => p.pos[1] + rotateVec(p.q, x)[1]
    return bars.flatMap(([a, b]): Array<[Vec3, Vec3]> => {
      const ha = height(a) - cut, hb = height(b) - cut
      if (ha <= 0 && hb <= 0) return [[a, b]]
      if (ha > 0 && hb > 0) return []
      const at = vec.add(a, vec.scale(vec.sub(b, a), ha / (ha - hb)))
      return [ha <= 0 ? [a, at] : [at, b]]
    })
  }

  /**
   * Stage 2: the units around `center` (object-local) come out as fragments the size of one unit, the part keeps an opening and its mass drops. An
   * opening as wide as the part cuts it in two (a column, a lintel): that is a fracture instead.
   */
  const openBreach = (o: ObjRT, p: PartRT, center: Vec3, total: number, energy: number, dir: Vec3 | null, src?: string) => {
    const [u, v] = planeAxes(p.thin)
    const radius = clamp(Math.sqrt(total / Math.PI), Math.sqrt((p.spec.breach?.area ?? BREACH_AREA) / Math.PI), breachRadius)
    const lc = toLocal(p.pos, p.q, center)
    lc[p.thin] = 0
    const { c, q } = partXf(o, p)
    const worldCenter = toWorld(c, q, lc)
    // a cast member (`wornLocally`: a pillar, a bond beam, a pole) is concrete in blocks round its cage, not laid units: the blow takes out its blocks within the
    // breach and it is cut where a band has none left (`knockOutUnits`, `cutBandsGone`), as rounds do. Broken as a whole (`failPart`) it was stripped all along:
    // a pole knocking a garden wall's 7.6 m bond beam left all of it a bare cage, which its load then crushed
    if (wornLocally(p)) {
      const grid = gridOf(p)
      const inside = new Set(cellsWithin(grid.filter((_, i) => laidAt(p, p.rt.chips, i)), p.thin, lc, radius))
      knockOutUnits(o, p, worldCenter, energy, grid.flatMap((cell, i) => (inside.has(cell) ? [i] : [])), src, dir ?? undefined)
      return
    }
    if (2 * radius >= Math.min(p.dims[u], p.dims[v])) {
      failPart(o, p, worldCenter, dir, energy, 12, src)
      return
    }
    const worn = p.rt.chips
    const cells = cellsWithin(gridOf(p).filter((_, i) => laidAt(p, worn, i)), p.thin, lc, radius)
    const removed = (p.st.mass * cells.reduce((sum, cell) => sum + cell.size[u] * cell.size[v], 0)) / (p.dims[u] * p.dims[v])
    const speed = clamp(Math.sqrt((2 * energy * 0.1) / Math.max(removed, 0.05)), 0.5, 8)
    const fragments = cellFragments(o, p, cells, worldCenter, dir, speed, removed, 'b')
    const holes = localHolesOf(p)
    p.st.holes = p.st.holes.filter((_, i) => !cells.some((cell) => marksInBox(cell.center, cell.size, undefined, [holes[i]!]).length > 0))
    p.st.mass = Math.max(0, p.st.mass - removed)
    p.rt.removed = (p.rt.removed ?? 0) + removed
    p.st.opening = { center: objLocal(o, worldCenter), radius }
    markHostedDirty(o, p.spec.id)
    markDamaged(p)
    setStage(o, p, 1, {}, src)
    setStage(o, p, 2, { opening: { center: worldCenter, radius }, fragments }, src)
    debris(o, p, p.mat.breakDebris, worldCenter, vec.scale(dir ?? [0, 1, 0], -1), 14, 3, src)
    dropUnsupported(o, p, src)
    dropOverOpening(o, p, src)
    const reinforcement = p.spec.reinforcement
    if (reinforcement) exposeRebar(o, p, src)
    if (p.structural) solveStructure(o)
  }

  /**
   * Metres from a blast of `energy` joules within which it breaks a wall of units through: `BREACH_BLAST_REACH` by the cube root of the kilojoules, for
   * the reference wall, and by the cube root of how much less or more that wall resists (`BLAST_REFERENCE_RESISTANCE`). A plate bonded on what carries it (a tile, a
   * paving slab) breaks by its own resistance too: the wave crushes it against its carrier, which holds it from bending, not from breaking.
   */
  const blastReachOf = (p: PartRT, energy: number): number => {
    const resistance = Math.max(1, (p.mat.hits?.blunt?.unitJoules ?? chipEnergy) * p.mat.density * p.thickness)
    return BREACH_BLAST_REACH * Math.cbrt(Math.max(0, energy) / 1000) * clamp(Math.cbrt(BLAST_REFERENCE_RESISTANCE / resistance), 0.3, 2)
  }

  /**
   * A blast on a wall of units (`PartSpec.units`): the units where the wall is within its reach (`blastReachOf`) come out, the circle the sphere of
   * that reach cuts on the wall, its edge ragged as masonry breaks along its joints; the units just past it are loosened for the next blow, and the
   * units the hole leaves with nothing under them (`unsupportedCells`: the corner over a hole at the free end of a wall) come down with them. The rest
   * of the wall stands. Everything that came out is one `chip` with `units`, and it adds up in `PartState.chipped`, so later shots and blasts go on
   * cutting the same wall. Returns whether any unit came out.
   */
  const blastUnits = (o: ObjRT, p: PartRT, wp: Vec3, energy: number, dist: number, src?: string, from?: Vec3): boolean => {
    if ((!p.staged && !bondedPlate(o, p)) || p.st.stripped || isLost(p) || chipEnergy <= 0) return false
    const reach = blastReachOf(p, energy)
    if (dist >= reach) return false
    const [u, v] = planeAxes(p.thin)
    // the units it breaks are those within its reach of the charge: a circle round the foot of the charge on the part's plane, as wide as the reach left past the plane
    // (a tile a metre along the wall from the charge loses at most its near edge, not all of a tile smaller than the circle; a charge on the floor in front of a wall
    // breaks its lowest courses). Without the charge, the point of the part nearest it stands for it.
    const charge = from ? toLocal(p.pos, p.q, objLocal(o, from)) : null
    const lp = charge ?? toLocal(p.pos, p.q, objLocal(o, wp))
    const off = charge ? Math.max(0, Math.abs(charge[p.thin]) - p.dims[p.thin] / 2) : dist
    const radius = Math.sqrt(Math.max(0, reach * reach - off * off))
    const op = p.st.opening ? toLocal(p.pos, p.q, p.st.opening.center) : null
    const grid = gridOf(p)
    const worn = (p.rt.chips ??= {})
    const perKg = p.mat.hits?.blunt?.unitJoules ?? chipEnergy
    const lobes = [rnd() * 2 * Math.PI, rnd() * 2 * Math.PI]
    const out: number[] = []
    for (let i = 0; i < grid.length; i++) {
      const cell = grid[i]!
      if (!laidAt(p, worn, i)) continue
      if (op && p.st.opening && Math.hypot(cell.center[u] - op[u], cell.center[v] - op[v]) <= p.st.opening.radius) continue
      const du = cell.center[u] - lp[u], dv = cell.center[v] - lp[v]
      const angle = Math.atan2(dv, du)
      const edge = radius * (1 + BLAST_EDGE_RAGGED * (0.5 * Math.sin(3 * angle + lobes[0]!) + 0.3 * Math.sin(5 * angle + lobes[1]!) + 0.4 * (rnd() - 0.5)))
      const d = Math.hypot(du, dv)
      if (d <= edge) {
        worn[i] = -1
        out.push(i)
      } else if (d <= edge * BLAST_EDGE_LOOSE) {
        const mass = p.mat.density * cell.size[0] * cell.size[1] * cell.size[2]
        worn[i] = Math.max(worn[i] ?? 0, perKg * mass * BLAST_EDGE_WEAR)
      }
    }
    if (out.length === 0) return false
    return knockOutUnits(o, p, wp, energy, out, src, from ? awayFromCharge(o, p, from) : undefined, BLAST_DRIVE)
  }

  /**
   * The way a blast drives what it breaks out of a part: across the part, out of the face away from the charge. The reflected wave presses on the face it meets, so a wall breached
   * by a charge at its face throws its bricks out of the far side; the point the wave struck is on the part, and the way from it to each unit lies along the part.
   */
  const awayFromCharge = (o: ObjRT, p: PartRT, charge: Vec3): Vec3 => {
    // a member (pole, pillar, beam) has no face the wave presses on: it is hit from where the charge lies round its axis, across it, and not along the one axis its section is least in
    if (isMember(p.dims, p.spec.structure?.role)) {
      const local = toLocal(p.pos, p.q, objLocal(o, charge))
      const along = p.dims.indexOf(Math.max(...p.dims))
      const across: Vec3 = [-local[0], -local[1], -local[2]]
      across[along] = 0
      if (Math.hypot(...across) > 1e-6) return rotateVec(partXf(o, p).q, vec.normalize(across))
    }
    const axis: Vec3 = [0, 0, 0]
    axis[p.thin] = toLocal(p.pos, p.q, objLocal(o, charge))[p.thin] >= 0 ? -1 : 1
    return rotateVec(partXf(o, p).q, axis)
  }

  /**
   * The units of `loose` (indices of the part's grid) that still fall once the courses under a bond beam are counted as held: a panel under a beam has
   * its last course wedged against it (the "encunhamento": bricks laid at an angle or a mortar bed driven in under the beam), and the ragged strip a blast
   * leaves there stays pressed against it. Only deeper than `PANEL_EDGE_BEAM` courses does what hangs come down.
   */
  const wedgedUnder = (o: ObjRT, p: PartRT, loose: number[]): number[] => {
    if (loose.length === 0) return loose
    const beam = (o.byPart.get(p.spec.id) ?? []).some((j) => j.bears === 'a_on_b' && j.spec.b === p.spec.id && !j.st.open && !!o.byId.get(j.spec.a)?.spec.reinforcement)
    if (!beam) return loose
    const [, v] = planeAxes(p.thin)
    const grid = gridOf(p)
    const top = p.dims[v] / 2, course = unitSpan(p)[1]
    // a few courses of brick hang from it by their mortar too: a clump of a few kilograms on a bed of 200 cm² is a few hundred pascals of tension
    return loose.filter((i) => grid[i]!.center[v] + grid[i]!.size[v] / 2 < top - PANEL_EDGE_BEAM * course + 1e-4)
  }

  /**
   * The masonry a failed panel leaves on its frame: the infill is laid first with its ends toothed and the pillars are cast against it, and the bed joint
   * under the bond beam and over the ground beam is mortar too. So the panel tears out along a ragged line a little inside the frame: against each pillar
   * a strip a brick or so wide (half a brick more on the courses keyed into it), under the beam a course or two, over the ground beam a few courses (the
   * least loaded part of a panel bent by a blast). Each course and each column of units draws its own depth, `PANEL_EDGE_*` units at most.
   */
  const panelEdge = (p: PartRT, faces: { fromFace: number; toFace: number }, seed: number): ((cell: UnitCell) => boolean) => {
    const [u, v] = planeAxes(p.thin)
    const [unitU, unitV] = unitSpan(p)
    const bottom = -p.dims[v] / 2, top = p.dims[v] / 2
    const depth = (key: number, most: number): number => {
      const r = createRng(seed ^ Math.imul(key + 1, 0x9e3779b1)).next()
      return Math.floor(r * r * (most + 1))
    }
    return (cell) => {
      const course = Math.round((cell.center[v] - bottom) / unitV - 0.5)
      const column = Math.round((cell.center[u] - faces.fromFace) / unitU - 0.5)
      const keyed = course % 2 === 0 ? 0.5 : 0
      const side = Math.min(cell.center[u] - faces.fromFace, faces.toFace - cell.center[u]) / unitU
      if (side < depth(course * 2, PANEL_EDGE_PILLAR) + keyed + 0.5) return true
      if ((cell.center[v] - bottom) / unitV < depth(100000 + column, PANEL_EDGE_BASE) + 1) return true
      // under the beam the strip is there along most of the bay, a course to three deep
      return (top - cell.center[v]) / unitV < Math.floor(createRng(seed ^ Math.imul(200001 + column, 0x9e3779b1)).next() * (PANEL_EDGE_BEAM + 1))
    }
  }

  const reinforcedBoxes = new WeakMap<ObjRT, PartRT[]>()
  /** The reinforced box parts of an object, in part order. Parts and their specs are fixed after `build`, so the filter runs once per object. */
  const reinforcedBoxesOf = (o: ObjRT): PartRT[] => {
    let found = reinforcedBoxes.get(o)
    if (!found) {
      found = o.parts.filter((m) => m.spec.reinforcement && m.spec.shape.kind === 'box')
      reinforcedBoxes.set(o, found)
    }
    return found
  }

  /**
   * A blast on the infill of a confined wall (`PANEL_PI`): the reflected pressure and impulse at the middle of the bay the charge faces (between the two
   * pillars around it, or the ends of the wall) decide whether that panel fails. A failed panel comes out whole into the side away from the charge; the
   * pillars and the bond beam around it are parts of their own and stay. Returns whether the panel came out.
   */
  const blastPanel = (o: ObjRT, p: PartRT, point: Vec3, energy: number, src?: string): boolean => {
    if (!p.staged || p.st.stripped || isLost(p) || !p.spec.units || p.spec.units.mortar === p.spec.material || p.spec.reinforcement) return false
    const [u, v] = planeAxes(p.thin)
    const lp = toLocal(p.pos, p.q, objLocal(o, point))
    const half = p.dims[u] / 2
    // the pillars standing in this wall, as positions along it
    const posts: { x: number; half: number }[] = []
    for (const m of reinforcedBoxesOf(o)) {
      if (m === p || isLost(m)) continue
      const mp = toLocal(p.pos, p.q, m.pos)
      if (Math.abs(mp[p.thin]) > p.dims[p.thin] + 0.15 || Math.abs(mp[u]) > half + 0.15 || m.dims[v] < p.dims[v] * 0.5) continue
      posts.push({ x: mp[u], half: m.dims[u] / 2 })
    }
    let from = -half, to = half, fromFace = -half, toFace = half
    for (const { x, half: w } of posts) {
      if (x <= lp[u] && x > from) { from = x; fromFace = x + w }
      if (x >= lp[u] && x < to) { to = x; toFace = x - w }
    }
    if (to - from < 0.2) return false
    // a panel fails in bending across its span: the wave has to load most of it, not one place (a grenade close to it breaks a hole there instead)
    const tnt = energy * DEFAULT_BLAST_IMPULSE.tntPerJoule
    const centre = objLocal(o, point)
    const span = to - from, height = p.dims[v]
    let loaded = 0
    for (const [fu, fv] of PANEL_POINTS) {
      const at: Vec3 = [0, 0, 0]
      at[u] = (from + to) / 2 + fu * span
      at[v] = fv * height
      at[p.thin] = Math.sign(lp[p.thin]) * p.dims[p.thin] / 2
      const r = vec.distance(toWorld(p.pos, p.q, at), centre)
      const side = sideOnOverpressure(tnt, r)
      // reflected peak pressure of a shock meeting a wall head on (Rankine-Hugoniot, air as an ideal gas)
      const reflected = 2 * side + (6 * side * side) / (side + 7 * 101325)
      const impulse = bodyImpulse(tnt, r)
      if (reflected > PANEL_PRESSURE && impulse > PANEL_IMPULSE && (reflected - PANEL_PRESSURE) * (impulse - PANEL_IMPULSE) >= PANEL_PI) loaded++
    }
    if (loaded < PANEL_POINTS_LOADED) return false
    const grid = gridOf(p)
    const worn = (p.rt.chips ??= {})
    const out: number[] = []
    const edge = panelEdge(p, { fromFace, toFace }, seedOf(...Array.from(`${o.id}|${p.spec.id}`, (char) => char.charCodeAt(0) / 1000), from))
    for (let i = 0; i < grid.length; i++) {
      const cell = grid[i]!
      if (!laidAt(p, worn, i)) continue
      if (cell.center[u] - cell.size[u] / 2 >= from - 1e-6 && cell.center[u] + cell.size[u] / 2 <= to + 1e-6 && !edge(cell)) out.push(i)
    }
    if (out.length === 0) return false
    for (const i of out) worn[i] = -1
    return knockOutUnits(o, p, point, energy, out, src)
  }

  /**
   * The blocks of `out` a blow at `wp` that throws them with `thrown` joules knocks out of a reinforced member that stay on a bar run through them (`PartRuntime.clinging`): the bond holds the
   * concrete cast on a bar (fib Model Code 2010 6.1.1, unconfined, good bond: τmax = `BOND_STRESS`·√fck up to a slip of `BOND_SLIP`), so stripping a block off it
   * takes τ·π·d·ℓ·s of work over the length ℓ of bar in the block. The blow gives a block what it throws with (in `knockOutUnits` the share `KNOCK_SHARE` of its
   * energy, the speed it gives its pieces; in `failPart` the energy of its fragments) spread over the sphere round where it struck, by the face the block turns to it: the block a round hits or the middle
   * of a blast is stripped bare, the blocks a few centimetres off a round's crater and those at the edge of a blast's breach stay on their bars, lumps large or
   * small (CLAUDE.md §16: every blow that bares a bar, not only the crack of a cut, `breakRagged`).
   */
  const grippedByBars = (o: ObjRT, p: PartRT, wp: Vec3, thrown: number, out: readonly number[]): { cells: number[]; piece: number[] } => {
    const r = p.spec.reinforcement
    const fck = p.mat.strength?.compressiveMPa
    if (!r || !fck || thrown <= 0 || !wornLocally(p)) return { cells: [], piece: [] }
    const bars = barsOf(p, r.spacing)
    const grid = gridOf(p)
    const at = toLocal(p.pos, p.q, objLocal(o, wp))
    const tau = BOND_STRESS * Math.sqrt(fck) * 1e6
    const kept: Array<{ i: number; on: Set<number>; v: Vec3; m: number }> = []
    for (const i of out) {
      const cell = grid[i]!
      const on = new Set<number>()
      let length = 0
      bars.forEach((bar, n) => {
        for (const [a, b] of clipBarsToVolume([bar], cell.center, cell.size)) {
          length += vec.distance(a, b)
          on.add(n)
        }
      })
      if (length <= 0) continue
      const strip = tau * Math.PI * r.diameter * length * BOND_SLIP
      const dist = Math.max(vec.distance(cell.center, at), Math.min(...cell.size) / 2)
      const face = Math.cbrt(cell.size[0] * cell.size[1] * cell.size[2]) ** 2
      const energy = (thrown * face) / (4 * Math.PI * dist * dist)
      if (energy >= strip) continue
      // the speed the blow drives it with, out from where it struck, before its bar stops it (every blow strikes a face of the member, half a block or more off the
      // middle of the nearest block: a round's entry, a charge's nearest point of the part, the middle of a breach on the face)
      const m = p.mat.density * cell.size[0] * cell.size[1] * cell.size[2]
      const away = vec.sub(cell.center, at)
      const len = vec.length(away)
      kept.push({ i, on, m, v: len > 1e-9 ? vec.scale(away, Math.sqrt((2 * energy) / m) / len) : [0, 0, 0] })
    }
    // two blocks next to each other along a bar they both sit on stay one piece unless the blow drives them apart with more than the crack between them takes
    // (relative kinetic energy ½·μ·|Δv|² against G_F over the face they share): far from the blow, where neighbours are driven alike, the lump is long; next to it, a block
    const gf = FRACTURE_ENERGY * (fck + MEAN_STRENGTH_MARGIN) ** FRACTURE_ENERGY_POWER
    const piece = kept.map((_, n) => n)
    const root = (n: number): number => (piece[n] === n ? n : (piece[n] = root(piece[n]!)))
    kept.forEach((a, n) => {
      const ca = grid[a.i]!
      kept.forEach((b, k) => {
        if (k <= n) return
        const cb = grid[b.i]!
        // side by side along a bar they share (along the member or across it, a wall's or a slab's cross bar), and the face between them across that bar
        const touchAlong = (ax: number): boolean => [0, 1, 2].every((x) => (x === ax ? Math.abs(Math.abs(ca.center[x]! - cb.center[x]!) - (ca.size[x]! + cb.size[x]!) / 2) <= 1e-6 : Math.abs(ca.center[x]! - cb.center[x]!) <= 1e-6))
        const common = [...a.on].find((bar) => b.on.has(bar) && touchAlong(barAxis(bars[bar]!)))
        if (common === undefined) return
        const way = barAxis(bars[common]!)
        const shared = [0, 1, 2].reduce((area, ax) => (ax === way ? area : area * Math.min(ca.size[ax]!, cb.size[ax]!)), 1)
        const mu = (a.m * b.m) / (a.m + b.m)
        const dv = vec.sub(a.v, b.v)
        if (0.5 * mu * vec.dot(dv, dv) < gf * shared) piece[root(k)] = root(n)
      })
    })
    return { cells: kept.map((c) => c.i), piece: kept.map((_, n) => root(n)) }
  }

  /**
   * Hangs the blocks `cells` on the bars of `p` (`PartRuntime.clinging`): `piece` (same order) says which of them are one piece of concrete (equal labels), each block its own piece
   * when not given. A piece's label is new to the part (`clingingPiece`). `boxes` (same order) is the concrete of each the bar keeps where the rest of its block flew
   * (`bondShells`); the whole block when not given (`clingingBox`).
   */
  const holdOnBars = (p: PartRT, cells: readonly number[], piece?: readonly number[], boxes?: ReadonlyArray<UnitCell | null>) => {
    if (cells.length === 0) return
    const labels = (p.rt.clingingPiece ??= [])
    let next = labels.reduce((most, l) => Math.max(most, l + 1), 0)
    // a block hung before pieces were kept is a piece of its own
    while (labels.length < (p.rt.clinging?.length ?? 0)) labels.push(next++)
    const kept = (p.rt.clingingBox ??= [])
    while (kept.length < (p.rt.clinging?.length ?? 0)) kept.push(null)
    for (const [n] of cells.entries()) {
      const box = boxes?.[n]
      kept.push(box ? { center: [box.center[0], box.center[1], box.center[2]], size: [box.size[0], box.size[1], box.size[2]] } : null)
    }
    const fresh = new Map<number, number>()
    cells.forEach((_, n) => {
      const local = piece?.[n] ?? n
      if (!fresh.has(local)) fresh.set(local, next + fresh.size)
      labels.push(fresh.get(local)!)
    })
    ;(p.rt.clinging ??= []).push(...cells)
  }


  /**
   * The concrete of the blocks `cells` of a reinforced member a blow knocks out that stays on the bars run through them: the bond zone of a deformed bar, the concrete locked
   * between its ribs and in the corners of its stirrups, a cover round it (`REBAR_COVER`, NBR 6118 7.4.7.6; past the bar's radius), is not thrown with the block: the
   * block breaks round it (Tepfers 1979: the bond cracks run out from the bar through the cover, not along its ribs) and the rest of it flies. Each block keeps one box per
   * bar through it (along the bar as far as it runs in the block, across it the bar's radius and the cover either side, within the block); boxes of one block that overlap
   * (a bar and the stirrup across it) are one lump, the box round both. A box as large as its block is the whole block. `flying` is what of the blocks flies, as boxes
   * (`boxMinus`), each with the middle of its block (`of`: it flies as the blow drove the block); `piece`, for each box, the bar it is on: the shells of one blow on one
   * bar are one piece of concrete along it.
   */
  const bondShells = (p: PartRT, cells: readonly number[]): { cells: number[]; boxes: UnitCell[]; piece: number[]; flying: Array<UnitCell & { of: Vec3 }>; whole: number[] } => {
    const r = p.spec.reinforcement
    const none = { cells: [], boxes: [], piece: [], flying: [], whole: [] }
    if (!r || cells.length === 0 || !wornLocally(p)) return none
    const bars = barsOf(p, r.spacing)
    const grid = gridOf(p)
    const half = r.diameter / 2 + REBAR_COVER
    const out: { cells: number[]; boxes: UnitCell[]; piece: number[]; flying: Array<UnitCell & { of: Vec3 }>; whole: number[] } = { cells: [], boxes: [], piece: [], flying: [], whole: [] }
    for (const i of cells) {
      const cell = grid[i]!
      const lo0 = [0, 1, 2].map((k) => cell.center[k]! - cell.size[k]! / 2)
      const hi0 = [0, 1, 2].map((k) => cell.center[k]! + cell.size[k]! / 2)
      let zones: Array<{ lo: number[]; hi: number[]; bar: number }> = []
      bars.forEach((bar, n) => {
        for (const [a, b] of clipBarsToVolume(belowCut(p, [bar]), cell.center, cell.size)) {
          const way = barAxis(bar)
          const mid = vec.scale(vec.add(a, b), 0.5)
          zones.push({
            lo: [0, 1, 2].map((k) => Math.max(lo0[k]!, k === way ? Math.min(a[k]!, b[k]!) : mid[k]! - half)),
            hi: [0, 1, 2].map((k) => Math.min(hi0[k]!, k === way ? Math.max(a[k]!, b[k]!) : mid[k]! + half)),
            bar: n,
          })
        }
      })
      // the zones of one block that overlap are one lump of it
      for (let merged = true; merged; ) {
        merged = false
        for (let a = 0; a < zones.length && !merged; a++) {
          for (let b = a + 1; b < zones.length && !merged; b++) {
            const za = zones[a]!, zb = zones[b]!
            if (![0, 1, 2].every((k) => za.lo[k]! < zb.hi[k]! - 1e-9 && zb.lo[k]! < za.hi[k]! - 1e-9)) continue
            zones[a] = { lo: za.lo.map((v, k) => Math.min(v, zb.lo[k]!)), hi: za.hi.map((v, k) => Math.max(v, zb.hi[k]!)), bar: Math.min(za.bar, zb.bar) }
            zones = zones.filter((_, k) => k !== b)
            merged = true
          }
        }
      }
      zones = zones.filter((z) => [0, 1, 2].every((k) => z.hi[k]! - z.lo[k]! > 1e-9))
      if (zones.length === 0) continue
      const boxes = zones.map((z): UnitCell => ({ center: [(z.lo[0]! + z.hi[0]!) / 2, (z.lo[1]! + z.hi[1]!) / 2, (z.lo[2]! + z.hi[2]!) / 2], size: [z.hi[0]! - z.lo[0]!, z.hi[1]! - z.lo[1]!, z.hi[2]! - z.lo[2]!] }))
      const flying = boxes.reduce<UnitCell[]>((left, box) => left.flatMap((piece) => boxMinus(piece, box)), [cell])
      if (flying.length === 0) {
        out.whole.push(i)
        continue
      }
      boxes.forEach((box, n) => {
        out.cells.push(i)
        out.boxes.push(box)
        out.piece.push(zones[n]!.bar)
      })
      out.flying.push(...flying.map((piece) => ({ ...piece, of: cell.center })))
    }
    return out
  }

  /** Takes the units `out` (indices of the part's grid) out of a wall of units: they fly from `wp` as clumps, what they leave with nothing under it comes down, and one `chip` says so. */
  // `d`: the way the blow came (a round's line; a blast's from its point to the part when not given)
  // `drive`: how much more the units go along `d` than out from `wp` (`CHIP_DRIVE`; a blast's wave, `BLAST_DRIVE`)
  // `held`: blocks that come out of the concrete but stay gripped by a bar (`PartRuntime.clinging`): the part opens there and keeps their mass, nothing flies
  // `ofCut`: the units are the broken face of a cut already open (`breakRagged`): the bands they empty are that cut, not a new one (`cutBandsGone` is not asked), and
  // the cut bares the bars and settles the structure when both its faces are broken
  // `lumps`: units of `out` a bar gripped (`clinging`) and the lumps they hang in drawn on it (part frame, turned by `turn` into its own axes; the blocks of one lump share it), and
  // `lumpVolume` the concrete in them (a block's, or what of it its bar kept: `clingingBox`): each lump comes down on its own from there, not clumped with the concrete
  const knockOutUnits = (o: ObjRT, p: PartRT, wp: Vec3, energy: number, out: readonly number[], src?: string, d?: Vec3, drive = CHIP_DRIVE, severed?: { point: Vec3; normal: Vec3 }, held: readonly number[] = [], ofCut = false, lumps: ReadonlyMap<number, ReadonlyArray<UnitCell & { turn?: Quat }>> = new Map(), lumpVolume = 0): boolean => {
    const [u, v] = planeAxes(p.thin)
    const op = p.st.opening ? toLocal(p.pos, p.q, p.st.opening.center) : null
    const grid = gridOf(p)
    const worn = (p.rt.chips ??= {})
    const castHere = castCells(p)
    out = out.filter((i) => !castHere.has(i))
    held = held.filter((i) => !castHere.has(i))
    // what the blow did not throw off the bars stays on them (a cut's own face and what drops off it chose theirs: `breakRagged`, `dropAboveCut`)
    const gripped = ofCut ? { cells: [], piece: [] } : grippedByBars(o, p, wp, energy * KNOCK_SHARE, out.filter((i) => !lumps.has(i)))
    if (gripped.cells.length > 0) out = out.filter((i) => !gripped.cells.includes(i))
    // of the blocks it throws off the bars, the bond zone round each bar stays on it (`bondShells`): the rest of the block flies
    const shells = ofCut || energy <= 0 ? bondShells(p, []) : bondShells(p, out.filter((i) => !lumps.has(i)))
    const shelled = new Set([...shells.cells, ...shells.whole])
    if (shelled.size > 0) out = out.filter((i) => !shelled.has(i))
    if (out.length === 0 && held.length === 0 && gripped.cells.length === 0 && shelled.size === 0) return false
    for (const i of [...out, ...held, ...gripped.cells, ...shelled]) worn[i] = -1
    // the crack of a cut runs round the blocks it leaves on a bar, not between two of them on the same bar: they are one piece; those a blow left on the bars are
    // in the pieces it did not crack apart
    holdOnBars(p, held, held.map(() => 0))
    holdOnBars(p, gripped.cells, gripped.piece)
    holdOnBars(p, shells.whole)
    holdOnBars(p, shells.cells, shells.piece, shells.boxes)
    held = [...held, ...gripped.cells, ...shelled]
    // laid units over a gap come down; cast concrete (a pillar, a beam: its units are of its own material) is one piece held by its bars, and stands
    const bonded = bondedPlate(o, p)
    const cast = p.spec.units?.mortar === p.spec.material || bonded
    const loose = cast ? [] : wedgedUnder(o, p, unsupportedCells(grid, p.thin, p.dims, (i) => worn[i] !== -1 && !(op && p.st.opening && Math.hypot(grid[i]!.center[u] - op[u], grid[i]!.center[v] - op[v]) <= p.st.opening.radius))).filter((i) => !castHere.has(i))
    for (const i of loose) worn[i] = -1
    const blown = out.filter((i) => !lumps.has(i)).map((i) => grid[i]!), fallen = loose.map((i) => grid[i]!)
    const hasLumps = out.some((i) => lumps.has(i))
    const volume = (cells: readonly UnitCell[]) => cells.reduce((sum, cell) => sum + cell.size[0] * cell.size[1] * cell.size[2], 0)
    // what of a shelled block flies is the block round the concrete its bars keep (`shells.flying`): its own pieces, not clumped with whole blocks into boxes round the kept concrete
    const blownMass = Math.min(p.st.mass, p.mat.density * (volume(blown) + volume(shells.flying)))
    const shellMass = blownMass > 0 ? (blownMass * volume(shells.flying)) / (volume(blown) + volume(shells.flying)) : 0
    const lumpMass = Math.min(p.st.mass - blownMass, p.mat.density * lumpVolume)
    const fallenMass = Math.min(p.st.mass - blownMass - lumpMass, p.mat.density * volume(fallen))
    const speed = clamp(Math.sqrt((2 * energy * KNOCK_SHARE) / Math.max(blownMass, 0.05)), 1, 12)
    // what flies is bricks and clumps of a few still held by their mortar (at most `unitClumps` of them, a quarter of that for what comes down), and
    // flakes of the plaster that was on them; never slabs of a whole bay
    const { c, q } = partXf(o, p)
    const chipped = (p.st.chipped ??= [])
    const tag = `x${chipped.length}_`
    const holes = localHolesOf(p)
    const fragments = [
      ...cellFragments(o, p, clumpUnits(blown, p.thin, unitSpan(p), unitClumps), wp, d ?? null, speed, blownMass - shellMass, tag, true, holes, drive),
      ...(shells.flying.length > 0 ? cellFragments(o, p, clumpPieces(shells.flying, p.thin, unitSpan(p), unitClumps), wp, d ?? null, speed, shellMass, `${tag}s`, true, holes, drive) : []),
      ...(fallen.length > 0 ? cellFragments(o, p, clumpUnits(fallen, p.thin, unitSpan(p), fallenClumps), wp, null, 0.3, fallenMass, `${tag}f`, true, holes) : []),
      ...(hasLumps ? cellFragments(o, p, [...new Set(out.flatMap((i) => lumps.get(i) ?? []))], wp, null, 0.3, lumpMass, `${tag}l`, true, holes) : []),
      ...plasterFlakes(o, p, [...blown, ...[...new Set(shells.cells)].map((i) => grid[i]!)], wp, speed, `${tag}p`),
    ]
    const cells = [...out.map((i) => grid[i]!), ...fallen, ...held.map((i) => grid[i]!)]
    p.st.holes = p.st.holes.filter((_, k) => !cells.some((cell) => holeInBox(cell.center, cell.size, holes[k]!)))
    const lo: Vec3 = [Infinity, Infinity, Infinity], hi: Vec3 = [-Infinity, -Infinity, -Infinity]
    for (const cell of cells) {
      chipped.push({ center: [cell.center[0], cell.center[1], cell.center[2]], size: [cell.size[0], cell.size[1], cell.size[2]] })
      for (let k = 0; k < 3; k++) {
        lo[k] = Math.min(lo[k]!, cell.center[k]! - cell.size[k]! / 2)
        hi[k] = Math.max(hi[k]!, cell.center[k]! + cell.size[k]! / 2)
      }
    }
    if (cells.length > 0) markHostedDirty(o, p.spec.id)
    p.st.mass = Math.max(0, p.st.mass - blownMass - lumpMass - fallenMass)
    p.rt.removed = (p.rt.removed ?? 0) + blownMass + lumpMass + fallenMass
    markDamaged(p)
    setStage(o, p, 1, {}, src)
    const center = toWorld(c, q, [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2])
    const units = cells.map((cell) => ({ center: toWorld(c, q, cell.center), size: [cell.size[0], cell.size[1], cell.size[2]] as Vec3 }))
    emit({ ...base(o, src), type: 'chip', part: p.spec.id, center, size: [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]], rotation: q, fragments, units, ...(severed ? { severed } : {}) })
    debris(o, p, p.mat.breakDebris, center, vec.normalize(vec.sub(center, wp), [0, 1, 0]), 14, 3, src)
    // a band of a member whose blocks all came out has no concrete left across its section: it is cut there (a round through the gap meets no concrete to wear any more);
    // the cut bares the bars itself (`giveAtCut`), once
    const cut = wornLocally(p) && !ofCut && cutBandsGone(o, p, cells, d ?? vec.normalize(vec.sub(partXf(o, p).c, wp), [1, 0, 0]), src)
    // the face of a cut is bared and the structure settled by the cut itself once both its faces broke (`giveAtCut`), not once per face
    if (p.spec.reinforcement && !cut && !ofCut) exposeRebar(o, p, src)
    if (bonded) settleBonded(o, p, wp, d ?? null, src)
    if (p.structural && !isLost(p) && !ofCut) {
      // inside an operation the blocks out wait with the rest of its changes (`loosened`) for one solve before what reads the loads, not one per part chipped
      if (runDepth > 0) loosened(o, [], 'break', src)
      else solveStructure(o)
      collapseCheck(o, src)
    }
    return true
  }

  /** The bands of a member (`MEMBER_BAND` along it) the `cells` that came out were in, now with no block left in them, are cut: the first one gives way there (`giveAtCut`). */
  const cutBandsGone = (o: ObjRT, p: PartRT, cells: readonly UnitCell[], d: Vec3, src?: string): boolean => {
    const along = alongOf(p)
    const bands = Math.max(1, Math.round(p.dims[along] / MEMBER_BAND))
    const height = p.dims[along] / bands
    const bandOf = (at: number) => clamp(Math.floor(((at + p.dims[along] / 2) / p.dims[along]) * bands), 0, bands - 1)
    const grid = gridOf(p)
    const gone = p.rt.chips ?? {}
    const worn = (p.rt.bands ??= {})
    const [u, v] = [0, 1, 2].filter((k) => k !== along) as [number, number]
    const standing = (band: number): UnitCell[] => grid.filter((cell, i) => gone[i] !== -1 && bandOf(cell.center[along]) === band)
    // two blocks bear on each other across a band's end where their sections overlap
    const bearOn = (a: UnitCell, b: UnitCell): boolean =>
      Math.abs(a.center[u] - b.center[u]) < (a.size[u] + b.size[u]) / 2 - 1e-6 && Math.abs(a.center[v] - b.center[v]) < (a.size[v] + b.size[v]) / 2 - 1e-6
    for (const band of new Set(cells.map((cell) => bandOf(cell.center[along])))) {
      if ((worn[band] ?? 0) >= 1) continue
      const left = standing(band)
      const center = -p.dims[along] / 2 + (band + 0.5) * height
      if (left.length === 0) {
        worn[band] = 1
        return giveAtCut(o, p, src, { at: alongAt(along, center), d })
      }
      // the load goes from band to band only through a block standing on a block: where none of this band's does on the next one's (a block out at the front
      // under one out at the back, the cut gone round the bars), the member is cut at that end as if the band were gone
      for (const next of [band - 1, band + 1]) {
        if (next < 0 || next >= bands || (worn[next] ?? 0) >= 1) continue
        const beyond = standing(next)
        if (beyond.length === 0 || left.some((a) => beyond.some((b) => bearOn(a, b)))) continue
        worn[band] = 1
        worn[next] = 1
        return giveAtCut(o, p, src, { at: alongAt(along, (center + (-p.dims[along] / 2 + (next + 0.5) * height)) / 2), d })
      }
    }
    return false
  }

  /**
   * A blow on a member cast in blocks round its cage (`wornLocally`: a pillar, a beam, a pole) crushes what is nearest where it lands, as far as its energy goes. Crushing a
   * brittle solid takes energy in proportion to the volume crushed (Kick's law of comminution, 1885): `hits.blunt.unitJoules` per kilogram of the material, so a blow of `energy`
   * takes V = (E − `floor`) / (unitJoules·ρ) of the concrete, the blocks nearest it first, and its crater reaches as the cube root of its energy. Where the blocks at the point
   * are gone already the blow goes on into those behind and beside the gap, as the next round goes on into the block behind (`wearMember`). A bar it bares on its way is kinked
   * out of line, held by the concrete either side: plastic hinges at M₀ = σ₀d³/6 at both ends and twice in the middle turn a right angle, 4·M₀·π/2 of work (N. Jones, Structural
   * Impact, 1989, as `curlTurn`); kinked, it has buckled and carries no compression across the cut, but it is not cut: pulled it still holds (`PartRuntime.bentBars`), and what
   * stood on the cut leans on the bars left (`reyield`) or comes down (`dropAboveCut`). A member with no concrete and no bar left to carry it is gone (`loseCage`). What a block or
   * a bar could not take of the blow wears it for the next (`PartRuntime.chips`, as `chipUnits`; `PartRuntime.barWork`), and what is left once nothing is in its way
   * stretches the kinked bars it reaches until they tear: the energy of a blow is all spent. It is crushed where
   * it was struck, never stripped whole (`stripPart`).
   */
  // `drive`: how much more the blocks go along `d` than out from `wp` (`knockOutUnits`; a blast's wave, `BLAST_DRIVE`)
  const crushMember = (o: ObjRT, p: PartRT, wp: Vec3, energy: number, d: Vec3, src?: string, drive = CHIP_DRIVE, only?: (cell: UnitCell) => boolean): void => {
    const r = p.spec.reinforcement
    const rule = p.mat.hits?.blunt
    const perM3 = (rule?.unitJoules ?? chipEnergy) * p.mat.density
    let budget = energy - (rule?.floor ?? 0)
    if (!r || perM3 <= 0 || budget <= 0 || isLost(p)) return
    const lp = toLocal(p.pos, p.q, objLocal(o, wp))
    const grid = gridOf(p)
    const worn = (p.rt.chips ??= {})
    const kink = 2 * Math.PI * ((rebarYield(r) * r.diameter ** 3) / 6)
    const cutBefore = p.rt.severedBars ?? []
    const bentBefore = p.rt.bentBars ?? []
    const work = (p.rt.barWork ??= {})
    const items: Array<{ at: number; cell: number } | { at: number; bar: number; point: Vec3 }> = []
    grid.forEach((cell, i) => {
      if (!laidAt(p, worn, i) || (only && !only(cell))) return
      items.push({ at: Math.hypot(...[0, 1, 2].map((k) => Math.max(0, Math.abs(lp[k]! - cell.center[k]!) - cell.size[k]! / 2))), cell: i })
    })
    barsOf(p, r.spacing).forEach(([a, b], i) => {
      if (cutBefore.includes(i) || bentBefore.includes(i)) return
      const ab = vec.sub(b, a)
      const point = vec.madd(a, ab, clamp(vec.dot(vec.sub(lp, a), ab) / Math.max(vec.dot(ab, ab), 1e-12), 0, 1))
      items.push({ at: vec.distance(lp, point), bar: i, point })
    })
    items.sort((x, y) => x.at - y.at)
    const out: number[] = []
    const kinked: Array<{ bar: number; point: Vec3 }> = []
    const taken = new Set<number>()
    // a bar is bared where no block it is cast in is left (the blocks nearer the blow than the bar went before it is reached)
    const inConcrete = (x: Vec3): boolean => grid.some((cell, i) => worn[i] !== -1 && !taken.has(i) && [0, 1, 2].every((k) => Math.abs(x[k]! - cell.center[k]!) <= cell.size[k]! / 2 + 1e-6))
    for (const item of items) {
      if ('bar' in item) {
        if (inConcrete(item.point)) continue
        // the bar takes what is left of the blow: bent so far, it is kinked by the blow that brings what it still lacks (`PartRuntime.barWork`, as `chips` for a block)
        const owed = kink - (work[item.bar] ?? 0)
        if (budget < owed) {
          work[item.bar] = (work[item.bar] ?? 0) + budget
          budget = 0
          break
        }
        budget -= owed
        delete work[item.bar]
        kinked.push(item)
        continue
      }
      const cell = grid[item.cell]!
      const cost = perM3 * cell.size[0] * cell.size[1] * cell.size[2] - Math.max(0, worn[item.cell] ?? 0)
      if (budget < cost) {
        worn[item.cell] = Math.max(0, worn[item.cell] ?? 0) + budget
        budget = 0
        break
      }
      budget -= cost
      taken.add(item.cell)
      out.push(item.cell)
    }
    markDamaged(p)
    // where the bars are kinked, in the world: the blocks out may cut the member there (`cutBandsGone`), and the piece over the cut is a part of its own then (`partAtCut`)
    const { c, q } = partXf(o, p)
    const sparks = kinked.map(({ point }) => toWorld(c, q, point))
    const before = o.parts.length
    if (out.length > 0) knockOutUnits(o, p, wp, energy, out, src, d, drive)
    if (isLost(p)) return
    // the bars of a member cut through are one set across the cut (`barsOf`: every piece has the member's, by the same index): a bar kinked there is kinked for
    // every piece of that member, whichever of them it was kinked in. Only its pieces: a cut that could not part it (`partAtCut`) hinges on its joints to other
    // members (the bond beam on a pillar), whose bars are their own and are not kinked by a blow on this one
    const memberOf = (q: PartRT): string => o.cutFrom?.get(q.spec.id) ?? q.spec.id
    const holder = hingeHolder(o, p)
    const hinged = memberOf(holder) === memberOf(p) ? holder : p
    const across = hingeJoints(o, hinged).map((j) => o.parts[j.ia === o.idx.get(hinged.spec.id) ? j.ib : j.ia]!)
    const pieces = new Set([p, hinged, ...[...o.parts.slice(before), ...across].filter((piece) => cutPieces.has(piece.spec) && memberOf(piece) === memberOf(p))])
    for (const piece of kinked.length > 0 ? pieces : []) {
      const bent = (piece.rt.bentBars ??= [])
      for (const { bar } of kinked) if (!bent.includes(bar)) bent.push(bar)
      markDamaged(piece)
    }
    // what the blow still has once the concrete and the kinks in its way took theirs stretches the kinked bars it reaches, held in the concrete either side, until they
    // tear: a bar pushed across its bare run pulls along all of it before it necks, A·L·f_st·A_gt of work (its grade's tensile strength and elongation at the greatest
    // force, NBR 7480), L that run (`bareAcross`) and at least the 10 Φ the elongation is measured on. Torn, it is cut (`severedBars`): the energy of a blow is all spent
    const torn: number[] = []
    const grade = steelGrade(r)
    if (budget > 0 && grade) {
      const at = toLocal(p.pos, p.q, objLocal(o, wp))
      const bars = barsOf(p, r.spacing)
      const cutNow = p.rt.severedBars ?? []
      const area = (Math.PI * r.diameter ** 2) / 4
      const near = (p.rt.bentBars ?? []).flatMap((bar) => {
        const ends = bars[bar]
        if (!ends || cutNow.includes(bar)) return []
        const ab = vec.sub(ends[1], ends[0])
        const point = vec.madd(ends[0], ab, clamp(vec.dot(vec.sub(at, ends[0]), ab) / Math.max(vec.dot(ab, ab), 1e-12), 0, 1))
        // a bar still in its concrete where the blow is is out of its reach
        return gridOf(p).some((cell, i) => laidAt(p, p.rt.chips, i) && [0, 1, 2].every((k) => Math.abs(point[k]! - cell.center[k]!) <= cell.size[k]! / 2 + 1e-6)) ? [] : [{ bar, at: vec.distance(at, point) }]
      }).sort((x, y) => x.at - y.at)
      for (const { bar } of near) {
        const run = Math.max(TEAR_GAUGE_BARS * r.diameter, ...[...pieces].map((piece) => {
          const ends = barsOf(piece, r.spacing)[bar]
          return ends ? bareAcross(o, piece, ends[0], hingeJoints(o, piece)) : 0
        }))
        const owed = area * run * grade.ultimateMPa * 1e6 * grade.uniformElongation - (work[bar] ?? 0)
        if (budget < owed) {
          work[bar] = (work[bar] ?? 0) + budget
          budget = 0
          break
        }
        budget -= owed
        delete work[bar]
        torn.push(bar)
      }
      for (const piece of torn.length > 0 ? pieces : []) {
        const cut = (piece.rt.severedBars ??= [])
        for (const bar of torn) if (!cut.includes(bar)) cut.push(bar)
        markDamaged(piece)
      }
    }
    for (const at of sparks) debris(o, p, 'sparks', at, vec.scale(d, -1), 6, 3, src)
    if (kinked.length + torn.length > 0 && hinged.rt.hinges?.length) {
      const moment = barsMoment(o, hinged)
      reyield(o, hinged, moment, src)
      if (moment <= 0) dropAboveCut(o, hinged, wp, src)
    }
    // a piece with no concrete and no bar left to carry it is gone; the others show the bars kinked
    for (const piece of pieces) {
      if (isLost(piece)) continue
      if (cageLeft(piece) <= 0 && gridOf(piece).every((_, i) => !laidAt(piece, piece.rt.chips, i))) loseCage(o, piece, src)
      else if (kinked.length + torn.length > 0) exposeRebar(o, piece, src)
    }
  }

  /**
   * The units of a wall of laid units (brick or block in its mortar) that a removal left with no bearing down to the bottom of the wall (`unsupportedCells`):
   * an island of bricks over the edge of a hole, a unit held by a corner. They come down as debris (one `chip` with `units`, the pieces clumped as they
   * fall), leave the part (`PartState.chipped`, so shots and rays pass where they were) and their marks go with them. Returns how many units fell.
   */
  /**
   * Whether each unit of the bottom course of a wall of units still has its bed: a unit whose bed lies over the opening of the part it bears on (a slab a blast
   * opened under it) stands on nothing. Undefined when no part it bears on has an opening: the bottom course stands, as it always did.
   */
  const bedOverHoles = (o: ObjRT, p: PartRT, grid: readonly UnitCell[]): ((index: number) => boolean) | undefined => {
    const bases = (o.byPart.get(p.spec.id) ?? []).filter((j) => j.bears === 'a_on_b' && j.spec.a === p.spec.id && !j.st.open).map((j) => o.parts[j.ib]).filter((q) => !!q.st.opening)
    if (bases.length === 0) return undefined
    const [, v] = planeAxes(p.thin)
    const bed: Vec3 = [0, 0, 0]
    return (i) => {
      const cell = grid[i]!
      bed[0] = cell.center[0]; bed[1] = cell.center[1]; bed[2] = cell.center[2]
      bed[v] = cell.center[v] - cell.size[v] / 2
      const at = toWorld(p.pos, p.q, bed)
      return !bases.some((q) => insideOpening(o, q, at))
    }
  }

  /** The point (object frame) is within `disc` (object frame) in the plane of `p`. */
  const inDiscOf = (p: PartRT, disc: { readonly center: Vec3; readonly radius: number }, objectPoint: Vec3): boolean => {
    const [u, v] = planeAxes(p.thin)
    const lp = toLocal(p.pos, p.q, objectPoint)
    const lc = toLocal(p.pos, p.q, disc.center)
    return Math.hypot(lp[u] - lc[u], lp[v] - lc[v]) <= disc.radius
  }

  /**
   * What hangs from `q` (or is fixed on it) by a joint that carries no load lets go where the opening of `q` took away what held it: a lamp under a slab
   * hangs on while steel still crosses the hole over it, and falls once the blast tore the steel there (`st.torn`) or when no steel crosses the hole at all.
   */
  const releaseOverOpening = (o: ObjRT, q: PartRT, src?: string): void => {
    const op = q.st.opening
    if (!op) return
    const opened: JointRT[] = []
    for (const j of o.byPart.get(q.spec.id) ?? []) {
      if (j.st.open || j.bears) continue
      const p = o.parts[j.spec.a === q.spec.id ? j.ib : j.ia]
      if (p.structural || isLost(p)) continue
      const box = aabbOf(p.spec.shape, p.pos, p.q)
      const at: Vec3 = [(box.min[0] + box.max[0]) / 2, (box.min[1] + box.max[1]) / 2, (box.min[2] + box.max[2]) / 2]
      if (!inDiscOf(q, op, at)) continue
      if (q.spec.reinforcement && !(q.st.torn && inDiscOf(q, q.st.torn, at))) continue
      j.st.open = true
      j.st.openedBy = 'part_lost'
      opened.push(j)
    }
    if (opened.length > 0) loosened(o, opened, 'part_lost', src)
  }

  /** The walls of units bearing on `q` drop what of them stood over the opening it just got (their bottom course loses its bed there). */
  const dropOverOpening = (o: ObjRT, q: PartRT, src?: string): void => {
    for (const j of o.byPart.get(q.spec.id) ?? []) {
      if (j.bears !== 'a_on_b' || j.spec.b !== q.spec.id || j.st.open) continue
      const p = o.parts[j.ia]
      if (p.spec.units && !isLost(p)) dropUnsupported(o, p, src)
    }
    releaseOverOpening(o, q, src)
  }

  const dropUnsupported = (o: ObjRT, p: PartRT, src?: string): number => {
    if (!p.spec.units || p.spec.units.mortar === p.spec.material || p.st.stripped || isLost(p)) return 0
    const [u, v] = planeAxes(p.thin)
    const grid = gridOf(p)
    const worn = (p.rt.chips ??= {})
    const op = p.st.opening ? toLocal(p.pos, p.q, p.st.opening.center) : null
    const opened = (cell: UnitCell): boolean => !!op && !!p.st.opening && Math.hypot(cell.center[u] - op[u], cell.center[v] - op[v]) <= p.st.opening.radius
    const castHere = castCells(p)
    const loose = wedgedUnder(o, p, unsupportedCells(grid, p.thin, p.dims, (i) => worn[i] !== -1 && !opened(grid[i]!), bedOverHoles(o, p, grid))).filter((i) => !castHere.has(i))
    if (loose.length === 0) return 0
    for (const i of loose) worn[i] = -1
    const fallen = loose.map((i) => grid[i]!)
    const mass = Math.min(p.st.mass, p.mat.density * fallen.reduce((sum, cell) => sum + cell.size[0] * cell.size[1] * cell.size[2], 0))
    const { c, q } = partXf(o, p)
    const chipped = (p.st.chipped ??= [])
    const lo: Vec3 = [Infinity, Infinity, Infinity], hi: Vec3 = [-Infinity, -Infinity, -Infinity]
    for (const cell of fallen) {
      for (let k = 0; k < 3; k++) {
        lo[k] = Math.min(lo[k]!, cell.center[k]! - cell.size[k]! / 2)
        hi[k] = Math.max(hi[k]!, cell.center[k]! + cell.size[k]! / 2)
      }
    }
    const center = toWorld(c, q, [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2])
    const fragments = cellFragments(o, p, clumpUnits(fallen, p.thin, unitSpan(p), fallenClumps), vec.add(center, [0, 1, 0]), null, 0.3, mass, `u${chipped.length}_`, true)
    const holes = localHolesOf(p)
    p.st.holes = p.st.holes.filter((_, k) => !fallen.some((cell) => marksInBox(cell.center, cell.size, undefined, [holes[k]!]).length > 0))
    for (const cell of fallen) chipped.push({ center: [cell.center[0], cell.center[1], cell.center[2]], size: [cell.size[0], cell.size[1], cell.size[2]] })
    markHostedDirty(o, p.spec.id)
    p.st.mass = Math.max(0, p.st.mass - mass)
    p.rt.removed = (p.rt.removed ?? 0) + mass
    markDamaged(p)
    const units = fallen.map((cell) => ({ center: toWorld(c, q, cell.center), size: [cell.size[0], cell.size[1], cell.size[2]] as Vec3 }))
    emit({ ...base(o, src), type: 'chip', part: p.spec.id, center, size: [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]], rotation: q, fragments, units })
    debris(o, p, p.mat.breakDebris, center, [0, -1, 0], 6, 1, src)
    return loose.length
  }

  /**
   * A reinforced concrete part with a place shot away gives there, not as a whole: what rests on it no longer bears on it (the bond beam on a pillar cut
   * under its top goes on resting on its wall and the other pillars), and the part stays as it is, the concrete above the cut held by the cage. Returns
   * false when nothing rested on it, for the whole part to break as before.
   */
  /**
   * Moment (N·m) the bars of a reinforced member still hold across a cut through its section, the weight above it (`weight`, N) on them. Each bar left (`severedBars`
   * taken off) carries a force between its yield pulled and what it holds pressed (`barHolds`: buckling over the length of it with no concrete round it, `bareAcross`),
   * and turns it about the axis by its distance from it along the lean (`toward`, object frame): pressed on the side the top leans to, pulled on the other. The forces
   * add up to the weight (C − T = W); of all the ways they can, the steel holds the one that turns most (the plastic moment): every bar at its limit the way it turns,
   * and the weight taken first by the bars that turn least (those on the axis, then the nearest). With the bars unable to carry the weight, or the whole cage able to
   * sway over the cut under it (`barHolds` with the top free, K = 1, summed), it is 0. A bar bared a band (10 cm) still yields; bared 60 cm by a charge it buckles under
   * half of that, and with the bars of the charge's face cut the top folds toward it. Without `toward` (or a hinge's), half the bars each way at the lever between the rows.
   */
  const barsMoment = (o: ObjRT, p: PartRT, toward: Vec3 | undefined = p.rt.hinges?.[0]?.toward, weight = p.rt.hinges?.[0]?.weight ?? 0, across: readonly JointRT[] = hingeJoints(o, p)): number => {
    const r = p.spec.reinforcement
    if (!r) return 0
    const bars = barsOf(p, r.spacing)
    const cut = p.rt.severedBars ?? []
    const along = alongOf(p)
    const steel = materials.get(r.material)
    const fy = rebarYield(r)
    const yieldForce = Math.PI * (r.diameter / 2) ** 2 * fy
    if (!toward) {
      const side = Math.min(...p.dims.filter((_, a) => a !== along))
      return (Math.max(0, bars.length - cut.length) / 2) * yieldForce * Math.max(0, side - 2 * REBAR_COVER)
    }
    const lean = rotateVec(quat.conjugate(p.q), toward)
    const elastic = (steel?.bending?.elasticGPa ?? STEEL_ELASTIC_GPA) * 1e9
    const left: Array<{ at: number; pressed: number; force: number }> = []
    let sway = 0
    const bent = p.rt.bentBars ?? []
    bars.forEach(([a], i) => {
      if (cut.includes(i)) return
      const bare = bareAcross(o, p, a, across)
      const bow = bowAt(o, p, a, r.diameter)
      // a bar a blow kinked has buckled already: it holds nothing pressed, and still pulls (`PartRuntime.bentBars`)
      const kinked = bent.includes(i)
      if (!kinked) sway += barHolds(r.diameter, bare, BAR_SWAY_K, fy, elastic, bow)
      const at = a.reduce((sum, x, k) => (k === along ? sum : sum + x * lean[k]!), 0)
      const pressed = kinked ? 0 : barHolds(r.diameter, bare, BAR_BUCKLING_K, fy, elastic, bow)
      // each at the limit that turns the way the top leans; on the axis it turns nothing either way
      left.push({ at, pressed, force: at > 1e-6 ? pressed : at < -1e-6 ? -yieldForce : 0 })
    })
    if (sway < weight) return 0
    let short = weight - left.reduce((sum, bar) => sum + bar.force, 0)
    // the weight left over (or the push too much) goes to the bars that turn least for it
    for (const bar of [...left].sort((x, y) => Math.abs(x.at) - Math.abs(y.at))) {
      if (Math.abs(short) < 1e-9) break
      const room = short > 0 ? bar.pressed - bar.force : -yieldForce - bar.force
      const move = short > 0 ? Math.min(short, room) : Math.max(short, room)
      bar.force += move
      short -= move
    }
    if (Math.abs(short) > 1e-6) return 0
    return Math.max(0, left.reduce((sum, bar) => sum + bar.force * bar.at, 0))
  }

  /** Share of its capacity a structural part still has (`capacityScaleWith`), its cage's share bounded by what its bars hold bare (`cageHolds`). */
  const capacityScale = (p: PartRT, borne?: BorneAt, through?: ThroughAt): number => capacityScaleWith(p, () => cageHolds(p), borne, through)

  /**
   * Share of its capacity (`cap`, kg) the bars of a standing reinforced part hold where its concrete is gone: each bar left (not cut, nor kinked: `cageLeft`) holds what it
   * holds pressed over the length it stands bare (`barHolds` at the sway's K, as the whole cage over a cut in `barsMoment`): all of a stripped part, else the longest run
   * of it with no concrete round it (`bareRuns`). A cage bared a band still holds its share (the reinforcement's `residualCapacity`); bared two metres its bars buckle
   * under a few hundred newtons (Euler), and what stood on it comes down (CLAUDE.md §12). A lying part's bars hang what they carry in tension: no bound.
   */
  const cageHolds = (p: PartRT): number => {
    const r = p.spec.reinforcement
    if (!r || !(p.cap > 0) || !standsUp(p)) return Infinity
    const along = alongOf(p)
    const cut = p.rt.severedBars ?? []
    const bent = p.rt.bentBars ?? []
    const fy = rebarYield(r)
    const elastic = (materials.get(r.material)?.bending?.elasticGPa ?? STEEL_ELASTIC_GPA) * 1e9
    let holds = 0
    barsOf(p, r.spacing).forEach(([a], i) => {
      if (cut.includes(i) || bent.includes(i)) return
      holds += barHolds(r.diameter, p.st.stripped ? p.dims[along] : bareRuns(p, a, along).longest, BAR_SWAY_K, fy, elastic)
    })
    return holds / GRAVITY / p.cap
  }

  /**
   * Newtons a bar of `diameter` bared `bare` metres holds pressed: its yield, or less where it buckles first, by the effective length `k·bare` (Euler past the
   * slenderness where the two meet, Johnson's parabola short of it: a short stocky bar yields, a long slender one bows).
   */
  const barHolds = (diameter: number, bare: number, k: number, fy: number, elastic: number, bow = 0): number => {
    const area = Math.PI * (diameter / 2) ** 2
    if (bare <= 0) return area * fy
    const slenderness = (k * bare) / (diameter / 4)
    const limit = Math.PI * Math.sqrt((2 * elastic) / fy)
    const stress = slenderness >= limit ? (Math.PI ** 2 * elastic) / slenderness ** 2 : fy - ((fy * slenderness) / (2 * Math.PI)) ** 2 / elastic
    if (bow <= 0) return area * Math.min(fy, stress)
    // a bar bowed `bow` off straight (a charge bent it): Perry-Robertson, the stress at which the bow, grown by the load, yields its outer fibre (Timoshenko & Gere,
    // Theory of Elastic Stability, 1961, 1.11; the basis of the buckling curves of EN 1993-1-1 6.3.1.2), η = e·c/r² = 8·e/d for a round bar
    const euler = (Math.PI ** 2 * elastic) / slenderness ** 2
    const sum = fy + (1 + (8 * bow) / diameter) * euler
    const perry = (sum - Math.sqrt(Math.max(0, sum * sum - 4 * fy * euler))) / 2
    return area * Math.min(fy, stress, perry)
  }

  /**
   * Metres the bar of `p` at `bar` (part frame) is bowed where it crosses the cut its hinge is at (`barBow`): the bow of each stretch of that bar a charge bent that
   * reaches the cut, as the clamped bar's lasting shape W·(1 + cos 2πs/L)/2, `s` from the stretch's middle (the cut anywhere when it has no hinge yet).
   */
  const bowAt = (o: ObjRT, p: PartRT, bar: Vec3, diameter: number): number => {
    const bows = p.rt.barBow
    if (!bows?.length) return 0
    const start = vec.add(p.pos, rotateVec(p.q, bar))
    const at = p.rt.hinges?.[0]?.point
    let sum = 0
    for (const b of bows) {
      if (!at) {
        const off = vec.sub(start, b.base)
        if (vec.length(vec.madd(off, b.axis, -vec.dot(off, b.axis))) <= diameter) sum += b.bow
        continue
      }
      // the point of this bar level with the cut, across the bowed stretch's way
      sum += stretchBow(b, vec.madd(start, b.axis, vec.dot(vec.sub(at, start), b.axis)), diameter)
    }
    return sum
  }

  /** The joints a cut through `p` gave at (its hinges'): the bars cross them into the part on the other side. */
  const hingeJoints = (o: ObjRT, p: PartRT): JointRT[] => (p.rt.hinges ?? []).flatMap((h) => o.jointMap.get(h.joint) ?? [])

  /**
   * Metres of the bar of `p` at `bar` (part frame) with no concrete round it across the cut: the longest bare run in `p` (`bareRuns`), or the run that reaches the end of
   * `p` facing the part across each joint `across` (where the cut gave) and goes on bare into that part from its end, the bar being one bar through both.
   */
  const bareAcross = (o: ObjRT, p: PartRT, bar: Vec3, across: readonly JointRT[]): number => {
    const along = alongOf(p)
    const own = bareRuns(p, bar, along)
    let longest = own.longest
    const self = o.idx.get(p.spec.id)
    const axis = rotateVec(p.q, alongAt(along, 1))
    const world = vec.add(p.pos, rotateVec(p.q, bar))
    for (const j of across) {
      const q = o.parts[j.ia === self ? j.ib : j.ia]
      if (!q || q === p || !laidOn(q, axis)) continue
      const up = vec.dot(vec.sub(q.pos, p.pos), axis) > 0
      longest = Math.max(longest, (up ? own.high : own.low) + bareOn(o, p, q, world, axis, new Set([p])))
    }
    return longest
  }

  /** `q` is the same member laid on along `axis` (the next stretch of a column, a piece a cut parted off it), reinforced: the bars run straight on into it, not into a beam across it. */
  const laidOn = (q: PartRT, axis: Vec3): boolean => !!q.spec.units && !!q.spec.reinforcement && Math.abs(vec.dot(axis, rotateVec(q.q, alongAt(alongOf(q), 1)))) >= 0.99

  /**
   * Metres the bar at `world` (object frame) runs bare into `q` from its end facing `from`, and on into the stretches laid on past `q` while the run goes all through it:
   * a cut that parted a piece twice (`partAtCut`) leaves one bar bare across all of them, not a run that stops at a seam the cut made.
   */
  const bareOn = (o: ObjRT, from: PartRT, q: PartRT, world: Vec3, axis: Vec3, seen: Set<PartRT>): number => {
    seen.add(q)
    const qAlong = alongOf(q)
    const theirs = bareRuns(q, toLocal(q.pos, q.q, world), qAlong)
    const facing = vec.dot(vec.sub(from.pos, q.pos), rotateVec(q.q, alongAt(qAlong, 1))) > 0
    const run = facing ? theirs.high : theirs.low
    if (run < q.dims[qAlong] - 1e-6) return run
    const away = vec.sub(q.pos, from.pos)
    const qi = o.idx.get(q.spec.id)
    let more = 0
    for (const j of o.byPart.get(q.spec.id) ?? []) {
      const next = o.parts[j.ia === qi ? j.ib : j.ia]
      if (!next || seen.has(next) || !laidOn(next, axis) || vec.dot(vec.sub(next.pos, q.pos), away) <= 0) continue
      more = Math.max(more, bareOn(o, q, next, world, axis, seen))
    }
    return run + more
  }

  /**
   * Metres of a bar of a member at `bar` (part frame) with no concrete round it: the longest run along it of heights where every block it runs through came out
   * (`longest`), and the runs from its low end and up to its high end (`low`, `high`: what goes on bare into the part past each end).
   */
  const bareRuns = (p: PartRT, bar: Vec3, along: number): { longest: number; low: number; high: number } => {
    const gone = p.rt.chips
    if (!gone) return { longest: 0, low: 0, high: 0 }
    const [u, v] = [0, 1, 2].filter((k) => k !== along) as [number, number]
    // on a seam between two blocks the bar runs through both
    const levels = new Map<number, { size: number; out: boolean }>()
    gridOf(p).forEach((cell, i) => {
      if (Math.abs(bar[u]! - cell.center[u]!) > cell.size[u]! / 2 + 1e-6 || Math.abs(bar[v]! - cell.center[v]!) > cell.size[v]! / 2 + 1e-6) return
      const key = Math.round(cell.center[along]! * 1e4)
      levels.set(key, { size: cell.size[along]!, out: (levels.get(key)?.out ?? true) && gone[i] === -1 })
    })
    let longest = 0
    let run = 0
    let low = 0
    let lowOpen = true
    for (const [, level] of [...levels].sort((x, y) => x[0] - y[0])) {
      run = level.out ? run + level.size : 0
      longest = Math.max(longest, run)
      if (lowOpen && level.out) low += level.size
      else lowOpen = false
    }
    return { longest, low, high: run }
  }

  /** The smaller side of a member's section (its long axis left out): a post's width, a pipe's diameter. */
  const memberSide = (p: PartRT): number => {
    const along = alongOf(p)
    return Math.min(...p.dims.filter((_, a) => a !== along))
  }

  /** Moment (N·m) a thin tube still holds where holes took `share` of the perimeter of its section: the plastic modulus of a thin wall (t·D²) shrinks with the square of what is left. */
  const tubeMoment = (p: PartRT, share: number): number => {
    const [a = 0, b = 0] = [...p.dims].sort((x, y) => x - y)
    const fy = (p.mat.bending?.yieldMPa ?? STEEL_YIELD_MPA) * 1e6
    return fy * p.thickness * ((a + b) / 2) ** 2 * Math.max(0, 1 - share) ** 2
  }

  /** The joints of `p` to what stands above it (by the way they bear, else by height): what a cut through `p` lets go. */
  const holdsAbove = (o: ObjRT, p: PartRT, j: JointRT): boolean => {
    if (j.st.open) return false
    const other = o.parts[j.ia === o.idx.get(p.spec.id) ? j.ib : j.ia]!
    if (j.bears === 'a_on_b') return j.spec.b === p.spec.id
    if (j.bears === 'b_on_a') return j.spec.a === p.spec.id
    return partXf(o, other).c[1] > partXf(o, p).c[1] + 1e-6
  }

  /**
   * What stood above a cut through `p` goes on standing on the steel left across it: a plastic hinge on each joint `opened`, holding `moment` N·m (`yield` event). It is at
   * the height of the cut (`at`, on the part's axis, part frame), on the steel that is left: `behind` metres past the axis along the blow `d` (the far side of a tube the
   * rounds holed from the front; the far row of a cage), so what stood above, whose weight is on the axis, leans back toward where the blow came from once the steel gives.
   */
  const hingeAcross = (o: ObjRT, p: PartRT, opened: readonly JointRT[], cut: { at: Vec3; d: Vec3 | null; behind: number; moment: number; weight?: number }, src?: string) => {
    const toward = leanToward(o, cut.d)
    const point = vec.madd(vec.add(p.pos, rotateVec(p.q, cut.at)), toward, -cut.behind)
    const moment = cut.moment
    const hinges = (p.rt.hinges ??= [])
    for (const j of opened) {
      j.st.yields = { point, toward, moment }
      hinges.push({ joint: j.spec.id, point, toward, moment, ...(cut.weight !== undefined ? { weight: cut.weight } : {}) })
    }
    emitYields(o, p, src)
  }

  /** Where what stood above a cut leans once the steel gives (object frame, level): back toward where the blow `d` came from. */
  const leanToward = (o: ObjRT, d: Vec3 | null): Vec3 => {
    const blow = d ? objLocalDir(o, d) : ([1, 0, 0] as Vec3)
    return vec.scale(vec.normalize([blow[0], 0, blow[2]], [1, 0, 0]), -1)
  }

  /** The hinges across a cut through `p` hold `moment` now (a bar cut through, another hole); 0 when nothing holds any more. */
  const reyield = (o: ObjRT, p: PartRT, moment: number, src?: string) => {
    // the last of what the bars held across the cut is gone: they tore there (`tornAcross`), a hinge still holding meant they only bent
    if (moment <= 0) tornAcross(o, hingeJoints(o, p))
    for (const h of p.rt.hinges ?? []) h.moment = moment
    for (const j of o.byPart.get(p.spec.id) ?? []) if (j.st.yields) j.st.yields.moment = moment
    emitYields(o, p, src)
  }

  const emitYields = (o: ObjRT, p: PartRT, src?: string) => {
    for (const h of p.rt.hinges ?? []) {
      const point = toWorld(o.st.position, o.st.rotation, h.point)
      emit({ ...base(o, src), type: 'yield', part: p.spec.id, joint: h.joint, point, toward: rotateVec(o.st.rotation, h.toward), moment: h.moment })
    }
  }

  /**
   * A round through a member's cut band (`insideChip`) meets the bars bared there: each one whose axis its line passes within half the bar's and half the round's diameter
   * of is cut through, with sparks, and the hinge across the cut holds what the bars left hold (`barsMoment`).
   */
  /**
   * Where a ray through a member's cut band (`insideChip`) meets one of the bars still standing there: the distance along the ray to the bar it passes within
   * half the bar's diameter of, or null when it passes between them. A body thrown through the gap (a grenade) strikes the steel; a round cuts it (`severBars`).
   */
  const barAlong = (o: ObjRT, p: PartRT, origin: Vec3, d: Vec3, t0: number, t1: number): number | null => {
    const r = p.spec.reinforcement
    if (!r || !isMember(memberDims(p), p.spec.structure?.role)) return null
    const along = alongOf(p)
    const [u, v] = [0, 1, 2].filter((k) => k !== along) as [number, number]
    const lo = toLocal(p.pos, p.q, objLocal(o, origin))
    const ld = rotateVec(quat.conjugate(p.q), objLocalDir(o, d))
    const across = Math.hypot(ld[u], ld[v])
    if (across < 1e-6) return null
    const cut = p.rt.severedBars ?? []
    // a swept box is met across its whole face: measured from its centre line, widened by its half size that way (`sweptReach`)
    const from = sweeping ? toLocal(p.pos, p.q, objLocal(o, sweeping.center)) : lo
    let best: number | null = null
    barsOf(p, r.spacing).forEach(([a], i) => {
      if (cut.includes(i)) return
      const cu = a[u] - from[u]
      const cv = a[v] - from[v]
      const s = (cu * ld[u] + cv * ld[v]) / (across * across)
      const off: Vec3 = [0, 0, 0]
      off[u] = cu - s * ld[u]
      off[v] = cv - s * ld[v]
      if (Math.hypot(off[u], off[v]) > r.diameter / 2 + sweptReach(o, p, off)) return
      const t = ((a[u] - lo[u]) * ld[u] + (a[v] - lo[v]) * ld[v]) / (across * across)
      if (t >= (sweeping ? 0 : t0) && (sweeping || t <= t1) && (best === null || t < best)) best = t
    })
    return best
  }

  /**
   * Metres the box of the sweep running now (`sweeping`) reaches from its centre line toward `off` (part frame, across the sweep): its half extents along that way
   * (the support of the box, the half size of the box ⊕ the bar's section that way: Minkowski). 0 for a ray.
   */
  const sweptReach = (o: ObjRT, p: PartRT, off: Vec3): number => {
    if (!sweeping) return 0
    const way = rotateVec(o.st.rotation, rotateVec(p.q, vec.normalize(off, [0, 0, 0])))
    return Math.abs(way[0]) * sweeping.half[0] + Math.abs(way[1]) * sweeping.half[1] + Math.abs(way[2]) * sweeping.half[2]
  }

  /**
   * Where a ray meets the bars still standing in a bare cage (`PartState.stripped`): the distance along it to the first bar it passes within half the bar's diameter
   * of, between `t0` and `t1`, or null when it passes between them. Every bar the cage is drawn with counts (the columns' long bars, a slab's or a wall's mesh both
   * ways: `barsOf`, the bars `cutCageBars` cuts), not only a member's long bars (`barAlong`): a slab stripped bare is a mesh a body lands on.
   */
  const cageAlong = (o: ObjRT, p: PartRT, origin: Vec3, d: Vec3, t0: number, t1: number): number | null => {
    const r = p.spec.reinforcement
    if (!r) return null
    const lo = toLocal(p.pos, p.q, objLocal(o, origin))
    const ld = vec.normalize(rotateVec(quat.conjugate(p.q), objLocalDir(o, d)))
    const cut = p.rt.severedBars ?? []
    // a swept box is met across its whole face: measured from its centre line, widened by its half size that way (`sweptReach`)
    const from = sweeping ? toLocal(p.pos, p.q, objLocal(o, sweeping.center)) : lo
    let best: number | null = null
    barsOf(p, r.spacing).forEach(([a, b], i) => {
      if (cut.includes(i)) return
      const near = lineToSegment(from, ld, a, b)
      if (!near) return
      if (near.distance > r.diameter / 2 + (sweeping ? sweptReach(o, p, vec.sub(near.point, vec.madd(from, ld, vec.dot(vec.sub(near.point, from), ld)))) : 0)) return
      const t = vec.dot(vec.sub(near.point, lo), ld)
      if (t >= (sweeping ? 0 : t0) && (sweeping || t <= t1) && (best === null || t < best)) best = t
    })
    return best
  }

  /**
   * A round or a piece of a case through a bare cage (`PartState.stripped`) cuts each bar its line passes within half the bar's and half its own diameter of,
   * with sparks: the cage holds by the bars it has left (`cageLeft`); what stood on it leans on what is left of them (`reyield`) or, with every bar cut, the
   * cage is gone and what stood on it falls.
   */
  const cutCageBars = (o: ObjRT, p: PartRT, origin: Vec3, d: Vec3, caliber: number, src?: string) => {
    const r = p.spec.reinforcement
    if (!r || isLost(p)) return
    const lo = toLocal(p.pos, p.q, objLocal(o, origin))
    const ld = vec.normalize(rotateVec(quat.conjugate(p.q), objLocalDir(o, d)))
    const reach = r.diameter / 2 + caliber / 2000
    const cut = (p.rt.severedBars ??= [])
    let severed = 0
    barsOf(p, r.spacing).forEach(([a, b], i) => {
      if (cut.includes(i)) return
      const near = lineToSegment(lo, ld, a, b)
      if (!near || near.distance > reach) return
      cut.push(i)
      severed++
      debris(o, p, 'sparks', toWorld(o.st.position, o.st.rotation, toWorld(p.pos, p.q, near.point)), vec.scale(d, -1), 6, 3, src)
    })
    if (severed === 0) return
    markDamaged(p)
    if (cageLeft(p) <= 0) {
      if (p.rt.hinges?.length) reyield(o, p, 0, src)
      loseCage(o, p, src)
      return
    }
    const hinged = hingeHolder(o, p)
    if (hinged.rt.hinges?.length) reyield(o, hinged, barsMoment(o, hinged), src)
    solveStructure(o)
    collapseCheck(o, src)
  }

  /** The part that holds the hinge across a cut through `p`: `p`, or the side a cut parted it from (`partAtCut`), joined to it by the bars the hinge sits on. */
  const hingeHolder = (o: ObjRT, p: PartRT): PartRT => {
    if (p.rt.hinges?.length) return p
    const self = o.idx.get(p.spec.id)
    for (const j of o.byPart.get(p.spec.id) ?? []) {
      if (!j.st.yields) continue
      const other = o.parts[j.ia === self ? j.ib : j.ia]
      if (other?.rt.hinges?.some((h) => h.joint === j.spec.id)) return other
    }
    return p
  }

  const severBars = (o: ObjRT, p: PartRT, origin: Vec3, d: Vec3, caliber: number, src?: string) => {
    const r = p.spec.reinforcement
    if (!r || isLost(p) || !isMember(memberDims(p), p.spec.structure?.role)) return
    const along = alongOf(p)
    const [u, v] = [0, 1, 2].filter((k) => k !== along) as [number, number]
    const lo = toLocal(p.pos, p.q, objLocal(o, origin))
    const ld = rotateVec(quat.conjugate(p.q), objLocalDir(o, d))
    const across = Math.hypot(ld[u], ld[v])
    if (across < 1e-6) return
    const cut = (p.rt.severedBars ??= [])
    let severed = 0
    barsOf(p, r.spacing).forEach(([a], i) => {
      if (cut.includes(i)) return
      const du = a[u] - lo[u]
      const dv = a[v] - lo[v]
      if (Math.abs(du * ld[v] - dv * ld[u]) / across > r.diameter / 2 + caliber / 2000) return
      cut.push(i)
      severed++
      const s = (du * ld[u] + dv * ld[v]) / (across * across)
      const at = vec.madd(origin, d, s * vec.length(d))
      debris(o, p, 'sparks', at, vec.scale(d, -1), 6, 3, src)
    })
    if (severed === 0) return
    // the bars of a member parted at the cut (`partAtCut`) are one set across it: the hinge is on the side that stands
    const hinged = hingeHolder(o, p)
    reyield(o, hinged, barsMoment(o, hinged), src)
    if (barsMoment(o, hinged) <= 0) dropAboveCut(o, hinged, origin, src)
  }

  /**
   * The last bar across a cut through a member is gone: the concrete of the member above the cut (a stretch reaches past the cut up to the seam what stood on it
   * rested on) stood on those bars only, and has nothing under it now (CLAUDE.md §12: nothing broken stays in the air). It comes down; the stub under the cut stays.
   */
  const dropAboveCut = (o: ObjRT, p: PartRT, wp: Vec3, src?: string) => {
    const cut = p.rt.hinges?.reduce((low, h) => Math.min(low, h.point[1]), Infinity) ?? Infinity
    if (!Number.isFinite(cut)) return
    const gone = p.rt.chips ?? {}
    const grid = gridOf(p)
    const above = grid.flatMap((cell, i) => (gone[i] !== -1 && vec.add(p.pos, rotateVec(p.q, cell.center))[1] > cut ? [i] : []))
    if (above.length === 0) return
    // the drawing goes where the concrete went (`severed`): everything of the part over the lowest face of the units that came down, so what stays drawn is the stub
    const ax = [rotateVec(p.q, [1, 0, 0])[1], rotateVec(p.q, [0, 1, 0])[1], rotateVec(p.q, [0, 0, 1])[1]] as const
    const floor = Math.min(...above.map((i) => {
      const cell = grid[i]!
      return vec.add(p.pos, rotateVec(p.q, cell.center))[1] - (Math.abs(ax[0]) * cell.size[0] + Math.abs(ax[1]) * cell.size[1] + Math.abs(ax[2]) * cell.size[2]) / 2
    }))
    // the bars above the cut went with what stood on them: the cage drawn is the stub's (`exposeRebar`), cut there as the concrete is
    // and the lumps they gripped up there (`clinging`) come down with them, their mass off the stub, each from where it is drawn on its bar (a bar a charge bowed
    // carried it off the block it was cast in: `drawnBars`, as `exposeRebar` draws it), before the bars go
    // (each by the concrete it is: the block, or what of it its bar kept, `clingingBox`)
    const keptBox = p.rt.clingingBox ?? []
    const lumpOf = (n: number): UnitCell => keptBox[n] ?? grid[p.rt.clinging![n]!]!
    const fallingAt = new Set((p.rt.clinging ?? []).flatMap((_, n) => (vec.add(p.pos, rotateVec(p.q, lumpOf(n).center))[1] > floor ? [n] : [])))
    const falling = [...new Set([...fallingAt].map((n) => p.rt.clinging![n]!))]
    const r = p.spec.reinforcement
    const hanging = new Map<number, Array<UnitCell & { turn: Quat }>>()
    const drawn = new Set<number>()
    if (r && falling.length > 0) {
      const { all, bend, mover } = drawnBars(o, p, r, true)
      // a piece across the cut parts there: what is over it comes down as a lump of its own
      for (const lump of clingingLumps(p, all, r.diameter, mover, bend, (n) => fallingAt.has(n))) {
        const box = { center: lump.center, size: lump.size, turn: lump.turn }
        lump.entries.forEach((n, k) => {
          const i = lump.cells[k]!
          if (!fallingAt.has(n)) return
          drawn.add(n)
          const boxes = hanging.get(i) ?? []
          if (!boxes.includes(box)) boxes.push(box)
          hanging.set(i, boxes)
        })
      }
    }
    // what of a block its bar kept comes down as that lump though it is not drawn on a bar (its bar torn off it): not as the whole block
    for (const n of fallingAt) {
      if (drawn.has(n) || !keptBox[n]) continue
      drawn.add(n)
      const i = p.rt.clinging![n]!
      hanging.set(i, [...(hanging.get(i) ?? []), { center: keptBox[n].center, size: keptBox[n].size, turn: quat.identity() }])
    }
    const lumpVolume = [...drawn].reduce((sum, n) => sum + lumpOf(n).size[0] * lumpOf(n).size[1] * lumpOf(n).size[2], 0)
    p.rt.cutThrough = floor
    if (fallingAt.size > 0) {
      const stays = (_: unknown, n: number): boolean => !fallingAt.has(n)
      if (p.rt.clingingPiece) p.rt.clingingPiece = p.rt.clingingPiece.filter(stays)
      if (p.rt.clingingBox) p.rt.clingingBox = p.rt.clingingBox.filter(stays)
      p.rt.clinging = p.rt.clinging!.filter(stays)
    }
    const severed = { point: toWorld(o.st.position, o.st.rotation, [p.pos[0], floor, p.pos[2]]), normal: rotateVec(o.st.rotation, [0, 1, 0]) }
    knockOutUnits(o, p, wp, 0, [...above, ...falling], src, [0, -1, 0], 0, severed, [], false, hanging, lumpVolume)
    exposeRebar(o, p, src)
  }

  /**
   * A cut through a member at `at` (part frame) parts it in two along its length; each side still stands on what is under it there (a wall plate on its wall
   * all along, a pillar on its footing). The joint to something above that touches a side still borne keeps carrying it: a plate cut at one end lets go of
   * nothing, a pillar cut under its top lets go of what stood on its top. Under = the support's top below the part's middle (the wall beside a pillar is not).
   */
  const sideStillBorne = (o: ObjRT, p: PartRT, at: Vec3): ((j: JointRT) => boolean) => {
    const along = alongOf(p)
    const cutAt = at[along]
    const reach = (j: JointRT): [number, number] => {
      const box = contactBox(p, o.parts[j.ia === o.idx.get(p.spec.id) ? j.ib : j.ia]!)
      return [box[0][along], box[1][along]]
    }
    let below = false, above = false
    if (p.anchored) {
      // fixed to the ground at its lowest end (both ends when it lies level)
      const lowEnd = rotateVec(p.q, alongAt(along, 1))[1]
      below = lowEnd >= -1e-3
      above = lowEnd <= 1e-3
    }
    for (const j of o.byPart.get(p.spec.id) ?? []) {
      if (!bearsFromBelow(o, p, j)) continue
      const [lo, hi] = reach(j)
      if (lo < cutAt - SUPPORT_TOLERANCE) below = true
      if (hi > cutAt + SUPPORT_TOLERANCE) above = true
    }
    return (j) => {
      const [lo, hi] = reach(j)
      return (below && lo < cutAt) || (above && hi > cutAt)
    }
  }

  /**
   * Newtons resting on a cut through `p` at `at` (part frame): what each joint it `opened` carried down (the part there with what it bore, `st.load`, else its mass) and
   * the share of `p` itself above the cut.
   */
  const weightAboveCut = (o: ObjRT, p: PartRT, opened: readonly JointRT[], at: Vec3): number => {
    const along = alongOf(p)
    const up = Math.sign(rotateVec(p.q, alongAt(along, 1))[1]) || 1
    const own = p.st.mass * clamp(0.5 - (up * at[along]) / p.dims[along], 0, 1)
    const carried = opened.reduce((sum, j) => {
      const other = o.parts[j.ia === o.idx.get(p.spec.id) ? j.ib : j.ia]!
      return sum + (other.st.load ?? other.st.mass)
    }, 0)
    return (own + carried) * GRAVITY
  }

  /**
   * The face a cast member (`wornLocally`: a pillar, a beam, a spun pole) breaks along where it was cut through at `at` (part frame): concrete fails across a section on
   * a ragged face, not a sawn plane. What of the cut band still stands goes, and of the blocks either side up to where the crack ends a share (`CUT_CRACK_REACH`), fewer the farther, so
   * the stub under the cut and what leans over it end in a broken edge, the bars that cross it bared (`exposeRebar`) and a tube's bore open through it.
   * Where the section is already gone all round past the band (a blast that took the ring out over a span), the crack starts where the concrete starts again: measured
   * from the band, it ended inside the breach and left the piece the level mouth of the rows the blast took.
   * A block past the band that a bar runs through stays on the bar: the crack runs round it and the bond grips the concrete cast on it (the ring of Tepfers' model, 1979,
   * some kN on a 10 mm bar against the newtons a block weighs). It is out of the concrete all the same (`PartRuntime.clinging`): the bar is bare across it and buckles as
   * a bare bar (`bareRuns`), so what stood on the cut drops as it would without it; the lump goes with the bar, drawn on it (`exposeRebar`), never in the air (CLAUDE.md §12).
   */
  const breakRagged = (o: ObjRT, p: PartRT, at: Vec3, d: Vec3 | null, src?: string): void => {
    if (!wornLocally(p) || p.st.stripped || isLost(p)) return
    const along = alongOf(p)
    const bands = Math.max(1, Math.round(p.dims[along] / MEMBER_BAND))
    const height = p.dims[along] / bands
    const grid = gridOf(p)
    const gone = p.rt.chips ?? {}
    const reach = CUT_CRACK_REACH * memberSide(p)
    const r = p.spec.reinforcement
    const bars = r ? barsOf(p, r.spacing) : []
    const out: number[] = []
    const held: number[] = []
    // the face the crack starts from, either side: the cut band's end, or past it the end of the rows already gone all round (a blast that took the section out
    // over more than the band leaves its face where the concrete starts again, and the crack runs on from there, not from the band inside the breach)
    const rows = new Map<number, { empty: boolean; half: number }>()
    for (let i = 0; i < grid.length; i++) {
      const key = Math.round(grid[i]!.center[along] / 1e-4)
      const row = rows.get(key)
      rows.set(key, { empty: (row?.empty ?? true) && gone[i] === -1, half: Math.max(row?.half ?? 0, grid[i]!.size[along] / 2) })
    }
    const face = [1, -1].map((side) => {
      let reached = height / 2
      const ahead = [...rows].map(([k, row]) => ({ d: (k * 1e-4 - at[along]!) * side, ...row })).filter((row) => row.d > 0).sort((a, b) => a.d - b.d)
      for (const row of ahead) {
        if (row.d + row.half <= reached + 1e-6) continue
        // (the band of a piece parted off is its own length's share, a few millimetres off its rows: a gap under half a row is no row standing)
        if (!row.empty || row.d - row.half > reached + row.half) break
        reached = row.d + row.half
      }
      return reached
    })
    for (let i = 0; i < grid.length; i++) {
      if (gone[i] === -1) continue
      // metres past the face of the cut the middle of the block is
      const off = grid[i]!.center[along] - at[along]!
      const past = Math.abs(off) - face[off >= 0 ? 0 : 1]!
      if (past <= 1e-6) out.push(i)
      else if (past < reach && rnd() < 1 - past / reach) (clipBarsToVolume(bars, grid[i]!.center, grid[i]!.size).length > 0 ? held : out).push(i)
    }
    if (out.length === 0 && held.length === 0) return
    const { c, q } = partXf(o, p)
    const wp = vec.add(c, rotateVec(q, at))
    // the crack is the face of this cut: the band past it it empties parts nothing more (the piece past the cut ends there), so it is no second cut
    knockOutUnits(o, p, wp, 0, out, src, d ?? undefined, CHIP_DRIVE, undefined, held, true)
  }

  /**
   * A cast member cut through (`giveAtCut`) parts in two where it was cut, not at a seam it was cast in (`castInStretches` of a spun pole, the joints of a frame): the
   * concrete between the cut and the next seam is one piece with what stands on it, so what stood above leans and falls from the height of the damage (CLAUDE.md §16). `p`
   * keeps its id and the side it stands on; the side the joints `lets` reach becomes a new part of the same object (`sever` event) with the blocks, holes and joints that
   * were on it, joined to `p` by the bars across the cut (a `rebar` joint, which the hinge sits on). The cut runs along the seam between blocks nearest to `at` (part frame),
   * so no block is split. Null, and nothing done, when the part is posed, not a cast member, the seam is at an end, or `lets` reach both sides of it.
   */
  const partAtCut = (o: ObjRT, p: PartRT, at: Vec3, lets: readonly JointRT[], src?: string): { q: PartRT; joint: JointRT; at: Vec3; qAt: Vec3 } | null => {
    const shape = p.spec.shape
    if (p.posed || !wornLocally(p) || p.st.stripped || isLost(p) || (shape.kind !== 'box' && shape.kind !== 'cylinder')) return null
    const along = alongOf(p)
    if (shape.kind === 'cylinder' && along !== 1) return null
    const length = p.dims[along]
    const grid = gridOf(p)
    const self = o.idx.get(p.spec.id)!
    const sideOf = (j: JointRT, from: number): number => {
      const [lo, hi] = contactBox(p, o.parts[j.ia === self ? j.ib : j.ia]!)
      return (lo[along] + hi[along]) / 2 > from ? 1 : -1
    }
    const up: Vec3 = [0, 0, 0]
    up[along] = 1
    const side = lets.length > 0 ? sideOf(lets[0]!, at[along]) : Math.sign(rotateVec(p.q, up)[1]) || 1
    if (lets.some((j) => sideOf(j, at[along]) !== side)) return null
    // the band the cut opened stays with the side that stands, its bars and the hinge on them in one part: the new part starts past it
    const band = length / Math.max(1, Math.round(length / MEMBER_BAND))
    const target = at[along] + (side * band) / 2
    let seam = NaN
    for (const cell of grid) {
      for (const edge of [cell.center[along] - cell.size[along] / 2, cell.center[along] + cell.size[along] / 2]) {
        if (Math.abs(edge) < length / 2 - MEMBER_BAND / 2 && (Number.isNaN(seam) || Math.abs(edge - target) < Math.abs(seam - target))) seam = edge
      }
    }
    if (Number.isNaN(seam) || lets.some((j) => sideOf(j, seam) !== side)) return null
    // read on the whole part, before it is cut
    const moved = (o.byPart.get(p.spec.id) ?? []).filter((j) => sideOf(j, seam) === side)
    const far: [number, number] = side > 0 ? [seam, length / 2] : [-length / 2, seam]
    const near: [number, number] = side > 0 ? [-length / 2, seam] : [seam, length / 2]
    const farMid = (far[0] + far[1]) / 2, nearMid = (near[0] + near[1]) / 2
    let k = 1
    while (o.byId.has(`${p.spec.id}.cut${k}`)) k++
    const id = `${p.spec.id}.cut${k}`
    const specOf = (pid: string, [lo, hi]: [number, number]): PartSpec => {
      const share = (hi - lo) / length
      const cutShape: PartSpec['shape'] = shape.kind === 'cylinder' ? { ...shape, height: hi - lo } : { kind: 'box', size: shape.size.map((v, a) => (a === along ? hi - lo : v)) as Vec3 }
      const ps: PartSpec = { ...p.spec, id: pid, shape: cutShape, position: vec.add(p.pos, rotateVec(p.q, alongAt(along, (lo + hi) / 2))) }
      if (p.spec.mass !== undefined) ps.mass = p.spec.mass * share
      if (p.spec.hp !== undefined) ps.hp = p.spec.hp * share
      return ps
    }
    const nearSpec = specOf(p.spec.id, near)
    const farSpec: PartSpec = { ...specOf(id, far), anchored: false }
    // each piece is of the member still: its section, its cage and the way it runs, however short it is
    const piece = cutPieces.get(p.spec)
    const whole = piece?.whole ?? p.dims
    cutPieces.set(nearSpec, { whole, offset: (piece?.offset ?? 0) + nearMid })
    cutPieces.set(farSpec, { whole, offset: (piece?.offset ?? 0) + farMid })
    const { thin, cap } = p
    const onFar = (local: number): boolean => (local - seam) * side > 0
    const before = { pos: p.pos, st: p.st, chips: p.rt.chips ?? {}, clinging: (p.rt.clinging ?? []).map((i, n) => ({ i, piece: p.rt.clingingPiece?.[n] ?? -1 - n, box: p.rt.clingingBox?.[n] ?? null })), grid }
    const objectAlong = (point: Vec3): number => toLocal(before.pos, p.q, point)[along]
    // the blocks of each side, the holes, dents and cracks on it (object frame) and the blocks out of it, in the frame of the side
    const cellsOf = (keep: boolean, mid: number) => (before.st.chipped ?? []).filter((c) => onFar(c.center[along]) === keep).map((c) => ({ center: alongShift(c.center, along, -mid), size: c.size }))
    const marks = <T extends { point: Vec3 }>(list: readonly T[], keep: boolean): T[] => list.filter((m) => onFar(objectAlong(m.point)) === keep)
    // and the blocks out of it a bar still grips (`PartRuntime.clinging`), by the same blocks, and what of each its bar kept (`clingingBox`) in the frame of the side
    const chipsOf = (r: PartRT, mid: number): { chips?: Record<number, number>; clinging?: number[]; clingingPiece?: number[]; clingingBox?: Array<{ center: Vec3; size: Vec3 } | null> } => {
      const out: Record<number, number> = {}
      const clinging: number[] = []
      const clingingPiece: number[] = []
      const clingingBox: Array<{ center: Vec3; size: Vec3 } | null> = []
      let any = false
      const gone = Object.keys(before.chips).map(Number)
      gridOf(r).forEach((cell, n) => {
        const c = alongShift(cell.center, along, mid)
        const i = gone.find((g) => {
          const old = before.grid[g]
          return !!old && [0, 1, 2].every((a) => Math.abs(c[a]! - old.center[a]!) <= old.size[a]! / 2 + 1e-6)
        })
        if (i === undefined) return
        out[n] = before.chips[i]!
        for (const entry of before.clinging) {
          if (entry.i !== i) continue
          clinging.push(n)
          clingingPiece.push(entry.piece)
          clingingBox.push(entry.box ? { center: alongShift(entry.box.center, along, -mid), size: [entry.box.size[0], entry.box.size[1], entry.box.size[2]] } : null)
        }
        any = true
      })
      return { ...(any ? { chips: out } : {}), ...(clinging.length > 0 ? { clinging, clingingPiece, clingingBox } : {}) }
    }
    // how much of each band (`MEMBER_BAND`) the rounds took, read by the band of the whole part the middle of each band of a side was in
    const bandsOf = ([lo, hi]: [number, number]): Record<number, number> | undefined => {
      const worn = p.rt.bands
      if (!worn) return undefined
      const count = Math.max(1, Math.round((hi - lo) / MEMBER_BAND)), whole = Math.max(1, Math.round(length / MEMBER_BAND))
      const out: Record<number, number> = {}
      for (let b = 0; b < count; b++) {
        const was = worn[clamp(Math.floor(((lo + ((b + 0.5) * (hi - lo)) / count + length / 2) / length) * whole), 0, whole - 1)]
        if (was !== undefined) out[b] = was
      }
      return out
    }
    const share = (far[1] - far[0]) / length
    const q = partOf(farSpec)
    q.thin = thin
    q.cap = cap
    const qBands = bandsOf(far)
    if (qBands) q.rt.bands = qBands
    q.st.status = before.st.status
    if (before.st.stage !== undefined) q.st.stage = before.st.stage
    q.st.mass = before.st.mass * share
    q.st.maxHp = before.st.maxHp * share
    q.st.hp = before.st.hp * share
    q.st.temperature = before.st.temperature
    q.st.char = before.st.char
    q.st.holes = marks(before.st.holes, true)
    q.st.dents = marks(before.st.dents, true)
    q.st.cracks = marks(before.st.cracks, true)
    const qCells = cellsOf(true, farMid)
    if (qCells.length) q.st.chipped = qCells
    const qChips = chipsOf(q, farMid)
    if (qChips.chips) q.rt.chips = qChips.chips
    if (qChips.clinging) [q.rt.clinging, q.rt.clingingPiece, q.rt.clingingBox] = [qChips.clinging, qChips.clingingPiece!, qChips.clingingBox!]
    // one cage across the cut: a bar cut through is cut for both sides
    q.rt.severedBars = p.rt.severedBars ??= []
    q.rt.bentBars = p.rt.bentBars ??= []
    q.rt.barWork = p.rt.barWork ??= {}
    q.rt.barBow = p.rt.barBow ??= []
    const st = before.st
    const nearCells = cellsOf(false, nearMid)
    st.mass -= q.st.mass
    st.maxHp -= q.st.maxHp
    st.hp -= q.st.hp
    st.holes = marks(st.holes, false)
    st.dents = marks(st.dents, false)
    st.cracks = marks(st.cracks, false)
    if (nearCells.length) st.chipped = nearCells
    else delete st.chipped
    const orphan = p.orphan
    Object.assign(p, partOf(nearSpec, { st, rt: p.rt }))
    p.orphan = orphan
    p.thin = thin
    p.cap = cap
    if (o.unanchored.has(p.spec.id)) p.anchored = false
    unitGrids.delete(p)
    castCellSets.delete(p)
    const pChips = chipsOf(p, nearMid)
    if (pChips.chips) p.rt.chips = pChips.chips
    else delete p.rt.chips
    if (pChips.clinging) [p.rt.clinging, p.rt.clingingPiece, p.rt.clingingBox] = [pChips.clinging, pChips.clingingPiece!, pChips.clingingBox!]
    else {
      delete p.rt.clinging
      delete p.rt.clingingPiece
      delete p.rt.clingingBox
    }
    const pBands = bandsOf(near)
    if (pBands) p.rt.bands = pBands
    // the new part, and the joints of the far side moved onto it
    const qi = o.parts.length
    o.idx.set(id, qi)
    o.parts.push(q)
    o.byId.set(id, q)
    o.st.parts.push(q.st)
    o.unsup.push(false)
    const movedSpecs = new Map<string, Required<JointSpec>>()
    for (const j of moved) {
      const isA = j.spec.a === p.spec.id
      j.spec = { ...j.spec, ...(isA ? { a: id } : { b: id }) }
      if (isA) {
        j.ia = qi
        j.st.a = id
      } else {
        j.ib = qi
        j.st.b = id
      }
      j.pos = jointCentre(j.spec, o.parts[j.ia]!, o.parts[j.ib]!)
      movedSpecs.set(j.spec.id, j.spec)
    }
    const def = JOINT_DEFAULTS.rebar
    const js = { id: `${p.spec.id}~${id}`, a: p.spec.id, b: id, kind: 'rebar', strength: def.strength, tools: [...def.tools], seconds: def.seconds, bears: true, tears: false } as Required<JointSpec>
    const joint: JointRT = { spec: js, st: { id: js.id, a: js.a, b: js.b, kind: js.kind, hp: js.strength, maxHp: js.strength, progress: 0, open: false }, ia: self, ib: qi, bears: true, pos: jointCentre(js, p, q), step: 0 }
    o.byPart.set(p.spec.id, [...(o.byPart.get(p.spec.id) ?? []).filter((j) => !moved.includes(j)), joint])
    o.byPart.set(id, [...moved, joint])
    o.joints.push(joint)
    o.jointMap.set(js.id, joint)
    o.st.joints.push(joint.st)
    o.origin ??= o.spec
    o.cutFrom ??= new Map()
    o.cutFrom.set(id, o.cutFrom.get(p.spec.id) ?? p.spec.id)
    o.spec = {
      ...o.spec,
      parts: [...o.spec.parts.map((ps) => (ps.id === p.spec.id ? nearSpec : ps)), farSpec],
      joints: [...(o.spec.joints ?? []).map((j) => movedSpecs.get(j.id ?? `${j.a}~${j.b}`) ?? j), js],
    }
    markMoved(o)
    const plane = vec.add(before.pos, rotateVec(p.q, alongAt(along, seam)))
    emit({ ...base(o, src), type: 'sever', part: p.spec.id, into: id, point: toWorld(o.st.position, o.st.rotation, plane), normal: rotateVec(o.st.rotation, rotateVec(p.q, alongAt(along, side))) })
    return { q, joint, at: alongShift(at, along, -nearMid), qAt: alongShift(at, along, -farMid) }
  }

  /**
   * Where a member cast in blocks round its cage (`wornLocally`) that its load overloaded gives way: at the place along it whose section left carries least for the load
   * that goes through it (`throughOf`), by the ratio `sectionKept` reads its capacity by (`sectionCarries`, the cage's residual under a section whose concrete is gone); not merely the place the blows took most of: a stretch worn
   * less low down, under all the weight over it, gives before one worn more near the top that carries little. What stood on it comes down onto the stub there or hangs
   * on the bars across it (`giveAtCut`); the member does not crumble whole, the sound concrete below that place with it. Undefined for any other part and for a member no
   * blow took a block out of.
   */
  const weakestCut = (p: PartRT): { at: Vec3; d: Vec3 | null } | undefined => {
    if (!wornLocally(p) || !p.st.chipped?.length) return undefined
    const through = throughOf(p)
    let residual: number | undefined
    // the cage's residual share, as far as its bars hold bare, the floor `capacityScale` puts under a section whose concrete is gone
    const floor = (): number => (residual ??= Math.min(p.spec.reinforcement?.residualCapacity ?? RESIDUAL_CAPACITY, cageHolds(p)))
    let least = Infinity
    let at: Vec3 | undefined
    forEachSection(p, undefined, (c, along, gone) => {
      const share = through?.(c.center, along) ?? 1
      if (share <= 0) return
      const kept = sectionCarries(p, gone, share, floor)
      if (kept >= least) return
      least = kept
      at = alongAt(along, c.center[along])
    })
    return at ? { at, d: null } : undefined
  }

  /** The part stands on something under it (its ground, or a part lower than it it rests on), not only hangs from what is over it by its bars (`hangsFrom`). */
  const standsOnBelow = (o: ObjRT, p: PartRT): boolean => {
    if (p.anchored) return true
    const i = o.idx.get(p.spec.id)!
    const y = partXf(o, p).c[1]
    return (o.byPart.get(p.spec.id) ?? []).some((j) => {
      if (j.st.open) return false
      const k = restsOn(o, j, i)
      return k >= 0 && partXf(o, o.parts[k]!).c[1] < y
    })
  }

  /** The part the overload of its own load is breaking now (`overloadRate` in `update`): only that failure gives way at the weakest section (`weakestCut`). */
  let overloading: PartRT | null = null

  const giveAtCut = (o: ObjRT, p: PartRT, src?: string, cut?: { at: Vec3; d: Vec3 | null }): boolean => {
    // a bare cage (`stripPart`) has no concrete left across it anywhere: it is cut wherever it is asked
    if (!p.spec.reinforcement || !p.spec.units || (!p.st.stripped && (!p.st.chipped?.length || sectionLoss(p) <= 0))) return false
    const lets: JointRT[] = []
    const keeps = cut ? sideStillBorne(o, p, cut.at) : null
    for (const j of o.byPart.get(p.spec.id) ?? []) {
      // a joint that bears both ways (`bears: true`, the default between two structural parts) carries down whatever stands above: what lies higher rests on the cut
      if (!j.bears || !holdsAbove(o, p, j)) continue
      if (keeps?.(j)) continue
      lets.push(j)
    }
    // nothing stands on it: a standing member cut by its own weight parts there all the same, what is over the cut comes down (`partAtCut` up its axis)
    if (lets.length === 0 && !(cut && wornLocally(p) && standsUp(p))) return false
    const weight = cut ? weightAboveCut(o, p, lets, cut.at) : 0
    // the member parts at the cut: what stood above stays on the bars across it, not on a seam it was cast in
    const parted = cut ? partAtCut(o, p, cut.at, lets, src) : null
    const opened = parted ? [parted.joint] : lets
    for (const j of opened) {
      j.st.open = true
      j.st.openedBy = 'break'
    }
    p.st.hp = Math.max(p.st.hp, p.st.maxHp * GIVE_AT_CUT_HP)
    markDamaged(p)
    // the bars still cross the cut: what stood above leans on them, it does not drop off them
    if (cut) {
      const at = parted?.at ?? cut.at
      hingeAcross(o, p, opened, { at, d: cut.d, behind: memberSide(p) / 2 - REBAR_COVER, moment: barsMoment(o, p, leanToward(o, cut.d), weight, opened), weight }, src)
      breakRagged(o, p, at, cut.d, src)
      if (parted) breakRagged(o, parted.q, parted.qAt, cut.d, src)
    }
    loosened(o, opened, 'break', src)
    // nothing rests on the bars at the cut any more: they show straight, the hinge bends them as what stood above leans (the host draws that)
    exposeRebar(o, p, src, !cut)
    if (parted) exposeRebar(o, parted.q, src, false)
    collapseCheck(o, src)
    return true
  }

  /** The concrete of a reinforced part is gone: the part stays as its rebar cage, with the capacity the reinforcement leaves it. */
  const stripPart = (o: ObjRT, p: PartRT, reinforcement: NonNullable<PartSpec['reinforcement']>, src?: string) => {
    const bars = barsOf(p, reinforcement.spacing)
    p.st.stripped = true
    p.st.hp = p.st.maxHp
    // the cage weighs its steel and the lumps of concrete its bars still grip (`clinging`), drawn on it
    const grid = gridOf(p)
    const lumps = (p.rt.clinging ?? []).reduce((sum, i, n) => {
      const box = grid[i] ? (p.rt.clingingBox?.[n] ?? grid[i]) : undefined
      return sum + (box ? box.size[0] * box.size[1] * box.size[2] : 0)
    }, 0)
    p.st.mass = rebarMass(bars, reinforcement.diameter, materials.get(reinforcement.material)?.density) + p.mat.density * lumps
    p.st.holes = []
    p.st.burning = false
    p.rt.jet = false
    markDamaged(p)
    solveStructure(o)
    exposeRebar(o, p, src)
    collapseCheck(o, src)
  }

  /** The units of the part that are still there (the opening of a breach is already gone), as a fragment plan. */
  const unitFragmentPlan = (p: PartRT, cap: number): PlannedFragment[] => {
    const grid = unitGrid(p.dims, p.thin, unitsOf(p), cap, unitDepth(p), solidMember(p))
    const op = p.st.opening
    const cells = op ? cellsOutside(grid, p.thin, toLocal(p.pos, p.q, op.center), op.radius) : grid
    const [u, v] = planeAxes(p.thin)
    return cells.map((cell) => ({ center: cell.center, size: cell.size, q: quat.identity(), shape: 'chunk' as const, weight: cell.size[u] * cell.size[v] }))
  }

  /** The bare cage gives way (overload, a blast, a cut that finishes): the part is lost for good. */
  const loseCage = (o: ObjRT, p: PartRT, src?: string) => {
    p.st.status = 'broken'
    p.st.hp = 0
    p.st.mass = 0
    emit({ ...base(o, src), type: 'expose', part: p.spec.id, bars: [] })
    debris(o, p, 'sparks', partXf(o, p).c, [0, 1, 0], 6, 3, src)
    partLost(o, p, src)
  }

  /**
   * A reinforced beam or slab that fails in bending folds at the hinge and comes down in one piece, held together by its bars: the joints it rests on
   * open, it keeps what rests on it, and it falls (a `collapse` follows) instead of turning to rubble.
   */
  const hingeDrop = (o: ObjRT, p: PartRT, src?: string) => {
    const i = o.idx.get(p.spec.id)!
    const opened: JointRT[] = []
    for (const j of o.byPart.get(p.spec.id) ?? []) {
      if (j.st.open || restsOn(o, j, i) < 0) continue
      j.st.open = true
      j.st.hp = 0
      j.st.openedBy = 'break'
      opened.push(j)
    }
    p.st.hp = Math.max(1, p.st.maxHp * 0.1)
    p.st.cracked = true
    markDamaged(p)
    debris(o, p, p.mat.breakDebris, partXf(o, p).c, [0, -1, 0], 12, 2, src)
    loosened(o, opened, 'break', src)
    collapseCheck(o, src)
  }

  /**
   * Where a fragment of a part a blow or a round broke along `dir` flies: with the blow, spread sideways across it by where the fragment lay from the point struck
   * (`out`), never back at the striker, and up or down only as the blow itself went: a slash along the floor through a cushion threw its scraps 10 m/s straight up,
   * and thrown down instead they bounced off the floor as high.
   */
  const thrownAlong = (out: Vec3, dir: Vec3): Vec3 => {
    const across = vec.madd(out, dir, -vec.dot(out, dir))
    return vec.normalize(vec.madd(dir, [across[0], 0, across[2]], THROW_SPREAD), dir)
  }

  /** Part hit points reached 0 (or it was forced to explode): fragments, debris, joints open. */
  const failPart = (o: ObjRT, p: PartRT, origin: Vec3 | null, dir: Vec3 | null, fragEnergy: number, cap: number, src?: string, force?: FractureStyle) => {
    if (isLost(p)) return
    if (p.st.stripped) {
      loseCage(o, p, src)
      return
    }
    if (p.bend) settleStructure(o)
    if (!force && p.bend && (p.st.flexure ?? 0) > 1 && sectionOf(p, p.bend.gravity).reinforced) {
      hingeDrop(o, p, src)
      return
    }
    // what stood on it lets go of it (`giveAtCut`); a member its own load overloaded where a blow wore it parts at its weakest section (`weakestCut`), there: the
    // joint at its other end, which nothing hit, stays (a pillar worn at its foot gave way at its top, the bond beam let go of it with no cut in the pillar). Only a
    // member its load presses onto what is under it is crushed at a section; a stretch hanging on its bars from what is over it lets go of that, as before
    const weakest = overloading === p ? weakestCut(p) : undefined
    if (!force && ((weakest && standsOnBelow(o, p) && giveAtCut(o, p, src, weakest)) || giveAtCut(o, p, src) || (weakest && giveAtCut(o, p, src, weakest)))) return
    // a roof of loose tiles breaks into the tiles it is laid of, a handful at a time, not into a few plates of the whole pane
    if (!force && isTiledCover(p)) {
      crumbleMasonry(o, p, src)
      return
    }
    const ex = p.spec.explodes
    // a metal that never fractures (steel, aluminium, copper) breaks by tearing: a wall of sheet (`thickness` under the part's shortest side: a casing drawn as a solid box)
    // tears into scraps of that wall, which the renderer draws as bent sheet, not into slabs as deep as the box it is drawn with; a solid piece of it snaps in lumps
    const shell = p.thickness < Math.min(p.dims[0], p.dims[1], p.dims[2]) - 1e-6
    const style = force ?? (p.snap ? 'snap' : p.mat.fracture === 'none' ? (shell ? 'tear' : 'snap') : p.mat.fracture)
    const { c, q } = partXf(o, p)
    const hitW = origin ?? c
    const grain = p.spec.grain ? AXIS[p.spec.grain] : undefined
    const hitLocal = toLocal(c, q, hitW)
    // a reinforced member that breaks keeps on its bars the blocks the blow does not throw off them (`grippedByBars`): the cage it leaves is not bare
    const gripGrid = p.spec.reinforcement && p.spec.units ? gridOf(p) : []
    const grip = gripGrid.length > 0 ? grippedByBars(o, p, hitW, ex ? ex.energy * 0.2 : fragEnergy, gripGrid.flatMap((_, i) => (p.rt.chips?.[i] === -1 ? [] : [i]))) : { cells: [], piece: [] }
    const gripped = grip.cells
    if (gripped.length > 0) {
      const worn = (p.rt.chips ??= {})
      for (const i of gripped) worn[i] = -1
      holdOnBars(p, gripped, grip.piece)
    }
    const onBars = (x: Vec3): boolean => gripped.some((i) => [0, 1, 2].every((k) => Math.abs(x[k]! - gripGrid[i]!.center[k]!) <= gripGrid[i]!.size[k]! / 2 + 1e-6))
    const unitPlan = p.spec.units ? unitFragmentPlan(p, maxFragments * UNIT_FRAGMENT_FACTOR).filter((f) => !onBars(f.center)) : []
    const axis = style === 'splinter' || style === 'snap' ? severAxis(p) : -1
    const cutAt = axis < 0 ? undefined : p.rt.cutAt ?? (origin ? hitLocal[axis] : undefined)
    // wood plans its splinters, sheets and lumps on a stream of its own: how a board comes apart never moves the cracks and spalls the world draws after it
    // the forms of the thin materials (plates, strips, sheets) are only how the renderer draws a fragment: the plan of the cut is the wood's alone
    const woodForm = p.mat.splitForm === 'slivers' || p.mat.splitForm === 'plies' || p.mat.splitForm === 'granules' ? p.mat.splitForm : undefined
    const planRnd = woodForm ? splitStream(o.id, p.spec.id, hitLocal) : rnd
    const planned = unitPlan.length > 0 ? unitPlan : planFragments({
      style, dims: p.dims, thickness: p.thickness, grain, hit: hitLocal, fragmentSize: p.mat.fragmentSize ?? [0.04, 0.2], maxFragments, rnd: planRnd, sheet: p.mat.sheet,
      ...(woodForm ? { form: woodForm } : {}),
      ...(cutAt !== undefined ? { cut: { at: cutAt, gap: SEVER_BAND } } : {}),
      ...(p.spec.solids ? { solids: p.spec.solids } : {}),
    })
    // a slab cut to an outline breaks within it: a piece planned in a corner of its box the outline leaves out would be air (its mass goes to the others)
    const within = p.spec.shape.kind === 'prism' ? planned.filter((f) => distanceToShape(p.spec.shape, f.center) === 0) : planned
    const plan = within.length > 0 ? within : planned
    const holes = p.st.holes.length > 0 ? localHolesOf(p) : []
    // (the blocks left on the bars keep their mass with the cage, `stripPart`)
    const mass = Math.max(0, p.st.mass - p.mat.density * gripped.reduce((sum, i) => sum + gripGrid[i]!.size[0] * gripGrid[i]!.size[1] * gripGrid[i]!.size[2], 0))
    const totW = plan.reduce((s, f) => s + f.weight, 0) || 1
    const energy = ex ? ex.energy * 0.2 : fragEnergy
    const speed = clamp(Math.sqrt((2 * energy) / Math.max(mass, 0.05)), 0.3, ex ? 40 : cap)
    const fragments: Fragment[] = plan.map((f, i) => {
      const cw = toWorld(c, q, f.center)
      const out = vec.normalize(vec.sub(cw, hitW), [0, 1, 0])
      const dv = dir ? thrownAlong(out, dir) : out
      const k = speed * (0.6 + 0.8 * rnd())
      const marks = marksInBox(f.center, f.size, f.q, holes)
      return {
        id: `${p.spec.id}#${i}`, part: p.spec.id, material: p.spec.material, shape: f.shape, center: cw, size: f.size, rotation: quat.mul(q, f.q),
        velocity: [dv[0] * k, dv[1] * k + 0.5 * rnd(), dv[2] * k],
        angularVelocity: bornSpin(f.size, 12, rnd),
        mass: (mass * f.weight) / totW, ...(marks.length > 0 ? { marks } : {}), ...(f.inner ? { inner: true } : {}),
      }
    })
    const reinforcement = p.spec.reinforcement
    if (!reinforcement) {
      p.st.status = 'broken'
      p.st.hp = 0
      p.st.mass = 0
      p.st.burning = false
      p.rt.jet = false
    }
    emit({ ...base(o, src), type: 'fracture', part: p.spec.id, style, fragments, point: hitW })
    debris(o, p, p.mat.breakDebris, c, [0, 1, 0], clamp(Math.round(Math.cbrt(partVolume(p.spec.shape)) * 30), 3, 20), 2, src)
    setStage(o, p, 3, {}, src)
    if (reinforcement) {
      stripPart(o, p, reinforcement, src)
      // a member cast in blocks (`wornLocally`) that broke has no concrete left across it: what stood on it leans on its bars from where it broke, the way the blow
      // went (`giveAtCut`), as at a band cut through; it does not stand on a bare cage. The bars bend inside the member, a band (`MEMBER_BAND`) clear of its ends,
      // where the joints to what it holds and stands on are
      if (wornLocally(p) && !isLost(p)) {
        const along = alongOf(p)
        const end = p.dims[along] / 2 - MEMBER_BAND
        giveAtCut(o, p, src, { at: alongAt(along, clamp(hitLocal[along]!, -end, end)), d: dir })
      }
      return
    }
    if (ex) {
      emit({ ...base(o, src), type: 'explode', part: p.spec.id, point: c, energy: ex.energy, radius: ex.radius, ...(ex.lethalRadius !== undefined ? { lethalRadius: ex.lethalRadius } : {}), ...(ex.tnt !== undefined ? { tnt: ex.tnt } : {}), ...(ex.effect !== undefined ? { effect: ex.effect } : {}) })
      const fuel = burstFuel(p)
      blasts.push({ point: c, energy: ex.energy, radius: ex.radius, ...(ex.lethalRadius !== undefined ? { lethalRadius: ex.lethalRadius } : {}), ...(fuel > 0 ? { fuel } : {}), source: src })
    }
    partLost(o, p, src)
  }

  /**
   * Sets an explosive part off from outside (`explodes.chain`): it will explode after the delay of `trigger`, once. The delay is one draw
   * from the world seed, so the same inputs give the same order of blasts.
   */
  const prime = (o: ObjRT, p: PartRT, trigger: ChainTrigger, src?: string) => {
    const spec = chainDelayOf(p.spec, trigger)
    if (spec === undefined || isLost(p) || p.rt.chainDue !== undefined) return
    const delay = drawChainDelay(spec, rnd)
    p.rt.chainDue = time + delay
    primed.set(p, o)
    o.active = true
    emit({ ...base(o, src), type: 'primed', part: p.spec.id, point: partXf(o, p).c, trigger, delay })
  }

  const CHAIN_TRIGGER_OF: Partial<Record<DamageType, ChainTrigger>> = { ballistic: 'shot', explosive: 'explosion' }

  /** Remove hit points. Returns the amount actually removed. */
  /**
   * A long wooden part (a board, a batten, a beam: `splinter`, box, at least `SEVER_ASPECT` times longer than it is wide) breaks where it is hit: its
   * length is cut in bands `SEVER_BAND` long, each with its share of the hit points, and the band whose share runs out breaks it across there. A thin
   * board has little in each band and goes in a few shots; a beam or a log carries its whole section in each band and takes many.
   */
  const severAxis = (p: PartRT): number => {
    // boards and beams break where they are hit: wood along the grain, a snapping board (MDF, plastic) across
    if ((p.mat.fracture !== 'splinter' && p.mat.fracture !== 'snap') || p.spec.shape.kind !== 'box') return -1
    const d = p.dims
    const order = [0, 1, 2].sort((a, b) => d[b] - d[a])
    return d[order[0]] >= SEVER_ASPECT * d[order[1]] && d[order[0]] >= 3 * SEVER_BAND ? order[0] : -1
  }
  /**
   * The share of the section of a long part (`severAxis`) a round of `holeWidth` takes where it crosses it: the wood it tears around its track (`SEVER_TRACK` holes wide)
   * over the width of the part across the round, times the share of the depth it got through (`depth`, 1 when it went through). 1 for a part that does not break across.
   */
  /**
   * Whether a round tears its exit out of the material (`SEVER_TRACK`, `SEVER_BALLISTIC`): wood splinters along its grain and a brittle board crumbles round the track;
   * a ductile one (plastic, `ductility` 0.5 or more, no grain) stretches round the round and keeps a clean hole of its own width.
   */
  const tearsExit = (mat: MaterialDef): boolean => mat.fracture === 'splinter' || mat.ductility < 0.5
  const roundSection = (o: ObjRT, p: PartRT, d: Vec3, holeWidth: number, depth: number): number => {
    const axis = severAxis(p)
    if (axis < 0) return 1
    const local = rotateVec(quat.conjugate(partXf(o, p).q), d)
    const [a, b] = [0, 1, 2].filter((k) => k !== axis) as [number, number]
    // the round crosses the side it runs along most; the other is the width it holes
    const across = Math.abs(local[a]!) >= Math.abs(local[b]!) ? p.dims[b] : p.dims[a]
    return Math.min(1, ((tearsExit(p.mat) ? SEVER_TRACK : 1) * holeWidth) / Math.max(across, 1e-6)) * clamp(depth, 0, 1)
  }

  const bandOf = (o: ObjRT, p: PartRT, axis: number, origin: Vec3): number => {
    const { c, q } = partXf(o, p)
    const along = toLocal(c, q, origin)[axis]
    const L = p.dims[axis]
    return clamp(Math.floor((along + L / 2) / SEVER_BAND), 0, Math.ceil(L / SEVER_BAND) - 1)
  }

  /**
   * `weight` (a piece of a case standing for several, `throwCasing`) multiplies what adds up over the whole part: its hit points and the energy of the pieces it breaks into
   * when it fails (the momentum of the pieces the ray stands for). The cut where the blow lands (`cuts`, the sever band) takes one blow's worth: the pieces a ray stands for
   * land all over the part, not in one band.
   */
  // `section`: the share of the section of a long part the blow crosses where it lands (`roundSection` for a round; a blow or a blast takes the whole of it)
  const applyDamage = (o: ObjRT, p: PartRT, amount: number, type: DamageType, origin: Vec3 | null, dir: Vec3 | null, fragEnergy: number, cap: number, src?: string, weight = 1, section = 1): number => {
    if (isLost(p) || amount <= 0) return 0
    const prev = p.st.hp
    // the pieces a ray stands for add hit points until the part fails, not past it: a pane one piece breaks is not broken four times by a ray that stands for four
    p.st.hp -= weight > 1 ? Math.min(amount * weight, Math.max(amount, prev)) : amount
    const axis = origin && type !== 'fire' && type !== 'heat' ? severAxis(p) : -1
    if (axis >= 0 && p.st.hp > 0) {
      const band = bandOf(o, p, axis, origin!)
      const cuts = (p.rt.cuts ??= {})
      cuts[band] = (cuts[band] ?? 0) + amount * section * (type === 'ballistic' && tearsExit(p.mat) ? SEVER_BALLISTIC : 1)
      if (cuts[band] >= (p.st.maxHp * SEVER_BAND) / p.dims[axis]) {
        p.rt.cutAt = -p.dims[axis] / 2 + (band + 0.5) * SEVER_BAND
        p.st.hp = 0
      }
    }
    markDamaged(p)
    const trigger = CHAIN_TRIGGER_OF[type]
    const chained = trigger !== undefined && chainDelayOf(p.spec, trigger) !== undefined
    // a bullet or a blast sets a chained part off after its delay instead of tearing it apart on the spot
    if (chained && p.st.hp <= 0 && p.rt.chainDue === undefined) p.st.hp = Math.min(prev, 1)
    if (p.st.hp <= 0 && p.mat.fracture === 'none' && !p.spec.explodes && !sheetRips) p.st.hp = Math.min(prev, 1)
    // rounds and blows on a reinforced member take its concrete where they land (`wearMember`, `crushMember`, `openBreach`), block by block, and cut it where a band
    // has none left (`cutBandsGone`): they never strip it whole. A pole knocking a garden wall's bond beam stripped all 7.6 m of it, and its bare cage gave way under its load
    // (a load the member cannot bear, `blunt` with no point, still breaks it as a whole)
    if (p.st.hp <= 0 && origin && (type === 'ballistic' || type === 'blunt') && wornLocally(p)) p.st.hp = Math.min(prev, 1)
    // a round, a blow or a blast breaks a plate held by its back where it lands (`chipUnits`, `blastUnits`), the bits there: the rest of it stays on the wall
    // until little of it is left (`settleBonded`)
    if (p.st.hp <= 0 && type !== 'fire' && type !== 'heat' && bondedPlate(o, p)) p.st.hp = Math.min(prev, 1)
    const done = prev - p.st.hp
    if (done > 0) emit({ ...base(o, src), type: 'damage', part: p.spec.id, amount: done, hp: Math.max(0, p.st.hp), damageType: type })
    if (p.st.hp <= 0) failPart(o, p, origin, dir, fragEnergy * weight, cap, src)
    else if (chained && (trigger === 'explosion' || 1 - p.st.hp / p.st.maxHp >= shotDamageFractionOf(p.spec))) prime(o, p, trigger, src)
    return done
  }

  // -------------------------------------------------------------------------------------------------------------------------------------------
  // Hits
  // -------------------------------------------------------------------------------------------------------------------------------------------

  /** A container of flammable fluid with a hole that goes through: it leaks. */
  const leaksFlammable = (p: PartRT): boolean => {
    const c = p.spec.contains
    return !!c && FLAMMABLE_FLUIDS.includes(c.fluid) && (p.st.liters ?? 0) > 0 && p.st.holes.some((h) => h.through)
  }

  /**
   * A round that went through the wall of a container of flammable fluid lights the leak or does not: the spark of a hard round on metal and the
   * flame of an incendiary or tracer (`Hit.ignition`, `Hit.incendiary`, `Hit.tracer`), weighed by how full the container is (`options.ignition`).
   * A plain bullet carries neither and only leaks. The part burns or goes off at the next `update` (`rt.lit`).
   */
  const rollIgnition = (o: ObjRT, p: PartRT, round: BallisticExtras) => {
    const c = p.spec.contains
    if (!c || !FLAMMABLE_FLUIDS.includes(c.fluid) || p.rt.jet || p.rt.lit) return
    const fill = c.liters > 0 ? (p.st.liters ?? 0) / c.liters : 0
    const chance = ignitionChance(round, { sparkTarget: sparkTargetFactor(p.mat.id, !!p.mat.tags?.includes('metal'), ignitionRules), fill, fluid: c.fluid }, ignitionRules)
    if (chance > 0 && rnd() < chance) {
      p.rt.lit = true
      o.active = true
    }
  }

  /** What is lit by a fire or a blast near: the leaks of flammable fluid within `radius` of `centre` (object parts only). */
  const lightLeaksNear = (centre: Vec3, radius: number) => {
    for (const o of objects.values()) {
      // `bc`/`br` hold every part's centre and bound (`updateBound` at build and at each `setPartPose`): a part within `radius` puts the object within `radius + br`
      if (vec.distance(toWorld(o.st.position, o.st.rotation, o.bc), centre) - o.br - SWEEP_BROAD_SLACK > radius) continue
      for (const q of o.parts) {
        if (isLost(q) || q.rt.lit || q.rt.jet || !leaksFlammable(q)) continue
        if (vec.distance(partXf(o, q).c, centre) - q.bound > radius) continue
        q.rt.lit = true
        o.active = true
      }
    }
  }

  /** What a blow of `kind` tears out of the material (`MaterialDef.hits`): a round into wood tears splinters by default. */
  const tearOf = (mat: MaterialDef, kind: DamageType): { tear: 'splinters' | 'lumps' | 'strips' | 'none'; joules: number } => {
    const h = mat.hits?.[kind]
    const tear = h?.tear ?? (kind === 'ballistic' && mat.penetrationClass === 'wood' ? 'splinters' : 'none')
    return { tear, joules: h?.tearJoules ?? TEAR_JOULES }
  }

  /**
   * Pieces torn out where a blow lands, as the material answers that kind of blow (`MaterialDef.hits`): splinters of fresh wood, lumps of MDF.
   * A round (`exit` when it went through) throws most out of the exit along the shot and one in three back out of the entry, two out of the entry
   * when it stayed; a blow knocks them out of the face it hits, one per `tearJoules`, none below. `scale` is the calibre or the contact size (m).
   * Reported as a `chip` where they came off. The part stays: its hit points take the blow apart.
   */
  const tearAt = (o: ObjRT, p: PartRT, kind: DamageType, entry: Vec3, exit: Vec3 | undefined, d: Vec3, E: number, scale: number, src?: string) => {
    const { tear, joules } = tearOf(p.mat, kind)
    if (tear === 'none') return
    const shot = kind === 'ballistic'
    const n = shot ? (exit ? clamp(Math.round(E / joules), 1, 7) : 1) : clamp(Math.floor(E / joules), 0, 5)
    if (n === 0) return
    const fibre = tear === 'lumps'
    // cloth tears in strips along the cut: long, a finger wide, as thin as the cloth
    const strips = tear === 'strips'
    const { q } = partXf(o, p)
    const along = (p.spec.grain ? AXIS[p.spec.grain] : undefined) ?? [0, 1, 2].sort((a, b) => p.dims[b] - p.dims[a])[0]
    const fragments: Fragment[] = []
    for (let i = 0; i < n; i++) {
      // out of the entry (back towards the shooter or the fist), or out of the exit along the shot
      const back = !exit || i % 3 === 2
      // plywood tears thin flat splinters off its face veneer; solid wood thicker ones; MDF short lumps
      const plies = p.mat.splitForm === 'plies'
      const len = scale * (fibre ? 1.2 + 1.2 * rnd() : strips ? 6 + 6 * rnd() : 3 + 4 * rnd()), w = scale * (strips ? 1 + rnd() : 0.8 + 0.8 * rnd())
      const t = strips ? Math.min(p.thickness, STRIP_THICKNESS) : scale * (fibre ? 0.7 + 0.6 * rnd() : plies ? 0.15 + 0.15 * rnd() : 0.4 + 0.4 * rnd())
      const size: Vec3 = [w, w, w]
      size[along] = len
      size[(along + 1) % 3] = w
      size[(along + 2) % 3] = t
      const spread: Vec3 = [(rnd() - 0.5) * 0.8, (rnd() - 0.2) * 0.8, (rnd() - 0.5) * 0.8]
      const speed = shot ? (back ? 1.5 + 2 * rnd() : 2 + 4 * rnd()) : 0.8 + 1.2 * rnd()
      const v = vec.scale(vec.normalize(vec.add(back ? vec.scale(d, -1) : d, spread)), speed)
      const mass = size[0] * size[1] * size[2] * p.mat.density
      fragments.push({
        id: `${p.spec.id}#t${tears++}-${i}`, part: p.spec.id, material: p.spec.material, shape: fibre ? 'chunk' : strips ? 'scrap' : 'splinter',
        center: back || !exit ? vec.madd(entry, d, -0.01) : vec.madd(exit, d, 0.01), size, rotation: q, velocity: v, inner: true,
        angularVelocity: bornSpin(size, 30, rnd), mass,
      })
    }
    const patch: Vec3 = [scale * 4, scale * 4, scale * 4]
    emit({ ...base(o, src), type: 'chip', part: p.spec.id, center: exit ?? entry, size: patch, rotation: q, fragments, torn: true })
  }

  interface BallisticOut { penetrated: boolean; exitEnergy: number; exitPoint?: Vec3; damage: number }
  /** What a round carries into `ballistic`: a gun's extras, and for a piece of a case its flight (mass, nose, weight). Internal: a registered body never sees `piece`. */
  type FragmentRound = BallisticExtras & { readonly piece?: FragmentFlight }

  /** How much of a part a round meets across the face of normal `n` (world): a solid part's extent along `n`, a shell's wall (`PartRT.thickness`). */
  const solidDepthAlong = (o: ObjRT, p: PartRT, n: Vec3): number => {
    if (p.thickness < Math.min(p.dims[0], p.dims[1], p.dims[2]) - 1e-6) return p.thickness
    const { q } = partXf(o, p)
    const [x, y, z] = rotateVec([-q[0], -q[1], -q[2], q[3]], n)
    return Math.max(p.thickness, Math.abs(x) * p.dims[0] + Math.abs(y) * p.dims[1] + Math.abs(z) * p.dims[2])
  }

  const ballistic = (o: ObjRT, p: PartRT, entry: Vec3, n: Vec3, d: Vec3, E: number, caliber: number, pathLen: number, src?: string, round: FragmentRound = {}): BallisticOut => {
    const mat = p.mat
    const piece = round.piece
    const weight = piece?.weight ?? 1
    const piercing = round.piercing ?? 1
    // a bare cage does not stop a round, but the round cuts the bars of it that it meets (`cutCageBars`)
    if (p.st.stripped && p.spec.reinforcement) cutCageBars(o, p, entry, d, caliber, src)
    // a bare cage and an opening do not stop a bullet
    if (p.st.stripped || (p.st.opening && insideOpening(o, p, objLocal(o, entry))) || insideChip(p, objLocal(o, vec.madd(entry, d, Math.min(CHIP_PROBE_DEPTH, pathLen / 2))))) {
      return { penetrated: true, exitEnergy: E, exitPoint: vec.madd(entry, d, Math.min(pathLen, p.thickness)), damage: 0 }
    }
    const sin = Math.min(1, Math.abs(vec.dot(d, n)))
    const angle = (Math.asin(sin) * 180) / Math.PI
    const slant = Math.max(sin, 0.3)
    // a solid part (no shell: its thickness is its smallest side) is as thick as it is across the face the round came in by, as far as the ray runs in it: edge-on into a
    // board the round meets its whole depth, not the board's thickness; a shell keeps its wall, and a hit that does not know its way in (`hitPart`: its path is the thickness)
    // the thickness
    const effM = Math.max(p.thickness / slant, Math.min(solidDepthAlong(o, p, n) / slant, pathLen))
    const face = p.layers.length > 0 ? faceOf(o, p, n) : 1
    const exitLocal = objLocal(o, vec.madd(entry, d, Math.min(pathLen, effM)))
    const coats = p.layers.length > 0 ? layersEnergy(p.layers, p.rt.spalls, face, objLocal(o, entry)) + layersEnergy(p.layers, p.rt.spalls, -face, exitLocal) : 0
    // each coat adds penetration x thickness to the core's; a part without layers keeps the plain formula
    const thr = coats > 0 ? (mat.penetration * p.thickness * 1000 + coats) / slant : mat.penetration * effM * 1000
    // the bullet's kind matters against hard targets (steel, masonry); wood, flesh and the like take every bullet for its energy
    const hard = mat.tags?.includes('metal') || mat.tags?.includes('masonry')
    // a round that carries its penetration (mm by material class) goes through a part as thick as that, whatever the energy says; else the energy rule with `piercing`
    const penMm = penetrationOf(mat, round.penetration)
    const Ep = penMm !== undefined ? penMm * mat.penetration : piercing === 1 || !hard ? E : E * piercing
    // a piece of a case gets through concrete only if the modified NDRC lets it as well (`concretePerforation`, at its speed now): the linear rule alone let a 2.45 g piece of an
    // M67 through 297 mm. Never more than the linear rule, and only for materials flagged `strength.ndrc` (concrete, which the formula was fitted on): masonry keeps the
    // linear rule (a wall's 2.35 MPa in a concrete formula would make brick stronger than it is against heavy fast pieces)
    const strength = piece && mat.strength?.ndrc ? mat.strength.compressiveMPa : undefined
    const path = strength === undefined ? 0 : p.layers.length === 0 ? effM : (p.thickness + layersThickness(p.layers, face) + layersThickness(p.layers, -face)) / slant
    const ndrc = strength === undefined || !piece ? undefined : concretePerforation({ mass: piece.mass, caliber: caliber / 1000, speed: Math.sqrt((2 * E) / piece.mass), compressiveMPa: strength, nose: piece.nose })
    const penetrated = Ep > thr && (ndrc === undefined || ndrc.perforation > path)
    // how deep the round went in (m), for the drawing of its crater: through the part, the path it crossed; else as far as the rule that stopped it lets it in (the
    // linear rule's `Ep / penetration` mm of the core, the modified NDRC's depth for a piece of a case in concrete), never past the part
    const reach = penetrated ? effM : Math.min(effM, Ep / Math.max(mat.penetration, 1e-6) / 1000, ndrc?.depth ?? Infinity)
    const shot: Pick<Hole, 'caliber' | 'penetration'> = { caliber: caliber / 1000, penetration: reach }
    // a thin brittle shell that shatters (a pane, a bottle) is lost to one bullet that a thick block of the same glass shrugs off: the same
    // fragility factor that melee uses for blunt hits (1 for ductile materials and for shells 2 cm or thicker, up to x118 for 3 mm glass)
    const scale = (mat.damageScale?.ballistic ?? 1) * (mat.fracture === 'shatter' ? fragility(mat.ductility, p.thickness) : 1)
    const id = p.spec.id
    if (!penetrated && mat.ricochetDeg && angle < mat.ricochetDeg) {
      const r = vec.sub(d, vec.scale(n, 2 * vec.dot(d, n)))
      emit({ ...base(o, src), type: 'ricochet', part: id, point: entry, direction: vec.normalize(r), energy: E * 0.4 })
      debris(o, p, mat.hitDebris, entry, n, 3, 3, src)
      const dmg = applyDamage(o, p, E * DMG_PER_J * scale * 0.2, 'ballistic', entry, d, E * 0.1, 12, src, weight)
      return { penetrated: false, exitEnergy: 0, damage: dmg }
    }
    if (p.layers.length > 0) spallOuter(o, p, entry, face, n, Math.max(0.03, (caliber / 1000) * 4), src, (caliber / 1000) * TEAR_CALIBERS)
    // the crater in the bare face is the one the round breaks through a unit (`craterAcross`: 6 cm for a pistol round, 10 for a rifle round), not a second size
    // twice as wide (a 7.62 drew a crater 22 cm across on a pillar, bugs-rua R34)
    else if (mat.hits?.ballistic?.crater) crater(o, p, entry, n, craterAcross(E) / 2, src, piece ? undefined : Math.min((ROUND_CRATER_CALIBRES * caliber) / 1000, reach))
    const brittle = mat.ductility < 0.3
    const ratio = Ep / Math.max(thr, 1e-6)
    const crackLen = clamp(0.03 + ratio * 0.2, 0.03, 0.8)
    let exitPoint: Vec3 | undefined
    let shellShare = 0
    const holeWidth = (caliber / 1000) * (mat.ductility >= 0.3 ? 1 : 1.5)
    if (penetrated) {
      // a tube's wall is crossed into its bore, where the round goes on to the far wall (`inBore`)
      const tube = tubeCrossing(o, p, entry, d)
      const exitDist = tube !== null
        ? clamp(tube, 0, pathLen)
        : (p.spec.contains || (p.spec.fill !== undefined && p.spec.fill < 0.5) || p.thickness < pathLen * 0.5)
          ? pathLen
          : Math.min(pathLen, effM + layersThickness(p.layers, face) / slant + layersThickness(p.layers, -face) / slant)
      exitPoint = vec.madd(entry, d, exitDist)
      const hole = addHole(o, p, entry, n, holeWidth, true, exitPoint, src, shot)
      shellShare = wearsShell(p, hole.diameter * 2)
      if (p.layers.length > 0) spallOuter(o, p, exitPoint, -face, vec.scale(n, -1), Math.max(0.03, (caliber / 1000) * 4), src, (caliber / 1000) * TEAR_CALIBERS)
      addBreach(o, p, entry, Math.PI * (hole.diameter / 2) * (hole.diameter / 2), E, d, src)
      // a thin ductile sheet is dished around the hole it is punched through: deeper the more energy the shot carries
      if (mat.ductility >= 0.5 && p.thickness <= THIN_SHEET_DISHING) addDent(o, p, entry, n, Math.max((caliber * 3) / 1000, 0.012), clamp(E * 0.00002, 0.001, 0.03), src)
      if (brittle && mat.fracture === 'shatter') addCrack(o, p, entry, n, crackLen, src)
      if (p.spec.contains && (p.st.liters ?? 0) > 1e-4) {
        // the level drops in `update` from now on, also for an object the world had let rest
        o.active = true
        emit({
          ...base(o, src), type: 'leak', part: id, fluid: p.spec.contains.fluid, point: entry,
          direction: p.spec.contains.outflow ? vec.normalize(rotateVec(o.st.rotation, rotateVec(p.q, p.spec.contains.outflow))) : n, rate: holeRate(hole, !!p.spec.contains.pressurized, p.spec.contains.viscosity),
          pressurized: !!p.spec.contains.pressurized,
        })
        rollIgnition(o, p, round)
      }
    } else if (mat.ductility >= 0.5) {
      addDent(o, p, entry, n, Math.max((caliber * 3) / 1000, 0.012), clamp(Math.min(Math.max(p.thickness * 3, 0.003), ratio * 0.01), 0.001, 0.05), src)
    } else if (brittle) {
      // a wall of units (brick, block) takes a round in a crater, not a star of cracks: those are glass's and a slab's
      if (!p.spec.units) addCrack(o, p, entry, n, crackLen, src)
      if (mat.fracture !== 'shatter') addHole(o, p, entry, n, caliber / 1000, false, undefined, src, shot)
    } else addHole(o, p, entry, n, caliber / 1000, false, undefined, src, shot)
    debris(o, p, mat.hitDebris, entry, n, clamp(Math.round(E / 60) + 2, 2, 14), clamp(Math.sqrt(E) / 6, 1, 8), src)
    // a bullet only wears the joints of the part it hits, by the energy the part absorbed (a through-and-through shot transfers little), and only along
    // the stretch of each joint it shakes. A member worn where the rounds land (`wornLocally`) takes them in craters there: they shake only a joint within that
    // stretch of them, not one at its other end (rifle rounds at a pillar's foot let go of the rafter on its top, 2.5 m up, with no cut in the pillar)
    const local = wornLocally(p)
    wearJoints(o, p, (penetrated ? thr : E) * 0.02 * weight, local ? entry : undefined, local ? BULLET_JOINT_SPAN / 2 : 0, src, true, BULLET_JOINT_SPAN)
    // a round that goes through a ductile shell (sheet metal, a plastic wall) punches a clean hole and leaves in it only the energy it took to cross it: a 9 mm through a
    // 3 mm plastic bin leaves 24 of its 500 J. So does a hollow shell of a material that tears (a cardboard box, a carton): the round punches through its thin wall and
    // leaves a hole, it does not shred the box. Brittle, fibrous and layered materials (glass, wood, a solid stack of paper, masonry) take the whole shock, as before.
    const hollowTear = mat.fracture === 'tear' && p.spec.fill !== undefined && p.spec.fill < 0.5
    // a cellular material (foam: `MaterialDef.cellular`) is mostly air, as a hollow shell is: a round crosses a cushion and leaves only what it took to cross it
    // a sheet that stretches before it tears (cloth, leather, rubber: `MaterialDef.elongation`) parts round the round and keeps the hole: a rug is holed, never shredded
    const stretches = (mat.elongation ?? 0) >= ROUND_PASS_ELONGATION
    const absorbed = penetrated && ((mat.ductility >= 0.5 && mat.fracture !== 'tear') || hollowTear || stretches || mat.cellular === true) ? Math.min(E, thr) : E
    const shotRipped = !p.spec.contains && rips(p, absorbed)
    sheetRips = shotRipped
    let dmg: number
    try {
      dmg = applyDamage(o, p, shotRipped ? Math.max(absorbed * DMG_PER_J * scale, p.st.hp + 1) : absorbed * DMG_PER_J * scale, 'ballistic', entry, d, absorbed * 0.1, 12, src, weight, roundSection(o, p, d, holeWidth, penetrated ? 1 : ratio))
    } finally {
      sheetRips = false
    }
    // a thin tube holed through and through in one stretch: past half its section it yields there and what it holds leans on what is left; holed all round, nothing holds
    // it up any more and it bends over on the last of the steel (the host lets it go once it has bent flat)
    if (shellShare > 0 && !isLost(p)) yieldShell(o, p, shellShare, entry, d, src)
    if (!isLost(p)) tearAt(o, p, 'ballistic', entry, penetrated ? exitPoint : undefined, d, E, caliber / 1000, src)
    // a wall of units: the unit hit takes what the bullet left in it (all of it when the bullet stopped), and comes out when it took enough
    // a gun's round digs its own crater in a reinforced part; a piece of a case wears it as the blast it came with does
    if (!wearMember(o, p, entry, d, E, caliber, penMm, piece ? undefined : penetrated, src)) {
      chipUnits(o, p, 'ballistic', entry, penetrated ? Math.min(E, Math.max(thr, E * 0.5)) : E, d, Math.max(0.05, (caliber / 1000) * 8), src, piece ? undefined : { caliber: caliber / 1000, into: reach, through: penetrated })
    }
    return { penetrated, exitEnergy: penetrated ? (penMm !== undefined ? E * (1 - thr / Ep) : E - thr / (hard ? piercing : 1)) : 0, exitPoint, damage: dmg }
  }

  /**
   * What a heavy blunt blow does to the part as a whole, not only where it lands (`bending.ts`, by `MaterialDef.bending`): a thin ductile plate bends for good
   * (`PartState.bend`, a `damage`-free state change); a long wooden piece that is flexed past the moment its section holds snaps across at the blow.
   * Returns the hit points that finish the part off when it snaps, else 0.
   */
  const bendOrSnap = (o: ObjRT, p: PartRT, E: number, point: Vec3, d: Vec3): number => {
    if (E <= 0 || !p.mat.bending) return 0
    const { c, q } = partXf(o, p)
    const local = rotateVec([-q[0], -q[1], -q[2], q[3]], d)
    const corner = (n: number): Vec3 => [(n & 1 ? 1 : -1) * p.dims[0] / 2, (n & 2 ? 1 : -1) * p.dims[1] / 2, (n & 4 ? 1 : -1) * p.dims[2] / 2]
    const lowestY = Math.min(...[0, 1, 2, 3, 4, 5, 6, 7].map((n) => toWorld(c, q, corner(n))[1]))
    const angle = pressedAgainstFloor(lowestY, options.groundHeight ?? 0, d) ? 0 : plasticBend(p.dims, p.thickness, p.mat.bending, E, local)
    if (angle >= BEND_MIN) {
      const before = p.st.bend ?? 0
      p.st.bend = Math.min(BEND_MAX, before + angle)
      const hinge = plateHinge(p.dims, toLocal(c, q, point), local)
      const toObject = (v: Vec3): Vec3 => rotateVec(p.q, v)
      p.st.bendHinge = { point: vec.add(p.pos, toObject(hinge.point)), axis: toObject(hinge.axis), side: toObject(hinge.side) }
      emit({ ...base(o), type: 'bend', part: p.spec.id, hinge: p.st.bendHinge, angle: p.st.bend - before, worldPoint: point })
    }
    const axis = severAxis(p)
    if (axis < 0 || snapRatio(p.dims, p.mat.bending, E, local, SEVER_ASPECT) < 1) return 0
    p.rt.cutAt = clamp(toLocal(c, q, point)[axis], -p.dims[axis] / 2, p.dims[axis] / 2)
    return Math.max(0, p.st.hp)
  }

  /**
   * A round through a thin ductile tube (a pipe, a stretch of a mast: a part as long as twice its side or more, its section compact) takes `width` metres out of the
   * perimeter of its section, entry and exit; whether the holes took `SHELL_SEVER_SHARE` of it. A plate (a panel, a door) is no tube and never gives way this way.
   */
  const wearsShell = (p: PartRT, width: number): number => {
    if (p.mat.ductility < 0.5 || p.thickness > THIN_SHEET_DISHING || (p.spec.shape.kind !== 'box' && p.spec.shape.kind !== 'cylinder')) return 0
    const [a = 0, b = 0, c = 0] = [...p.dims].sort((x, y) => x - y)
    if (c < 2 * b || b > 3 * a) return 0
    p.rt.shellCut = (p.rt.shellCut ?? 0) + width
    const perimeter = p.spec.shape.kind === 'cylinder' ? Math.PI * ((a + b) / 2) : 2 * (a + b)
    return Math.min(1, p.rt.shellCut / perimeter)
  }

  /**
   * A thin tube holed through over `share` of the perimeter of one stretch (`wearsShell`): past `SHELL_YIELD_SHARE` its section yields there, what stands above it lets go
   * of it and leans on the steel that is left (`hingeAcross`, the moment of what is left: `tubeMoment`); every hole after that leaves less; holed all round, nothing holds.
   */
  const yieldShell = (o: ObjRT, p: PartRT, share: number, entry: Vec3, d: Vec3, src?: string) => {
    if (share < SHELL_YIELD_SHARE) return
    if (p.rt.hinges?.length) {
      reyield(o, p, tubeMoment(p, share), src)
      return
    }
    let opened = (o.byPart.get(p.spec.id) ?? []).filter((j) => holdsAbove(o, p, j))
    if (opened.length === 0 && !p.anchored) {
      const pIdx = o.idx.get(p.spec.id)
      const pY = partXf(o, p).c[1]
      opened = (o.byPart.get(p.spec.id) ?? []).filter((j) => {
        if (j.st.open) return false
        const other = o.parts[j.ia === pIdx ? j.ib : j.ia]
        return !!other && (other.anchored || other.spec.structure?.role === 'foundation') && partXf(o, other).c[1] < pY - 1e-6
      })
    }
    if (opened.length === 0) return
    for (const j of opened) {
      j.st.open = true
      j.st.openedBy = 'break'
    }
    const along = alongOf(p)
    hingeAcross(o, p, opened, { at: alongAt(along, toLocal(p.pos, p.q, objLocal(o, entry))[along]), d, behind: memberSide(p) / 2, moment: tubeMoment(p, share) }, src)
    loosened(o, opened, 'break', src)
    collapseCheck(o, src)
  }

  /** A blow is tearing a thin ductile sheet through (`rips`): its hit points may run out although its material never fractures. */
  let sheetRips = false

  /**
   * Whether the blows a thin ductile sheet (a wall of `SHEET_TEAR_MAX` or less of a metal that never fractures: a microwave's casing, a blind's slat) took add up to the work of
   * tearing it. `E` is added to what it took already: a dent is plastic work the sheet keeps, so blows that only dent it one by one rip it in the end.
   */
  const rips = (p: PartRT, E: number): boolean => {
    const { mat } = p
    const tensile = mat.tension?.ultimateMPa
    if (mat.fracture !== 'none' || mat.ductility < 0.5 || tensile === undefined || p.thickness > SHEET_TEAR_MAX || p.spec.explodes) return false
    const mid = [...p.dims].sort((a, b) => a - b)[1] ?? SHEET_TEAR_SPAN
    const span = Math.min(SHEET_TEAR_SPAN, Math.max(mid, 0.05))
    p.rt.sheetWork = (p.rt.sheetWork ?? 0) + E
    return p.rt.sheetWork >= tensile * 1e6 * p.thickness * span * SHEET_TEAR_STRAIN
  }

  const melee = (o: ObjRT, p: PartRT, kind: 'blunt' | 'slash', E: number, point: Vec3, n: Vec3, d: Vec3, contactR: number, src?: string): number => {
    const mat = p.mat
    const thrMm = mat.penetration * p.thickness * 1000
    // brittle thin shells (a bottle, a mug, a pane) break from a knock that a thick block shrugs off
    const fragile = kind === 'blunt' ? fragility(mat.ductility, p.thickness) : 1
    const Ec = E * fragile
    // a foil-like sheet folds deeper than a plate for the same blow (up to 4 times for a tenth of a millimetre), on the patch the blow touches
    const sheet = mat.ductility >= 0.5 && p.thickness <= THIN_SHEET_CRUSH
    const fold = sheet ? Math.min(4, Math.sqrt(0.001 / p.thickness)) : 1
    const patch = sheet ? Math.min(contactR, THIN_SHEET_CONTACT) : contactR
    if (E > 0) {
      if (kind === 'blunt') {
        // a sheet folds in at most to near its middle, never through its far wall
        if (mat.ductility >= 0.5) addDent(o, p, point, n, Math.max(patch, 0.015), clamp(E * 0.0001 * fold, 0.001, sheet ? Math.min(0.06, Math.min(...p.dims) * 0.45) : 0.06), src)
        else if (mat.ductility < 0.3) {
          if (Ec >= 5) addCrack(o, p, point, n, clamp(0.04 + Math.min(Ec, E * 6) * 0.0008, 0.04, 0.6), src)
        } else if (E >= thrMm * 0.2) addDent(o, p, point, n, Math.max(contactR, 0.015), clamp(E * 0.00006, 0.001, 0.04), src)
      } else if (mat.fracture === 'tear') {
        addHole(o, p, point, n, clamp(0.02 + E * 0.0005, 0.02, 0.3), true, undefined, src)
      } else if (mat.ductility >= 0.3 && E >= thrMm) {
        // a blade with more energy than the wall takes to cross goes through it and leaves a slit the width of the blade (a knife into a 3 mm plastic bin or a
        // drink can, an axe through a thin board); brittle walls (glass, ceramic, masonry, MDF) are only scratched
        addHole(o, p, point, n, clamp(contactR, 0.01, 0.08), true, undefined, src)
        // a foil-thin sheet (a can) is pushed in around the slit
        if (sheet) addDent(o, p, point, n, Math.max(patch * 0.6, 0.01), clamp(E * 0.00004 * fold, 0.0005, 0.02), src)
      } else if (mat.ductility >= 0.5) {
        addDent(o, p, point, n, Math.max(contactR, 0.01), clamp(E * 0.00004, 0.0005, 0.02), src)
      }
      debris(o, p, mat.hitDebris, point, n, clamp(Math.round(E / 25) + 1, 1, 10), clamp(Math.sqrt(E) / 8, 1, 6), src)
    }
    // a blow shakes the joints of the part it lands on, except on the terrain a structure stands on (an anchored part tagged `terrain`): a piece that lands on the
    // ground does not loosen every wall that stands on it
    if (kind === 'blunt') {
      // a blow on a wall laid in units breaks the stretch of its beds where it lands (`BLOW_JOINT_SPAN` either side of its contact), as a round does
      if (!(p.anchored && p.spec.tags?.includes('terrain'))) wearJoints(o, p, E * 0.3, undefined, 0, src, false, 2 * Math.max(contactR, BLOW_JOINT_SPAN), undefined, point)
    } else wearJoints(o, p, E * 0.3, point, 0.06, src)
    if (kind === 'blunt' && E > 0 && p.layers.length > 0) spallOuter(o, p, point, faceOf(o, p, n), n, Math.max(contactR, 0.05), src)
    const scale = mat.damageScale?.[kind] ?? 1
    const snapped = kind === 'blunt' ? bendOrSnap(o, p, E, point, d) : 0
    const ripped = kind === 'blunt' && rips(p, E)
    const amount = Math.max(snapped, Ec * DMG_PER_J * scale * (kind === 'slash' ? p.cutFactor : 1))
    sheetRips = ripped
    const done = applyDamage(o, p, ripped ? Math.max(amount, p.st.hp + 1) : amount, kind, point, d, E * 0.1, 12, src)
    sheetRips = false
    // a blow on a member cast in blocks round its cage crushes it where it lands, as far as its energy goes (`crushMember`): no breach of a wall, no units of one
    if (kind === 'blunt' && wornLocally(p) && !p.st.stripped) crushMember(o, p, point, E, d, src)
    else {
      addBreach(o, p, point, breachAreaOf(p, done, false), E, d, src)
      // a blow that did not open the wall wears the units it lands on
      if (kind === 'blunt') chipUnits(o, p, 'blunt', point, E, d, Math.max(contactR, 0.03), src)
    }
    if (E > 0 && !isLost(p)) tearAt(o, p, kind, point, undefined, d, E, clamp(contactR * 0.2, 0.006, 0.02), src)
    return done
  }

  /**
   * What one part takes of a blast: dents, cracks, debris, heat, joint wear and the hit points. `reach` is the share of the blast that gets to the
   * part (`blast.shelter`; 1 without it) and it comes back, so a caller can report it. It is computed from the point of the part nearest to the centre.
   */
  const blastPart = (o: ObjRT, p: PartRT, point: Vec3, energy: number, radius: number, src: string | undefined, res: HitResult, reachAt?: (wp: Vec3, p: PartRT) => number): number | null => {
    if (isLost(p)) return null
    // a part embedded in its host takes no wave while the host stands round it: the wall is what the blast meets, and only a hole of it lets the blast to the pipe
    if (p.embedded === true && p.st.exposed !== true) return null
    const { c, q } = partXf(o, p)
    const objectRotation = o.st.rotation, partQuat = p.q
    const lp = toLocal(c, q, point)
    const dist = distanceToShape(p.spec.shape, lp)
    if (dist >= radius) return null
    const sp = surfacePoint(p.spec.shape, lp)
    const wp = toWorld(c, q, sp.point)
    const reach = reachAt ? reachAt(wp, p) : 1
    const mat = p.mat
    const side = Math.hypot(lp[0], lp[1], lp[2])
    const toward: Vec3 = side > 1e-6 ? [lp[0] / side, lp[1] / side, lp[2] / side] : [0, 1, 0]
    // a solid part whose box holds less material than the box (a sloped rafter or a roof bay given as the box of its slope, a lattice) shows the wave only its solid
    // share of that box: a 181 kg rafter in a 0.08 x 3.18 x 5.7 m box is 0.36 m3 of wood in 1.45 m3, a quarter of the 18 m2 the box shows. A shell (a part with a
    // `thickness`: a tin, a pane, a tank) is hollow on purpose and shows its whole face
    const solid = p.spec.thickness === undefined ? Math.min(1, p.st.mass / Math.max(mat.density * partVolume(p.spec.shape), 1e-9)) : 1
    const wave = waveWork({ tnt: energy * blastTntPerJoule, distance: dist, reach, area: projectedArea(p.spec.shape, toward) * solid, mass: p.st.mass, thickness: p.thickness })
    let Ein = wave.energy + wave.shock
    // the share of the part the wave breaks: its work over the work the part's strength takes to fail (`failureWork`); a material with no strength data takes it at DMG_PER_J
    let share: number | undefined
    // a part tagged `structure` with the role `none` (a tile, a baseboard) is no member of the frame: it fails as a plate like any other; a pane of glass laid
    // in units (a curtain wall: the units are the size of its shards) is one plate of glass to the wave, not courses of masonry. A thin lining bonded flat onto solid
    // masonry bears against its backing instead of flexing across an empty span.
    if (mat.failureMPa !== undefined && wave.loaded > 0 && (!p.spec.units || mat.tags?.includes('glass') === true) && !p.spec.reinforcement && !(p.spec.structure && p.spec.structure.role !== 'none') && !p.bend && !isBackedMasonryLining(o, p)) {
      const sorted = [...p.dims].sort((a, b) => a - b)
      // a free stick at least four times as long as it is wide spans its length; a plate (or anything held along its length) its short side
      const isBeam = !p.anchored && (sorted[2] ?? 0) >= 4 * Math.max(sorted[1] ?? 0, 1e-6)
      const fail = failureWork({ failureMPa: mat.failureMPa, ductility: mat.ductility, isGlass: mat.tags?.includes('glass') === true, isBeam, thickness: isBeam ? Math.max(p.thickness, sorted[0] ?? 0) : p.thickness, span: (isBeam ? sorted[2] : sorted[1]) ?? p.thickness, loaded: wave.loaded, elasticGPa: mat.failureGPa })
      share = wave.pressure < fail.pressure ? 0 : Math.min(1, wave.energy / fail.work)
      if (share === 0) Ein = wave.shock
      else if (share === 1) Ein = Math.max(Ein, p.st.maxHp / DMG_PER_J)
    }
    const wn = rotateVec(q, sp.normal)
    if (!res.part) {
      res.part = p.spec.id
      res.point = wp
    }
    if (Ein > 20) {
      if (mat.ductility >= 0.5) addDent(o, p, wp, wn, clamp(0.05 + Math.sqrt(Ein) * 0.002, 0.05, 0.4), clamp(0.004 + Ein * 0.00002, 0.004, 0.08), src)
      else if (mat.ductility < 0.3 && Ein > 60) addCrack(o, p, wp, wn, clamp(0.05 + Ein * 0.0005, 0.05, 1), src)
      debris(o, p, mat.hitDebris, wp, wn, clamp(Math.round(Ein / 80) + 1, 1, 12), clamp(Math.sqrt(Ein) / 4, 2, 15), src)
    }
    const th = mat.thermal
    // the heat is the fireball's (`blastFireball`): the dose on the face of the part over the life of the fireball, if the fireball sees it; a part that takes the
    // dose its material needs to light catches fire, one that takes less is warmed by that share of the way to its ignition temperature
    if (th.ignitionC !== undefined && p.st.fuel > 0 && !p.st.burning) {
      const needed = ignitionDose(th.ignitionC, ambient)
      const dose = fireballDose(blastFireball, dist) * reach
      if (dose >= needed * MIN_HEAT_SHARE && seesFireball(point, o, p, wp)) {
        const share = Math.min(1, dose / needed)
        p.st.temperature = Math.max(p.st.temperature, ambient + (th.ignitionC + 1 - ambient) * share)
        o.active = true
        if (share >= 1) checkIgnite(o, p, src)
      }
    }
    // a blast loosens a long joint (the mortar bed of a wall) over the stretch it breaks, not all along it, and of a part longer than that stretch only the joints within
    // it: a grenade at a pillar's foot does not shake loose the baseboards and the paving at the other end of the wall, nor one by the middle of a rafter its bolts at the
    // eave and the ridge or the tiles it carries a few metres up the slope. A part no longer than the stretch moves whole under the wave (a cushion off its sofa)
    const stretch = 2 * BREACH_BLAST_REACH * Math.cbrt(Math.max(0, energy) / 1000)
    const longest = Math.max(p.dims[0], p.dims[1], p.dims[2])
    const jointReachRadius = longest > stretch ? stretch : Math.max(stretch, dist + longest)
    wearJoints(o, p, Ein * 0.5, undefined, 0, src, false, stretch, { point, reach: jointReachRadius })
    if (!o.hasStructure && !p.spec.units && !p.spec.reinforcement && mat.tags?.includes('masonry') && wave.loaded > 0) {
      wearMasonryMortarByBlast(o, p, wave.pressure, wave.loaded, point, jointReachRadius, src)
    }
    const amount = (share !== undefined ? share * p.st.maxHp + wave.shock * DMG_PER_J : Ein * DMG_PER_J) * (mat.damageScale?.explosive ?? 1)
    if (blastFrontSpeed > 0 && dist > 0 && mat.tags?.includes('glass')) {
      frontQueue.push({ o, p, due: time + dist / blastFrontSpeed, amount, fragEnergy: Ein * 0.3, point, ...(src !== undefined ? { src } : {}) })
      return reach
    }
    // `q` still holds when nothing moved the object or the part since it was read; otherwise the pose is measured again
    if (Ein > 20 && p.layers.length > 0) spallOuter(o, p, wp, o.st.rotation === objectRotation && p.q === partQuat ? faceOfNormal(p.layers, p.thin, rotateVec(quat.conjugate(q), wn)) : faceOf(o, p, wn), wn, clamp(0.05 + Math.sqrt(Ein) * 0.002, 0.05, 0.4), src)
    const breachReach = BREACH_BLAST_REACH * Math.cbrt(Math.max(0, energy) / 1000)
    // the opening this blast makes in a reinforced part, by whatever path (the hit points it takes, the breach it adds), tears the steel as near as the charge is
    const tear: BlastTear = { charge: point, dist, breachReach }
    blastTear = tear
    try {
      // a reinforced member (a pillar, a beam) is never blown away whole: its stirrups confine the core and its bars hold it, so a blast keeps its floor of hit
      // points and takes the concrete out only where it reaches (a charge at contact cuts a band a couple of sections tall, the bars and stirrups bared there)
      const caged = Boolean(p.spec.reinforcement && p.spec.units)
      // a reinforced wall out of the cut reach is not severed at one band either: it keeps its floor and loses the concrete the blast reaches
      const member = caged && (isMember(memberDims(p), p.spec.structure?.role) || dist > MEMBER_CUT_REACH * breachReach)
      // a plate held by its whole back (a tile on its wall) loses the pieces the blast reaches (`blastUnits`), not all of it: what the wave leaves of its hit points is the face it keeps
      const bonded = bondedPlate(o, p)
      const blastRips = !p.spec.explodes && !p.spec.contains && p.thickness <= SHEET_TEAR_MAX && mat.fracture === 'none' && mat.ductility >= 0.5 && (share === 1 || (share !== 0 && rips(p, wave.energy + wave.shock)))
      sheetRips = blastRips
      const dealt = bonded
        ? applyDamage(o, p, Math.min(amount, Math.max(0, p.st.hp - 1)), 'explosive', null, null, Ein * 0.3, 40, src)
        : member
        ? applyDamage(o, p, Math.min(amount, Math.max(0, p.st.hp - p.st.maxHp * FAR_MEMBER_HP_FLOOR)), 'explosive', null, null, Ein * 0.3, 40, src)
        : applyDamage(o, p, blastRips ? Math.max(amount, p.st.hp + 1) : amount, 'explosive', point, null, Ein * 0.3, 40, src)
      res.damage += dealt
      if (p.bend && flexure.enabled) bendByBlast(o, p, point, energy, radius, reach, src)
      // laid units (brick, block in their mortar) come out by the unit; a cast part (its units are of its own material) opens as one breach
      if (p.spec.units && p.spec.units.mortar !== p.spec.material) {
        blastPanel(o, p, point, energy, src)
        if (!isLost(p)) blastUnits(o, p, wp, energy, dist, src, point)
      }
      // the blast takes the concrete it reaches out of a member block by block; the bars show there and the cage holds the member to what it rests on
      else if (member || bonded) {
        // a member cast in blocks round its cage (`wornLocally`) is crushed by the law of a blow (`crushMember`) from the point of its face nearest the charge, the
        // nearest blocks first, with the work the wave does on that face (`WaveWork.shock` of game-contracts: an engineering estimate, a few percent of the charge's
        // energy falling off with the scaled distance, over the share of the sphere the member takes; no measured source); its far face spalls, or the section is
        // breached, by the thresholds of UFC 3-340-02 §4-55 (`concreteSpall`). `blastUnits` emptied every layer behind a disc of fixed reach on the plane of its thin
        // axis, the far face as much as the near one. A hollow member (a spun pole, `ringOf`) is a shell a few centimetres thick that every charge of the kit breaches
        // in contact (UFC 3-340-02 Eq. 4-179: 45 g of TNT on C25 breaches up to 7 cm, an M67 12 cm), and once its near wall is open the products blow the far wall from
        // inside the void: it opens as a breach (`blastUnits`). The share of a thin wall a breach takes is not crushed by Kick's law, and this model has no other for it yet
        if (wornLocally(p) && !ringOf(p)) {
          if (!p.st.stripped) {
            // a charge gone off inside its box (in the hole earlier blasts or rounds broke out of it) crushes from where it is, not from the face of the box nearest it
            const from = dist > 0 ? wp : point
            const away = awayFromCharge(o, p, point)
            crushMember(o, p, from, wave.shock, away, src, BLAST_DRIVE)
            // the wave goes on through the member and comes back off its far faces as tension: whether a far face spalls, or the section is breached through, is the
            // threshold of UFC 3-340-02 §4-55 (`concreteSpall`) for the slab of the member that way, as thick as the member is across it. A charge square on a face
            // loads the one slab behind it; one at a corner the two either side of it, each with the share of the work its face takes (the square of the cosine)
            const fc = p.mat.strength?.compressiveMPa
            const across = toLocal([0, 0, 0], partXf(o, p).q, away)
            const tnt = energy * blastTntPerJoule
            for (const facing of [0, 1, 2]) {
              const share = across[facing]! * across[facing]!
              if (fc === undefined || share < 1e-6 || p.st.stripped || isLost(p)) continue
              const depth = p.dims[facing]!
              const limit = concreteSpall({ tnt, standoff: dist, compressiveMPa: fc })
              if (depth > limit.spall) continue
              const breached = depth <= limit.breach
              // the tension spreads from the crater through the slab about as wide as the slab is deep: what it breaks is within that of the point of the far face
              // across from the charge. Breached, the crushing from the far face meets the crater through the section with the work the crater took; spalled, only
              // the blocks of the far face there go (the scab), crushed from it outward with a share of that work that grows from nothing at the spall threshold to
              // all of it at the breach threshold (an assumption: the UFC gives the thresholds, not the size of the scab; McVay 1988, not read, measures them)
              const side = Math.sign(across[facing]!)
              const backLocal = toLocal(p.pos, p.q, objLocal(o, from))
              backLocal[facing] = (side * depth) / 2
              const reached = (cell: UnitCell): boolean => Math.hypot(...[0, 1, 2].map((k) => Math.max(0, Math.abs(backLocal[k]! - cell.center[k]!) - cell.size[k]! / 2))) <= depth
              const onFarFace = (cell: UnitCell): boolean => reached(cell) && side * cell.center[facing]! + cell.size[facing]! / 2 >= depth / 2 - 1e-6
              const back = toWorld(o.st.position, o.st.rotation, toWorld(p.pos, p.q, backLocal))
              const work = breached ? 1 : (limit.spall - depth) / Math.max(limit.spall - limit.breach, 1e-9)
              crushMember(o, p, back, wave.shock * share * work, away, src, BLAST_DRIVE, breached ? reached : onFarFace)
            }
          }
        } else blastUnits(o, p, wp, energy, dist, src, point)
        if (member) cutBarsByCharge(o, p, point, energy * blastTntPerJoule, src)
      }
      else if (dist <= breachReach) {
        addBreach(o, p, wp, breachAreaOf(p, dealt, true), Ein, null, src)
        tearSteel(o, p, tear, src)
      }
    } finally {
      sheetRips = false
      blastTear = undefined
    }
    return reach
  }

  /**
   * Tears the steel of `p`'s opening as a charge `dist` from it does (`st.torn`), and whether it tore any. A charge within `MEMBER_CUT_REACH` of the breach reach
   * (as it cuts a reinforced wall through) tears the bars: the closer, the more of the opening's bars go, all of them at contact. Further off they stand across the hole, bared.
   */
  const tornBy = (o: ObjRT, p: PartRT, tear: BlastTear): boolean => {
    const op = p.st.opening
    if (!op || p.st.torn || !p.spec.reinforcement) return false
    const cutReach = MEMBER_CUT_REACH * tear.breachReach
    if (!(tear.dist < cutReach)) return false
    const radius = op.radius * (1 - tear.dist / cutReach)
    if (radius < p.spec.reinforcement.spacing / 2) return false
    const local = toLocal(p.pos, p.q, objLocal(o, tear.charge))
    p.st.torn = { center: op.center, radius, side: local[p.thin] < 0 ? 1 : -1 }
    return true
  }
  /** A charge tears the steel of an opening it did not make (a second blast at a hole): what the steel held there drops. */
  const tearSteel = (o: ObjRT, p: PartRT, tear: BlastTear, src?: string): void => {
    if (!tornBy(o, p, tear)) return
    markHostedDirty(o, p.spec.id)
    exposeRebar(o, p, src)
    releaseOverOpening(o, p, src)
  }

  /**
   * Metres a bar of `diameter` bared `bare` metres between the concrete either side is left bowed by a blast's reflected impulse `impulse` (Pa·s) on it: the impulse on
   * its face (`impulse·d` a metre) sets it moving at V₀ = 4·i/(ρ·π·d), and a beam clamped at both ends, rigid-plastic, takes that up bending and stretching to a lasting
   * deflection W = H·(√(1 + 3λ/4) − 1)/2, λ = m·V₀²·L²/(M₀·H), L half the span, H its depth, m its mass a metre and M₀ its plastic moment (N. Jones, Structural Impact,
   * Cambridge 1989, ch. 7: the fully clamped beam under a uniform impulsive velocity, membrane forces taken in). For a round bar m = ρπd²/4, M₀ = σ₀d³/6 and H = d, so
   * λ = (3π/2)·ρ·V₀²·L²/(σ₀·d²). The rigid-plastic answer holds only when the blow brings far more energy than the bar stores springing back (Jones, ch. 1 and 3: the
   * energy ratio E_r = K/U_e above about 3, U_e = σ₀²/(2E) a cubic metre); short of it the bar mostly springs back straight and keeps no bow. A 10 mm bar bared 1 m a span
   * off a 0.76 kg charge (V₀ ≈ 44 m/s, E_r ≈ 12) bows some 8 cm.
   */
  const barBowOf = (impulse: number, bare: number, diameter: number, fy: number, elastic: number, density: number): number => {
    if (!(impulse > 0) || bare <= 0) return 0
    const speed = (4 * impulse) / (density * Math.PI * diameter)
    // kinetic energy of the bar over what it stores elastic at yield, both a cubic metre: ½ρV₀² against σ₀²/(2E)
    if ((density * speed * speed * elastic) / (fy * fy) < BAR_BOW_ENERGY_RATIO) return 0
    const lambda = (1.5 * Math.PI * density * speed * speed * (bare / 2) ** 2) / (fy * diameter * diameter)
    return (diameter * (Math.sqrt(1 + (3 * lambda) / 4) - 1)) / 2
  }

  /**
   * A charge cuts the bars of a member it holds explosive enough for: at contact by FM 5-250 (steel cutting, mild steel: P = 3/8 A pounds of TNT, A the bar's section in
   * square inches, 21 g for a 10 mm bar). Further off (the manual gives contact only; this is the game's reach) it takes more as the cube of the distance, the scaled
   * distance of a blast: it cuts each bar whose axis passes within `r·∛(m/P)` of it, `r` the radius of its own sphere of TNT. A 0.76 kg charge set on a pole cuts the
   * bars within 16 cm of it, those of the face it is on; a 45 g grenade reaches 2.5 cm, short of the bars under the cover, and its case pieces cut them (`severBars`). A bar it
   * reaches bared and does not cut it bows (`barBow`). What stood on the cut leans on the bars left (`reyield`), or drops with none left (`dropAboveCut`).
   */
  const cutBarsByCharge = (o: ObjRT, p: PartRT, charge: Vec3, tnt: number, src?: string): void => {
    const r = p.spec.reinforcement
    if (!r || isLost(p) || p.st.stripped || !(tnt > 0)) return
    const perBar = STEEL_CUT_TNT_KG_PER_IN2 * Math.PI * (r.diameter / INCH / 2) ** 2
    const reach = Math.cbrt((3 * tnt) / (4 * Math.PI * TNT_DENSITY)) * Math.cbrt(tnt / perBar)
    const at = toLocal(p.pos, p.q, objLocal(o, charge))
    const cut = (p.rt.severedBars ??= [])
    let severed = 0
    let bowed = 0
    let curled = 0
    const steel = materials.get(r.material)
    const fy = rebarYield(r)
    const density = steel?.density ?? STEEL_DENSITY
    const elastic = (steel?.bending?.elasticGPa ?? STEEL_ELASTIC_GPA) * 1e9
    const across = hingeJoints(o, hingeHolder(o, p))
    barsOf(p, r.spacing).forEach(([a, b], i) => {
      if (cut.includes(i)) return
      const ab = vec.sub(b, a)
      const s = clamp(vec.dot(vec.sub(at, a), ab) / Math.max(1e-9, vec.dot(ab, ab)), 0, 1)
      const near = vec.madd(a, ab, s)
      const distance = vec.distance(at, near)
      if (distance > reach) {
        // a bar a cut already parted is free at that end: the blast bends its free stretch as a cantilever (`curlTurn`), not as a beam clamped at both ends
        const free = freeEnds(o, p, a)
        if (free.length > 0) {
          for (const end of free) {
            const turn = curlTurn(p, a, end.sign, end.grip, end.length, at, tnt)
            if (vec.length(turn) > 0) (p.rt.barCurl ??= []).push({ line: a, toMouth: alongAt(alongOf(p), end.sign), turn })
          }
          curled++
          return
        }
        const span = bareAcross(o, p, a, across)
        const bow = barBowOf(blastImpulse(tnt, distance, flexure), span, r.diameter, fy, elastic, density)
        if (bow <= 0) return
        // the stretch bowed is the bare span about the point of the bar nearest the charge, pushed away from it across the bar (object frame)
        // kept where the part was cast (`restOf`): the pieces a cut parts share the list, wherever the host has moved them since
        const rest = restOf(p)
        const axis = rotateVec(rest.q, vec.normalize(ab))
        const off = rotateVec(rest.q, vec.sub(near, at))
        const push = vec.madd(off, axis, -vec.dot(off, axis))
        const side = vec.length(push)
        if (side < 1e-9) return
        ;(p.rt.barBow ??= []).push({ base: vec.add(rest.pos, rotateVec(rest.q, near)), axis, push: vec.scale(push, 1 / side), span, bow })
        bowed++
        return
      }
      cut.push(i)
      severed++
    })
    if (severed > 0) markDamaged(p)
    // the bars were shown as the blast bared them (`blastUnits`), before it bowed them: shown again, bent (CLAUDE.md §17), in every piece of the cage a cut parted
    // (`partAtCut`: one list of bows for them all), a bowed stretch running on past the end of `p` into the next
    if (severed > 0 || bowed > 0 || curled > 0) for (const q of o.parts) if (q === p || (bowed > 0 && q.rt.barBow === p.rt.barBow && !isLost(q))) exposeRebar(o, q, src)
    // the blast bared the bars further too: what they hold is measured again, on the side that holds the hinge (the bars are one set across a cut, `partAtCut`)
    const hinged = hingeHolder(o, p)
    const hinge = hinged.rt.hinges?.[0]
    if (!hinge) return
    const moment = barsMoment(o, hinged)
    if (moment === hinge.moment) return
    reyield(o, hinged, moment, src)
    if (moment <= 0) dropAboveCut(o, hinged, charge, src)
  }

  /** The charge whose blast is opening a part now (`blastPart`): the opening it makes tears the steel as near as it is. */
  let blastTear: BlastTear | undefined
  /** Kilograms of TNT per joule of the blast being resolved: the charge's own, or the arsenal's scale. */
  let blastTntPerJoule = TNT_PER_JOULE
  /** The blast running now was told its charge: its impl hits say so (`Hit.hasCharge`). */
  let blastHasCharge = false
  /** The fireball of the blast being resolved: the charge's, or the fuel's when the blast burns one. */
  let blastFireball: Fireball = chargeFireball(0)

  /** Kilograms of fuel a bursting part throws into its fireball: the flammable fluid it still holds (LPG 0.51 kg/L, petrol 0.75 kg/L). */
  const burstFuel = (p: PartRT): number => {
    const c = p.spec.contains
    if (!c || !FLAMMABLE_FLUIDS.includes(c.fluid)) return 0
    return Math.max(0, p.st.liters ?? c.liters) * (c.fluid === 'gas' ? LPG_KG_PER_L : PETROL_KG_PER_L)
  }

  /**
   * Whether the straight line from the centre of the fireball to the point `wp` of the part crosses nothing else: radiant heat does not go through a wall, and the hot
   * gases are held by it too (their flow round a wall is not modelled, so a part behind one stays cool even inside the fireball).
   */
  const seesFireball = (point: Vec3, o: ObjRT, p: PartRT, wp: Vec3): boolean => {
    const L = vec.distance(point, wp)
    if (L < 0.03) return true
    const hit = raycastInternal(point, vec.sub(wp, point), L - 0.02)
    return !hit || (hit.object === o.id && hit.part === p.spec.id)
  }

  const blastProbe = { partsTested: 0, partsNear: 0 }

  /** Broad phase: the blast centre in object space against each part's bounding sphere, so a part out of reach costs three subtractions and no allocation. */
  const blastCandidates = (o: ObjRT, point: Vec3, radius: number): PartRT[] => {
    const local = toLocal(o.st.position, o.st.rotation, point)
    const near: PartRT[] = []
    for (const p of o.parts) {
      const reach = radius + p.bound
      const dx = local[0] - p.pos[0]
      const dy = local[1] - p.pos[1]
      const dz = local[2] - p.pos[2]
      if (dx * dx + dy * dy + dz * dz >= reach * reach) continue
      // a footing or a ground beam is in the soil: the air blast reaches it only from a charge against it
      if (p.spec.anchored && p.spec.structure?.role === 'foundation' && distToPart(o, p, point) > BURIED_BLAST_REACH) continue
      near.push(p)
    }
    blastProbe.partsTested += o.parts.length
    blastProbe.partsNear += near.length
    return near
  }

  const blastObject = (o: ObjRT, point: Vec3, energy: number, radius: number, src?: string): HitResult => {
    const start = cur.length
    const res: HitResult = { object: o.id, damage: 0, penetrated: false, exitEnergy: 0, events: [] }
    for (const p of blastCandidates(o, point, radius)) blastPart(o, p, point, energy, radius, src, res)
    res.events = cur.slice(start)
    return res
  }

  // -------------------------------------------------------------------------------------------------------------------------------------------
  // Blast options: shelter, fragment hits, confinement (all off by default)
  // -------------------------------------------------------------------------------------------------------------------------------------------

  interface BlastCfg {
    shelter: Required<ShelterOptions> | null
    frag: Required<FragmentHitOptions> | null
    /** A number is the multiplier itself. */
    conf: Required<ConfinementOptions> | number | null
  }

  const blastCfg = (call?: BlastOptions): BlastCfg => {
    const pick = <K extends keyof BlastOptions>(key: K): BlastOptions[K] => (call && call[key] !== undefined ? call[key] : options.blast?.[key])
    const merge = <T extends object>(v: boolean | T | undefined, defaults: Required<T>): Required<T> | null => {
      if (!v) return null
      const out = { ...defaults }
      if (v !== true) for (const [key, value] of Object.entries(v)) if (value !== undefined) (out as Record<string, unknown>)[key] = value
      return out
    }
    const conf = pick('confinement')
    return {
      shelter: merge(pick('shelter'), SHELTER_DEFAULTS),
      frag: merge(pick('fragmentHits'), FRAGMENT_HIT_DEFAULTS),
      conf: typeof conf === 'number' ? (Number.isFinite(conf) ? Math.max(0, conf) : 1) : merge(conf, CONFINEMENT_DEFAULTS),
    }
  }

  /** Same directions in every blast of this world: a Fibonacci lattice turned by the world seed. */
  const confinementRays = new Map<number, Vec3[]>()
  const raysOf = (n: number): Vec3[] => {
    let rays = confinementRays.get(n)
    if (rays) return rays
    const r = createRng((options.seed ?? 1) ^ 0x5bd1e995)
    const off = r.next()
    const phi0 = r.next() * Math.PI * 2
    rays = []
    for (let i = 0; i < n; i++) {
      const y = 1 - (2 * (i + off)) / n
      const s = Math.sqrt(Math.max(0, 1 - y * y))
      const phi = phi0 + i * 2.399963229728653
      rays.push([Math.cos(phi) * s, y, Math.sin(phi) * s])
    }
    confinementRays.set(n, rays)
    return rays
  }

  /** Pressure multiplier of a blast at `point`: the host's number, or an estimate from rays that hit parts (never the ones that are lost or open). */
  const confinementOf = (conf: BlastCfg['conf'], point: Vec3, radius: number): number => {
    if (conf === null) return 1
    if (typeof conf === 'number') return conf
    let hits = 0
    let sum = 0
    for (const d of raysOf(Math.max(1, Math.round(conf.rays)))) {
      const h = raycastInternal(point, d, radius * conf.reach, undefined, true)
      if (h) {
        hits++
        sum += h.distance
      }
    }
    if (hits === 0) return 1
    const closed = hits / Math.max(1, Math.round(conf.rays))
    const ratio = clamp(radius / Math.max(sum / hits, 1e-3), 0, 2)
    return Math.min(Math.max(1, conf.max), 1 + conf.gain * closed ** conf.power * ratio)
  }

  const FLAG_LOST = 1
  const FLAG_OPEN = 2

  /**
   * The legacy blast (no shelter, fragment hits or confinement): every part of every object, then every impl, each at full strength. As steps: a `'part'` after each part
   * of an object (`blastObject`, cut) and after each impl it reached.
   */
  function* blastPlainSteps(point: Vec3, energy: number, radius: number, src?: string, lethal?: number): Generator<'part', HitResult[]> {
    const out: HitResult[] = []
    for (const o of [...objects.values()]) {
      if (vec.distance(toWorld(o.st.position, o.st.rotation, o.bc), point) - o.br >= radius) continue
      const start = cur.length
      const r: HitResult = { object: o.id, damage: 0, penetrated: false, exitEnergy: 0, events: [] }
      for (const p of blastCandidates(o, point, radius)) {
        blastPart(o, p, point, energy, radius, src, r)
        yield 'part'
      }
      r.events = cur.slice(start)
      if (r.part) out.push(r)
    }
    for (const im of [...impls.values()]) {
      if (!implInRange(im, point, radius)) continue
      out.push(implHit(im, { type: 'explosive', point, energy, radius, fireball: blastFireball, tnt: energy * blastTntPerJoule, ...(blastHasCharge ? { hasCharge: true as const } : {}), ...(lethal !== undefined ? { lethalRadius: lethal } : {}), ...(src !== undefined ? { source: src } : {}) }))
      yield 'part'
    }
    return out
  }

  const implParts = (im: ImplRT) =>
    im.impl.describe().parts.map((ps) => {
      const ov = im.poses.get(ps.id)
      return { ps, c: toWorld(im.position, im.rotation, ov?.pos ?? ps.position), q: quat.mul(im.rotation, ov?.q ?? quatFromEuler(...(ps.rotation ?? [0, 0, 0]))) }
    })

  const implInRange = (im: ImplRT, point: Vec3, radius: number): boolean => {
    for (const ps of im.impl.describe().parts) {
      const ov = im.poses.get(ps.id)
      const c = toWorld(im.position, im.rotation, ov?.pos ?? ps.position)
      const q = quat.mul(im.rotation, ov?.q ?? quatFromEuler(...(ps.rotation ?? [0, 0, 0])))
      if (distanceToShape(ps.shape, toLocal(c, q, point)) < radius) return true
    }
    return false
  }

  /**
   * A blast with shelter, fragment hits or confinement. Parts are served from the nearest to the farthest, so a wall takes the blast (and may break) before what is
   * behind it. As steps: a `'part'` after each part (or impl) it reached; what comes after the last part (thrown fragments, reports, the `blast` event) ends the last step.
   */
  function* blastSceneSteps(point: Vec3, energy: number, radius: number, src: string | undefined, cfg: BlastCfg, only?: ObjRT | ImplRT, lethal?: number): Generator<'part', HitResult[]> {
    const mult = confinementOf(cfg.conf, point, radius)
    const E = energy * mult
    const shelter = cfg.shelter
    const flags = new Map<PartRT, number>()
    const inRange: ObjRT[] = []
    for (const o of objects.values()) {
      if (vec.distance(toWorld(o.st.position, o.st.rotation, o.bc), point) - o.br >= radius) continue
      inRange.push(o)
      if (shelter) for (const p of o.parts) flags.set(p, (isLost(p) ? FLAG_LOST : 0) | (p.st.opening || p.st.stripped ? FLAG_OPEN : 0))
    }
    // what each blocker stands in front of, to aim its fragments
    const shields = new Map<PartRT, Vec3[]>()
    /** Share of the blast that gets to `tp` (world) through everything between it and the centre; `self` never blocks. */
    const reachAt = (tp: Vec3, self: PartRT | null): number => {
      if (!shelter) return 1
      const L = vec.distance(point, tp)
      if (L < 1e-4) return 1
      const d = vec.scale(vec.sub(tp, point), 1 / L)
      let t = 1
      for (const o of inRange) {
        if (raySphereMiss(point, d, toWorld(o.st.position, o.st.rotation, o.bc), o.br, L)) continue
        for (const p of o.parts) {
          if (p === self) continue
          const was = flags.get(p) ?? 0
          if (was & FLAG_LOST) continue
          const r = rayPart(o, p, point, d)
          if (!r) continue
          const t0 = Math.max(r.t0, 0)
          const path = Math.min(r.t1, L) - t0
          if (path < shelter.minPath) continue
          const mid = vec.madd(point, d, t0 + path / 2)
          const opening = p.st.opening && insideOpening(o, p, objLocal(o, mid))
          if (opening && was & FLAG_OPEN) continue
          if (p.st.stripped && was & FLAG_OPEN) continue
          const resistance = p.mat.hpPerKg * p.mat.density * path * (p.mat.damageScale?.shelter ?? 1)
          let ti = Math.exp(-resistance / shelter.k)
          // destroyed or breached by this same blast: part of what it held back goes through
          if (isLost(p) || opening || (p.st.stripped && !(was & FLAG_OPEN))) ti += (1 - ti) * shelter.brokenTransmission
          t *= ti
          if (cfg.frag) {
            let list = shields.get(p)
            if (!list) shields.set(p, (list = []))
            list.push(tp)
          }
        }
      }
      return t
    }

    interface Item { dist: number; order: number; o?: ObjRT; p?: PartRT; im?: ImplRT }
    const items: Item[] = []
    let order = 0
    for (const o of inRange) {
      if (only && only !== o) continue
      for (const p of blastCandidates(o, point, radius)) {
        if (isLost(p)) continue
        const dist = distToPart(o, p, point)
        if (dist < radius) items.push({ dist, order: order++, o, p })
      }
    }
    for (const im of impls.values()) {
      if (only && only !== im) continue
      let dist = Infinity
      for (const { ps, c, q } of implParts(im)) dist = Math.min(dist, distanceToShape(ps.shape, toLocal(c, q, point)))
      if (dist < radius) items.push({ dist, order: order++, im })
    }
    items.sort((a, b) => a.dist - b.dist || a.order - b.order)

    const results = new Map<ObjRT | ImplRT, HitResult>()
    const reports = new Map<ObjRT | ImplRT, BlastReport>()
    const report = (key: ObjRT | ImplRT): BlastReport => {
      let r = reports.get(key)
      if (!r) reports.set(key, (r = { shelter: 0, confinement: mult, fragmentHits: 0 }))
      return r
    }
    const thrown: Array<{ frag: Fragment; object: string; part: PartRT | null }> = []
    const sweep = (from: number) => {
      if (!cfg.frag) return
      for (let i = from; i < cur.length; i++) {
        const e = cur[i]!
        if (e.type !== 'fracture' && e.type !== 'stage') continue
        for (const frag of e.fragments ?? []) thrown.push({ frag, object: e.object, part: objects.get(e.object)?.byId.get(e.part) ?? null })
      }
    }

    for (const it of items) {
      if (it.o && it.p) {
        const o = it.o
        let res = results.get(o)
        if (!res) results.set(o, (res = { object: o.id, damage: 0, penetrated: false, exitEnergy: 0, events: [] }))
        const start = cur.length
        const k = blastPart(o, it.p, point, E, radius, src, res, shelter ? reachAt : undefined)
        res.events.push(...cur.slice(start))
        sweep(start)
        if (k !== null) {
          const rep = report(o)
          rep.shelter = Math.max(rep.shelter, k)
          if (shelter) (rep.parts ??= {})[it.p.spec.id] = k
        }
      } else if (it.im) {
        const im = it.im
        // the impl takes one hit: the share of the blast that gets to its parts, weighted by how hard the blast hits each
        let num = 0
        let den = 0
        for (const { ps, c, q } of implParts(im)) {
          const lp = toLocal(c, q, point)
          const dist = distanceToShape(ps.shape, lp)
          if (dist >= radius) continue
          const f = (1 - dist / radius) ** 2
          const sp = surfacePoint(ps.shape, lp)
          num += f * reachAt(toWorld(c, q, sp.point), null)
          den += f
        }
        const k = den > 0 ? num / den : 1
        const res = implHit(im, { type: 'explosive', point, energy: E * k, radius, fireball: blastFireball, tnt: energy * blastTntPerJoule * k, ...(blastHasCharge ? { hasCharge: true as const } : {}), ...(lethal !== undefined ? { lethalRadius: lethal } : {}), ...(shelter ? { shelter: k } : {}), ...(src !== undefined ? { source: src } : {}) })
        results.set(im, res)
        report(im).shelter = k
      }
      yield 'part'
    }

    if (cfg.frag && thrown.length > 0) {
      const g = cfg.frag
      const energyOf = (f: Fragment) => 0.5 * f.mass * (f.velocity[0] ** 2 + f.velocity[1] ** 2 + f.velocity[2] ** 2)
      const list = thrown
        .map((t, i) => ({ ...t, i, e: energyOf(t.frag) }))
        .sort((a, b) => b.e - a.e || a.i - b.i)
        .slice(0, Math.max(0, Math.floor(g.max)))
      list.forEach((t, i) => throwFragment(t.frag, t.object, t.part, g, point, i, src, shields, results, reports, mult))
    }

    const out: HitResult[] = []
    const reportShelter = (key: ObjRT | ImplRT, res: HitResult) => {
      res.blast = reports.get(key) ?? { shelter: 1, confinement: mult, fragmentHits: 0 }
    }
    const summary: Array<{ object: string; part?: string; factor: number }> = []
    let fragmentHits = 0
    for (const o of objects.values()) {
      const r = results.get(o)
      if (!r?.part) continue
      reportShelter(o, r)
      out.push(r)
      for (const [part, factor] of Object.entries(r.blast?.parts ?? {})) summary.push({ object: o.id, part, factor })
      fragmentHits += r.blast?.fragmentHits ?? 0
    }
    for (const im of impls.values()) {
      const r = results.get(im)
      if (!r) continue
      reportShelter(im, r)
      out.push(r)
      if (shelter) summary.push({ object: im.impl.id, factor: r.blast?.shelter ?? 1 })
      fragmentHits += r.blast?.fragmentHits ?? 0
    }
    emit({ type: 'blast', object: '', time, ...(src !== undefined ? { source: src } : {}), point, energy: E, radius, confinement: mult, shelter: summary, fragmentHits })
    return out
  }

  /** Integer seed from numbers: a fragment's flight depends only on the blast and on the fragment, not on what the world did before. */
  const seedOf = (...nums: number[]): number => {
    let h = 2166136261
    for (const n of nums) {
      h = Math.imul(h ^ (Math.round(n * 1000) | 0), 16777619)
      h ^= h >>> 15
    }
    return h | 0
  }

  /**
   * The stream a wood part plans its break on: read off the world's stream without drawing from it (so a save carries it), and mixed with the object,
   * the part and where it was hit.
   */
  const splitStream = (objectId: string, partId: string, hit: Vec3): (() => number) => {
    const codes = Array.from(`${objectId}|${partId}`, (char) => char.charCodeAt(0) / 1000)
    const stream = createRng(seedOf(rng.state() / 1000, ...codes, hit[0], hit[1], hit[2]))
    return () => stream.next()
  }

  /** One fragment of a part the blast broke flies on: a low-energy hit on the first part or impl it reaches within its throw. */
  const throwFragment = (
    frag: Fragment, objectId: string, from: PartRT | null, g: Required<FragmentHitOptions>, centre: Vec3, index: number, src: string | undefined,
    shields: Map<PartRT, Vec3[]>, results: Map<ObjRT | ImplRT, HitResult>, reports: Map<ObjRT | ImplRT, BlastReport>, mult: number,
  ) => {
    const v = frag.velocity
    const speed = Math.hypot(v[0], v[1], v[2])
    const energy = g.energyFactor * 0.5 * frag.mass * speed * speed
    if (speed < 0.5 || energy < 1) return
    const r = createRng(seedOf(options.seed ?? 1, centre[0], centre[1], centre[2], index, frag.center[0], frag.center[1], frag.center[2]))
    let dir = vec.scale(v, 1 / speed)
    // a fragment of a blocker whose flight points at a target behind it goes for that target
    const behind = from ? shields.get(from) : undefined
    if (behind) {
      let best = Math.cos((g.aim * Math.PI) / 180)
      for (const tp of behind) {
        const to = vec.sub(tp, frag.center)
        const len = vec.length(to)
        if (len < 1e-4) continue
        const cos = vec.dot(dir, to) / len
        if (cos >= best) {
          best = cos
          dir = vec.scale(to, 1 / len)
        }
      }
    }
    const spread = Math.tan((g.spread * Math.PI) / 180)
    dir = vec.normalize([dir[0] + (r.next() - 0.5) * 2 * spread, dir[1] + (r.next() - 0.5) * 2 * spread, dir[2] + (r.next() - 0.5) * 2 * spread], dir)
    const range = Math.min(g.range, speed * g.flightTime)
    const origin = vec.madd(frag.center, dir, 0.02)
    const rh = raycastInternal(origin, dir, range, from ? new Set([`${objectId}\0${from.spec.id}`]) : undefined)
    if (!rh) return
    const hit: Hit = {
      type: g.hitType, point: rh.point, direction: dir, energy, radius: 0.05, part: rh.part,
      ...(g.hitType === 'ballistic' ? { caliber: clamp(Math.max(...frag.size) * 1000, 3, 30), mass: frag.mass * 1000 } : {}),
      ...(src !== undefined ? { source: src } : {}),
    }
    emit({ type: 'fragment_hit', object: objectId, time, ...(src !== undefined ? { source: src } : {}), from: { object: objectId, part: frag.part }, target: { object: rh.object, part: rh.part }, point: rh.point, direction: dir, energy, mass: frag.mass, speed })
    const im = impls.get(rh.object)
    const o = im ? undefined : objects.get(rh.object)
    const key = im ?? o
    if (!key) return
    const res = im ? implHit(im, hit) : doHit(o!, hit, o!.byId.get(rh.part))
    const have = results.get(key)
    if (have) {
      have.damage += res.damage
      have.events.push(...res.events)
      if (!have.part) have.part = res.part
      if (res.penetrated) have.penetrated = true
    } else results.set(key, { ...res, events: [...res.events] })
    let rep = reports.get(key)
    if (!rep) reports.set(key, (rep = { shelter: 1, confinement: mult, fragmentHits: 0 }))
    rep.fragmentHits++
  }

  /** A piece of a case in the air: its speed falls as `exp(-drag d)` (`fragmentDrag`, 1/m), so its energy as `exp(-2 drag d)`; under `minEnergy` (J) it does nothing. */
  interface FragmentFlight {
    readonly drag: number
    readonly minEnergy: number
    /** kg */
    readonly mass: number
    /** Nose factor of the piece against concrete (`BlastCasing.noseFactor`). */
    readonly nose: number | undefined
    /**
     * How many pieces of the case this ray stands for (`throwCasing`, past its cap; 1 otherwise). It scales only what adds up over the whole part (`applyDamage`: hit
     * points and the energy of the pieces of a part that fails; the wear of its joints), never what happens where the ray lands (penetration, the exit, holes, cracks,
     * dents, craters, spalls, units, breaches, torn pieces, the sever band): four pieces are not one piece four times as hard.
     */
    readonly weight: number
  }

  /**
   * One projectile through the world: the first part it reaches, then what it keeps after going through, up to four parts. With `flight` (a piece of a case) every leg in the
   * air costs it `exp(-2 drag d)` of the energy it started the leg with, from the charge to the first part and from each exit to the next part (inside a part the part takes what
   * it takes, `exitEnergy`), and a leg reaches only as far as that leaves it `minEnergy`: past that the piece does nothing. A gun round keeps its muzzle energy and has no end.
   */
  const shootRay = (origin: Vec3, direction: Vec3, energy: number, caliber: number, source: string | undefined, extras: BallisticExtras, flight?: FragmentFlight, ignored?: ReadonlySet<string>): HitResult[] => {
    const results: HitResult[] = []
    const d = vec.normalize(direction)
    const ignore = new Set<string>(ignored)
    let org = origin
    let E = energy
    // the penetration a weapon gives is for the muzzle energy: past each part the round goes through less
    const scaledExtras = (left: number): BallisticExtras => (extras.penetration && left < energy ? { ...extras, penetration: Object.fromEntries(Object.entries(extras.penetration).map(([k, mm]) => [k, mm * (left / energy)])) } : extras)
    for (let i = 0; i < 4 && E > 0; i++) {
      // E exp(-2 k d) = minEnergy: the distance this leg can fly before the piece is too slow to do anything
      const reach = flight ? (E > flight.minEnergy ? Math.log(E / flight.minEnergy) / (2 * flight.drag) : 0) : Infinity
      if (!(reach > 0)) break
      const crossed: PassedCut[] = []
      const rh = raycastInternal(org, d, reach, ignore, false, true, {}, undefined, true, crossed)
      for (const c of crossed) if (!rh || c.t < rh.distance) severBars(c.o, c.p, org, d, caliber, source)
      if (!rh) break
      if (flight) E *= Math.exp(-2 * flight.drag * vec.distance(org, rh.point))
      const im = impls.get(rh.object)
      if (im) {
        const scaled = scaledExtras(E)
        const r = implHit(im, { type: 'ballistic', point: rh.point, part: rh.part, normal: rh.normal, direction: d, energy: E, caliber, ...scaled, ...(source !== undefined ? { source } : {}), ...(flight && flight.weight > 1 ? { pieces: flight.weight } : {}) })
        r.part = rh.part
        r.point = rh.point
        // the world already traced the drawn surface (surfaceRay): hand its normal back so the host never re-raycasts the body for the push
        r.normal = rh.normal
        // the part says what the round keeps (a sheet takes little, a block all of it); else half, as before
        const left = r.events.find((e) => e.type === 'hole' && (e as { energyLeft?: number }).energyLeft !== undefined) as { energyLeft?: number } | undefined
        r.exitEnergy = r.penetrated ? (left?.energyLeft ?? E * 0.5) : 0
        results.push(r)
        ignore.add(`${im.impl.id}\0${rh.part}`)
        if (!r.penetrated) break
        org = vec.madd(rh.point, d, Math.min(rh.pathLen, 0.05) + 0.001)
        E = r.exitEnergy
        continue
      }
      const o = getObj(rh.object)
      const p = getPart(o, rh.part)
      const start = cur.length
      const out = ballistic(o, p, rh.point, rh.normal, d, E, caliber, rh.pathLen, source, flight ? { ...scaledExtras(E), piece: flight } : scaledExtras(E))
      results.push({ object: o.id, part: p.spec.id, point: rh.point, damage: out.damage, penetrated: out.penetrated, exitEnergy: out.exitEnergy, events: cur.slice(start) })
      // a round through the near wall of a tube is in its bore: the far wall is the same part, still ahead of it
      const ring = out.exitPoint ? ringOf(p) : undefined
      if (!ring || offAxis(toLocal(p.pos, p.q, objLocal(o, out.exitPoint!))) > ring.inner + 1e-3) ignore.add(`${o.id}\0${p.spec.id}`)
      if (!out.penetrated || !out.exitPoint) break
      org = vec.madd(out.exitPoint, d, 0.001)
      E = out.exitEnergy
    }
    return results
  }

  /** A fragment target: a part's bounding sphere seen from the charge; a registered body's box part is also tested as its box (`box`). */
  interface FragmentTarget {
    readonly centre: Vec3
    readonly radius: number
    readonly distance: number
    /** A box part of a registered body: the charge in the box's frame, the inverse of its rotation and its half size. */
    readonly box?: { readonly origin: Vec3; readonly inverse: Quat; readonly half: Vec3 }
  }

  /** The parts of one object or registered body as fragment targets, behind the sphere round all of them: a piece is tested against the parts only when it meets that sphere. */
  interface FragmentGroup extends FragmentTarget {
    /** A registered body's (`world.register`: a vehicle). */
    readonly body: boolean
    /** The parts as targets; an object's are listed the first time a piece meets its sphere, so the objects no piece meets cost one sphere test each. */
    parts: FragmentTarget[] | undefined
    readonly object?: ObjRT
  }

  /** The line from `point` along the unit `d` meets the sphere of `t` (or starts inside it), and the sphere is within `range`. */
  const lineMeetsSphere = (t: FragmentTarget, point: Vec3, d: Vec3, range: number): boolean => {
    if (t.distance - t.radius >= range) return false
    if (t.distance <= t.radius) return true
    const along = (t.centre[0] - point[0]) * d[0] + (t.centre[1] - point[1]) * d[1] + (t.centre[2] - point[2]) * d[2]
    return along > 0 && t.distance * t.distance - along * along <= t.radius * t.radius
  }

  const boxDirection: Vec3 = [0, 0, 0]
  /** The line from the charge along the unit `d` enters the box of `t` within `range` (slab test in the box's frame). */
  const lineMeetsBox = (box: NonNullable<FragmentTarget['box']>, d: Vec3, range: number): boolean => {
    const q = box.inverse
    const tx = 2 * (q[1] * d[2] - q[2] * d[1]), ty = 2 * (q[2] * d[0] - q[0] * d[2]), tz = 2 * (q[0] * d[1] - q[1] * d[0])
    boxDirection[0] = d[0] + q[3] * tx + (q[1] * tz - q[2] * ty)
    boxDirection[1] = d[1] + q[3] * ty + (q[2] * tx - q[0] * tz)
    boxDirection[2] = d[2] + q[3] * tz + (q[0] * ty - q[1] * tx)
    let near = 0
    let far = range
    for (let k = 0; k < 3; k++) {
      const lo = -box.half[k]! - box.origin[k]!, hi = box.half[k]! - box.origin[k]!
      const dk = boxDirection[k]!
      if (Math.abs(dk) < 1e-12) {
        if (lo > 0 || hi < 0) return false
        continue
      }
      const a = lo / dk, b = hi / dk
      near = Math.max(near, Math.min(a, b))
      far = Math.min(far, Math.max(a, b))
      if (near > far) return false
    }
    return true
  }

  /** The line of a piece meets the target: its box, for a registered body's box part (a car's sphere holds a charge set off beside it, its box does not), else its sphere. */
  const lineMeets = (t: FragmentTarget, point: Vec3, d: Vec3, range: number): boolean => lineMeetsSphere(t, point, d, range) && (!t.box || lineMeetsBox(t.box, d, range))

  /**
   * The fragments of a case, thrown as gun rounds. The case breaks into `fragments` pieces (Mott), flying evenly in all directions at Gurney's speed and slowing in the air
   * (`exp(-k d)`, `shootRay` with its `FragmentFlight`) until they are slower than `FRAGMENT_MIN_SPEED`, where their reach ends. Every piece gets a direction drawn evenly over the sphere and a Mott mass from one stream seeded by the world seed and the charge, so a blast throws the same
   * pieces every time and the parts round it only decide which of them are cast: a piece is cast when its line meets the bounding sphere of a part within its reach. A piece that
   * meets several overlapping spheres is one piece, so the rays cast are never more than the pieces of the case, and never more than `maxRays` (when more qualify, an even pick of
   * them by their order in the case). One ray is one piece, with its own mass, calibre and energy (a piece's penetration cannot be summed over a bundle): when the cap cuts, the
   * pieces left out are not cast and their energy is not delivered. The masses drawn are scaled down when they add up to more than the case, so what the pieces deliver never
   * exceeds half the case's mass times the square of its first speed. Each piece is a ballistic round through the same path as a shot (`shootRay`): penetration by material, ricochet, holes.
   */
  function* throwCasing(point: Vec3, charge: BlastCharge, src: string | undefined): Generator<undefined, HitResult[]> {
    const casing = charge.casing
    if (!casing || !(casing.mass > 0) || !(casing.fragments > 0)) return []
    const { mottScale, speed } = casingFlight(casing)
    const pieces = Math.max(1, Math.floor(casing.fragments))
    const cap = Math.min(pieces, Math.max(0, Math.floor(charge.maxRays ?? FRAGMENT_RAYS)))
    const rng = createRng(seedOf(options.seed ?? 1, point[0], point[1], point[2], casing.mass * 1e4, casing.fragments))
    const directions = new Float64Array(pieces * 3)
    const masses = new Float64Array(pieces)
    let drawn = 0
    for (let i = 0; i < pieces; i++) {
      const z = 1 - 2 * rng.next()
      const phi = rng.next() * Math.PI * 2
      const ring = Math.sqrt(Math.max(0, 1 - z * z))
      directions[i * 3] = ring * Math.cos(phi)
      directions[i * 3 + 1] = z
      directions[i * 3 + 2] = ring * Math.sin(phi)
      masses[i] = mottMass(rng.next(), mottScale, casing.fragments)
      drawn += masses[i]!
    }
    // Mott's draws add up to the case only on average (a few heavy pieces make a heavy draw; the cut tail of the distribution makes it some 3% light): scaled to the case
    // both ways, so the pieces carry exactly the case's energy, half its mass times the square of its first speed
    const massScale = casing.mass / drawn
    let heaviest = 0
    for (let i = 0; i < pieces; i++) heaviest = Math.max(heaviest, masses[i]!)
    // the reach of the heaviest piece drawn, after the scale (which can make it heavier than Mott's heaviest)
    const farthest = Math.log(speed / FRAGMENT_MIN_SPEED) / fragmentDrag(heaviest * massScale)
    const skip = new Set<string>()
    for (const id of charge.ignore ?? []) {
      const ignored = objects.get(id)
      if (ignored) for (const p of ignored.parts) skip.add(`${ignored.id}\0${p.spec.id}`)
    }
    // Targets part by part, grouped behind the sphere of their object or body. A registered body (a vehicle) is aimed at part by part too: one sphere round the whole
    // body holds the charge when it goes off beside it, and then every piece of the case would qualify and the cap would cut the ones that do fly at it. Bodies come first:
    // a piece that meets one of their parts is the body's (see the cap below). Parts overlap (a door, its window, the fender), but a piece is cast once whatever spheres it
    // meets; its pieces are rounds to a body as a gun's are (`shootRay` takes them through its `surfaceRay`)
    const groups: FragmentGroup[] = []
    for (const im of impls.values()) {
      if (charge.ignore?.includes(im.impl.id)) continue
      const parts: FragmentTarget[] = []
      for (const { ps, c, q } of implParts(im)) {
        const bound = shapeBound(ps.shape)
        const distance = vec.distance(c, point)
        if (distance - bound >= farthest) continue
        const box = ps.shape.kind === 'box' ? { origin: toLocal(c, q, point), inverse: [-q[0], -q[1], -q[2], q[3]] as Quat, half: vec.scale(ps.shape.size, 0.5) } : undefined
        parts.push(box ? { centre: c, radius: bound, distance, box } : { centre: c, radius: bound, distance })
      }
      if (parts.length === 0) continue
      const centre: Vec3 = [0, 0, 0]
      for (const t of parts) for (let k = 0; k < 3; k++) centre[k] += t.centre[k]! / parts.length
      let radius = 0
      for (const t of parts) radius = Math.max(radius, vec.distance(centre, t.centre) + t.radius)
      groups.push({ centre, radius, distance: vec.distance(centre, point), body: true, parts })
    }
    for (const o of objects.values()) {
      const centre = toWorld(o.st.position, o.st.rotation, o.bc)
      const distance = vec.distance(centre, point)
      if (distance - o.br >= farthest) continue
      groups.push({ centre, radius: o.br, distance, body: false, parts: undefined, object: o })
    }
    const partsOf = (g: FragmentGroup): FragmentTarget[] => {
      if (g.parts) return g.parts
      const o = g.object!
      const parts: FragmentTarget[] = []
      for (const p of o.parts) {
        if (isLost(p) || p.spec.tags?.includes('terrain') || skip.has(`${o.id}\0${p.spec.id}`)) continue
        const centre = toWorld(o.st.position, o.st.rotation, p.pos)
        const distance = vec.distance(centre, point)
        if (distance - p.bound >= farthest) continue
        parts.push({ centre, radius: p.bound, distance })
      }
      g.parts = parts
      return parts
    }
    if (groups.length === 0) return []
    const reach = Math.log(speed / FRAGMENT_MIN_SPEED)
    const cast: number[] = []
    const atBody: boolean[] = []
    // O(pieces x groups + pieces x parts of the groups each piece meets): a piece looks into an object only when its line meets the object's sphere within its reach
    const d: Vec3 = [0, 0, 0]
    for (let i = 0; i < pieces; i++) {
      const range = reach / fragmentDrag(masses[i]! * massScale)
      d[0] = directions[i * 3]!
      d[1] = directions[i * 3 + 1]!
      d[2] = directions[i * 3 + 2]!
      let body: boolean | undefined
      for (const g of groups) {
        if (!lineMeetsSphere(g, point, d, range)) continue
        for (const t of partsOf(g)) {
          if (!lineMeets(t, point, d, range)) continue
          body = g.body
          break
        }
        if (body !== undefined) break
      }
      if (body === undefined) continue
      cast.push(i)
      atBody.push(body)
    }
    const out: HitResult[] = []
    const ignore = skip.size > 0 ? skip : undefined
    // More pieces than the cap. The pieces at a registered body take what the rest leaves them: the rest keeps at least half the cap (or all of its pieces, if fewer), so a
    // car beside the charge cannot take the whole cap and leave the room round it a ray or two of enormous weight. Each stratum (the body pieces, the rest) is picked evenly
    // in its order in the case, and each cast ray stands for `qualifying / picked` of its stratum (Horvitz-Thompson: every piece is in the pick at most once, so what adds up
    // over a part, its hit points, the wear of its joints, is on average that of all its pieces). A body learns it through `Hit.pieces`; the world's own parts through the
    // ray's weight. A ray never stands for more than `fragmentMaxWeight` (default 8): past that the excess is left out instead of piled on a few rays. The order of the case
    // is already random, so the pick draws nothing. What is cast is deterministic for a world state and a charge, but not local: a part added anywhere in reach changes
    // which pieces qualify, and so which of them the pick keeps near the charge.
    const over = cast.length > cap
    const bodyPieces = over ? atBody.filter(Boolean).length : 0
    const rest = cast.length - bodyPieces
    const bodyCap = Math.min(bodyPieces, cap - Math.min(rest, Math.floor(cap / 2)))
    const restCap = over ? Math.min(rest, cap - bodyCap) : rest
    const maxWeight = fragmentMaxWeight
    const weightOf = (count: number, kept: number): number => (kept > 0 && count > kept ? Math.min(maxWeight, count / kept) : 1)
    const picked: number[] = []
    // the initial energy the cast rays carry, by stratum: [unweighted, body, rest]
    let plain = 0
    let bodyEnergy = 0
    let restEnergy = 0
    let bodySeen = 0
    let restSeen = 0
    for (let j = 0; j < cast.length; j++) {
      const body = atBody[j]!
      const seen = body ? bodySeen++ : restSeen++
      const count = body ? bodyPieces : rest
      const kept = body ? bodyCap : restCap
      if (over && Math.floor(((seen + 1) * kept) / count) === Math.floor((seen * kept) / count)) continue
      picked.push(j)
      const energy = 0.5 * masses[cast[j]!]! * massScale * speed * speed
      if (!over) plain += energy
      else if (body) bodyEnergy += energy
      else restEnergy += energy
    }
    // By construction the weighted rays never carry more than the case: a draw that picked heavy pieces among the weighted ones has the weights above 1 shrunk until the
    // cast energy, weighted, is at most half the case's mass times its first speed squared (the cast pieces are distinct real pieces, so with every weight at 1 it fits)
    const budget = 0.5 * casing.mass * speed * speed
    const bodyWeight = weightOf(bodyPieces, bodyCap)
    const restWeight = weightOf(rest, restCap)
    // nothing over the cap: every weight is 1 and the bound is not computed at all (with the whole case cast, the room left is a rounding error either side of zero)
    const excess = over ? (bodyWeight - 1) * bodyEnergy + (restWeight - 1) * restEnergy : 0
    const room = budget - plain - bodyEnergy - restEnergy
    const shrink = excess > 0 && excess > room ? Math.max(0, room) / excess : 1
    const nose = casing.noseFactor
    for (const j of picked) {
      const i = cast[j]!
      const mass = masses[i]! * massScale
      const dir: Vec3 = [directions[i * 3]!, directions[i * 3 + 1]!, directions[i * 3 + 2]!]
      const weight = 1 + ((atBody[j]! ? bodyWeight : restWeight) - 1) * shrink
      const flight: FragmentFlight = { drag: fragmentDrag(mass), minEnergy: 0.5 * mass * FRAGMENT_MIN_SPEED * FRAGMENT_MIN_SPEED, mass, nose, weight }
      out.push(...shootRay(point, dir, 0.5 * mass * speed * speed, fragmentCaliberMm(mass), src, {}, flight, ignore))
      yield
    }
    return out
  }

  /** The results of `extra` added to `base`, one result per object. */
  const mergeResults = (base: HitResult[], extra: readonly HitResult[]): HitResult[] => {
    const byObject = new Map(base.map((r) => [r.object, r]))
    for (const r of extra) {
      const have = byObject.get(r.object)
      if (!have) {
        const copy: HitResult = { ...r, events: [...r.events] }
        byObject.set(r.object, copy)
        base.push(copy)
        continue
      }
      have.damage += r.damage
      have.penetrated ||= r.penetrated
      have.events.push(...r.events)
      if (!have.part && r.part) have.part = r.part
    }
    return base
  }

  /**
   * The blast as steps: a `'ray'` after each fragment of the case (`throwCasing`), then a `'wave'` before the wave, which runs whole in the last step. Run without a stop
   * between them (`blastWorld`) it is what the blast always was; a resumable explosion (`beginExplosion`) stops between them. The blast's globals (`blastTntPerJoule`,
   * `blastFireball`, the blow of the fragments) are set around each step and put back after it, so other work may run between two steps.
   */
  function* blastSteps(point: Vec3, energy: number, radius: number, src?: string, call?: BlastOptions, only?: ObjRT | ImplRT, lethal?: number): Generator<'ray' | 'wave' | 'part', HitResult[]> {
    const cfg = blastCfg(call)
    const charge = call?.charge ?? options.blast?.charge
    // a charge under soil spends most of its energy in it: the structures feel only what comes out, and the soil stops the casing fragments
    const cover = call?.soilCover ?? 0
    const transmitted = buriedTransmission({ cover, tntKilograms: tntKilogramsOf(energy, charge?.tnt) })
    if (transmitted < 1) {
      energy *= transmitted
      radius *= Math.cbrt(transmitted)
      if (lethal !== undefined) lethal *= Math.cbrt(transmitted)
    }
    const tntPerJoule = charge?.tnt !== undefined && energy > 0 ? (charge.tnt * transmitted) / energy : TNT_PER_JOULE
    const fireball = charge?.fuel ? fuelFireball(charge.fuel) : chargeFireball(energy * tntPerJoule)
    const inBlast = <T>(fn: () => T): T => {
      const outer = blastTntPerJoule
      const outerHasCharge = blastHasCharge
      const outerFireball = blastFireball
      blastTntPerJoule = tntPerJoule
      blastHasCharge = charge?.tnt !== undefined
      blastFireball = fireball
      try {
        return fn()
      } finally {
        blastTntPerJoule = outer
        blastHasCharge = outerHasCharge
        blastFireball = outerFireball
      }
    }
    // the fragments are faster than the wave: they land first, so what they open does not shelter what the wave then reaches
    let fragments: HitResult[] = []
    if (charge?.casing && !(cover > 0)) {
      const flight = throwCasing(point, charge, src)
      for (;;) {
        const step = inBlast(withBlow('ballistic', () => flight.next()))
        if (step.done) {
          fragments = step.value
          break
        }
        yield 'ray'
      }
    }
    yield 'wave'
    let wave: HitResult[]
    {
      const scene = !cfg.shelter && !cfg.frag && cfg.conf === null ? blastPlainSteps(point, energy, radius, src, lethal) : blastSceneSteps(point, energy, radius, src, cfg, only, lethal)
      for (;;) {
        const step = inBlast(() => scene.next())
        if (step.done) {
          wave = step.value
          break
        }
        yield 'part'
      }
    }
    return inBlast(() => {
      const res = fragments.length > 0 ? mergeResults(wave, fragments) : wave
      // a blast is a flame: a container that leaks flammable fluid inside its fireball catches
      lightLeaksNear(point, blastFireball.radius)
      return res
    })
  }

  const blastWorld = (point: Vec3, energy: number, radius: number, src?: string, call?: BlastOptions, only?: ObjRT | ImplRT, lethal?: number): HitResult[] => {
    const steps = blastSteps(point, energy, radius, src, call, only, lethal)
    for (;;) {
      const step = steps.next()
      if (step.done) return step.value
    }
  }

  /**
   * The resumable explosions not finished yet, oldest first (`beginExplosion`). The first is the one being run; the others wait for it, never run inside it. Between two
   * steps of one the world is inside its operation (its structure changes wait in `pendingStructure`, its events in `mine`), so any other operation first runs every one
   * of them to its end (`finishExplosions`): what a blast does is never mixed with what comes after it.
   */
  const explosions: ExplosionRT[] = []
  /** true while a step of an explosion runs: the work it does is part of it, not an operation from outside to run after it. */
  let isAdvancing = false

  /**
   * Runs the oldest open explosion up to `rays` rays, or (its rays all cast) up to `waveParts` parts of its wave: the wave never starts in a call that cast rays. Closes
   * its operation as `run` does when it ends.
   */
  const advanceOldest = (rays: number, waveParts: number): void => {
    const job = explosions[0]!
    const outer = cur
    cur = job.mine
    isAdvancing = true
    runDepth++
    let isFinished = false
    try {
      if (!job.isStarted) {
        job.isStarted = true
        blastProbe.partsTested = 0
        blastProbe.partsNear = 0
      }
      let cast = 0
      let reached = 0
      for (;;) {
        const step = job.steps.next()
        if (step.done) {
          drainBlasts()
          if (runDepth === 1) {
            settleAllStructure()
            flushCollapse()
            settleAllStructure()
            if (revealHostedIn()) {
              settleAllStructure()
              flushCollapse()
              settleAllStructure()
            }
            emitDetaches()
          }
          job.result = withCollapses({ value: step.value, events: job.mine })
          isFinished = true
          return
        }
        if (step.value === 'wave' ? cast > 0 : step.value === 'part' ? ++reached >= waveParts : ++cast >= rays) return
      }
    } catch (error) {
      isFinished = true
      job.failure = { error }
      throw error
    } finally {
      runDepth--
      isAdvancing = false
      cur = outer
      if (isFinished) {
        explosions.shift()
        // an explosion that ended (or threw) hands nothing half done to the next operation
        if (runDepth === 0) {
          pendingStructure.clear()
          pendingDetaches.length = 0
        }
      }
    }
  }

  /** How many open explosions an operation of the world ran to their end before itself (`finishExplosions`): a host spreading blasts over frames lost that spread. */
  const explosionProbe = { finishedByOperation: 0 }

  /** Runs every open explosion to its end, oldest first: called before any other operation of the world. */
  const finishExplosions = (): void => {
    if (isAdvancing) return
    explosionProbe.finishedByOperation += explosions.length
    while (explosions.length > 0) advanceOldest(Infinity, Infinity)
  }

  /** Drops every open explosion where it stands (nothing more of it runs, `result()` throws): the world is being replaced or cleared. */
  const cancelExplosions = (): void => {
    for (const job of explosions) job.failure = { error: new Error('beginExplosion: the explosion was cancelled (cancelExplosions or load)') }
    explosions.length = 0
    pendingStructure.clear()
    pendingDetaches.length = 0
    pendingCollapse.clear()
    // the blasts its fragments set off (an explosive part that broke) and the ground they dug wait for the end of the operation: they go with it
    blasts.length = 0
    pendingLosses.length = 0
  }

  const beginExplosion = (point: Vec3, energy: number, radius: number, source?: string, blast?: BlastOptions): ExplosionJob => {
    const job: ExplosionRT = { steps: blastSteps(point, energy, radius, source, blast), mine: [], isStarted: false, result: undefined, failure: undefined }
    const isOver = (): boolean => job.result !== undefined || job.failure !== undefined
    // inside another operation (a listener of one of its events) the blast is part of it, as an `explode` there always was
    if (runDepth > 0) {
      blastProbe.partsTested = 0
      blastProbe.partsNear = 0
      job.result = withCollapses(run(() => blastWorld(point, energy, radius, source, blast)))
    } else explosions.push(job)
    return {
      get isDone() {
        return isOver()
      },
      advance(rays, waveParts = Infinity) {
        if (isOver() || !explosions.includes(job)) return isOver()
        if (isAdvancing) throw new Error('beginExplosion: advance called from inside a step of an explosion')
        // the ones begun before it go first, whole; then this one by the budget
        while (explosions[0] !== job && explosions.length > 0) advanceOldest(Infinity, Infinity)
        if (!isOver()) advanceOldest(Math.max(1, Math.floor(rays)), Math.max(1, Math.floor(waveParts)))
        return isOver()
      },
      result() {
        if (job.failure) throw job.failure.error
        if (!job.result) throw new Error('beginExplosion: result() of an explosion not finished yet (advance it until it is done)')
        return job.result
      },
    }
  }

  const heatObject = (o: ObjRT, point: Vec3, T: number, radius: number, duration: number, src?: string): HitResult => {
    const start = cur.length
    const res: HitResult = { object: o.id, damage: 0, penetrated: false, exitEnergy: 0, events: [] }
    for (const p of o.parts) {
      if (isLost(p)) continue
      const dist = distToPart(o, p, point)
      if (dist >= radius) continue
      const f = clamp(1 - dist / radius, 0.25, 1)
      if (!res.part) {
        res.part = p.spec.id
        res.point = point
      }
      if (T > p.st.temperature) {
        const k = (0.8 * f) / (p.mat.thermal.heatCapacity ?? 1)
        p.st.temperature += (T - p.st.temperature) * (1 - Math.exp(-k * duration))
      }
      o.active = true
      // a flame held against a flammable leak lights it: it burns, or goes off by its chain, at the next update
      if (T >= FLAME_LIGHTS_LEAK_C && !p.rt.jet && !p.rt.lit && leaksFlammable(p)) p.rt.lit = true
      checkIgnite(o, p, src)
    }
    res.events = cur.slice(start)
    return res
  }

  /** `fn` with every event it emits tagged with the blow `type` (a shot, a hit). */
  const withBlow =
    <T>(type: DamageType, fn: () => T) =>
    (): T => {
      const outer = blow
      blow = type
      try {
        return fn()
      } finally {
        blow = outer
      }
    }

  const doHit = (o: ObjRT, hit: Hit, only?: PartRT): HitResult => withBlow(hit.type, () => resolveHit(o, hit, only))()

  const resolveHit = (o: ObjRT, hit: Hit, only?: PartRT): HitResult => {
    let point = hit.point
    let dir = hit.direction
    if (hit.space === 'local') {
      point = toWorld(o.st.position, o.st.rotation, point)
      if (dir) dir = rotateVec(o.st.rotation, dir)
    }
    const src = hit.source
    const start = cur.length
    let res: HitResult = { object: o.id, damage: 0, penetrated: false, exitEnergy: 0, events: [] }
    const E = hit.energy ?? 0
    if (hit.type === 'ballistic') {
      const loc = locate(o, point, dir, 0.05, only)
      if (loc) {
        const out = ballistic(o, loc.p, loc.point, loc.normal, loc.dir, E, hit.caliber ?? 9, loc.pathLen, src, hit)
        res = { ...res, part: loc.p.spec.id, point: loc.point, damage: out.damage, penetrated: out.penetrated, exitEnergy: out.exitEnergy }
      }
    } else if (hit.type === 'blunt' || hit.type === 'slash') {
      const radius = hit.radius ?? 0
      const loc = locate(o, point, dir, Math.max(0.05, radius), only)
      if (loc) {
        res.part = loc.p.spec.id
        res.point = loc.point
        res.damage += melee(o, loc.p, hit.type, E, loc.point, loc.normal, loc.dir, radius || 0.03, src)
        if (radius > 0.1 && !only) {
          for (const p of o.parts) {
            if (p === loc.p || isLost(p)) continue
            const dd = distToPart(o, p, point)
            if (dd >= radius) continue
            const { c, q } = partXf(o, p)
            const sp = surfacePoint(p.spec.shape, toLocal(c, q, point))
            res.damage += melee(o, p, hit.type, E * (1 - dd / radius) ** 2, toWorld(c, q, sp.point), rotateVec(q, sp.normal), loc.dir, radius, src)
          }
        }
      }
    } else if (hit.type === 'explosive') {
      const call = hit.blast || hit.confinement !== undefined ? { ...hit.blast, ...(hit.confinement !== undefined ? { confinement: hit.confinement } : {}) } : undefined
      const cfg = blastCfg(call)
      if (!cfg.shelter && !cfg.frag && cfg.conf === null) res = blastObject(o, point, E, hit.radius ?? 2, src)
      else {
        res = blastWorld(point, E, hit.radius ?? 2, src, call, o)[0] ?? res
        res.events = cur.slice(start)
      }
    } else {
      res = heatObject(o, point, hit.temperature ?? 800, hit.radius ?? 0.25, hit.duration ?? 1, src)
    }
    res.events = cur.slice(start)
    return res
  }

  // -------------------------------------------------------------------------------------------------------------------------------------------
  // Fire, heat, melting, leaks
  // -------------------------------------------------------------------------------------------------------------------------------------------

  /** How a part of thin fuel burns: through the bed at its reaction velocity, and by the share of its outer surface the fuel fills. */
  const fineBurnOf = ({ ps, mat, mass0, fuel0, area }: { ps: PartSpec; mat: MaterialDef; mass0: number; fuel0: number; area: number }): { fineBurn: number; burnArea: number } => {
    const fine = mat.thermal.fineFuel
    if (!fine) return { fineBurn: 0, burnArea: area }
    const volume = partVolume(ps.shape)
    const filled = volume > 0 ? Math.min(1, mass0 / volume / (fine.particleKgM3 ?? mat.density)) : 1
    return { fineBurn: fuel0 * fineFuelBurnFraction({ fine, mass: mass0, volume, density: mat.density }), burnArea: area * filled }
  }

  const checkIgnite = (o: ObjRT, p: PartRT, src?: string) => {
    const th = p.mat.thermal
    if (isLost(p) || p.st.burning || th.ignitionC === undefined || p.st.fuel <= 0 || p.st.temperature < th.ignitionC) return
    p.st.burning = true
    p.st.temperature = Math.max(p.st.temperature, th.flameC ?? 800)
    o.active = true
    markDamaged(p)
    emit({ ...base(o, src), type: 'ignite', part: p.spec.id, point: partXf(o, p).c })
  }

  const syncMass = (p: PartRT) => {
    p.st.mass = Math.max(0, p.mass0 * (1 - p.st.melt) - (p.fuel0 - p.st.fuel))
  }

  const burnStep = (o: ObjRT, p: PartRT, dt: number) => {
    const th = p.mat.thermal
    // a bed of thin fuel burns through at its reaction velocity, and at its outer surface only by the share of it the fuel fills
    const use = Math.min(((th.burnRate ?? 0.01) * p.burnArea + p.fineBurn) * dt, p.st.fuel)
    p.st.fuel -= use
    syncMass(p)
    if (p.structural) o.dirty = true
    p.st.temperature = th.flameC ?? 800
    markDamaged(p)
    if (p.fuel0 > 0) {
      p.st.char = clamp(1 - p.st.fuel / p.fuel0, 0, 1)
      p.st.hp = Math.min(p.st.hp, Math.max(1, p.st.maxHp * (p.st.fuel / p.fuel0)))
    }
    if (p.st.fuel <= 1e-9) {
      p.st.fuel = 0
      p.st.burning = false
      p.st.char = 1
      const c = partXf(o, p).c
      if ((th.fuelFraction ?? 0) >= 0.8) {
        p.st.status = 'ashes'
        p.st.hp = 0
        p.st.mass = p.mass0 * (1 - (th.fuelFraction ?? 0))
        emit({ ...base(o), type: 'burnout', part: p.spec.id, point: c })
        debris(o, p, 'ash', c, [0, 1, 0], clamp(Math.round(Math.cbrt(partVolume(p.spec.shape)) * 30), 3, 20), 1)
        partLost(o, p)
      } else {
        emit({ ...base(o), type: 'burnout', part: p.spec.id, point: c })
      }
    }
  }

  const meltStep = (o: ObjRT, p: PartRT, dt: number) => {
    const th = p.mat.thermal
    if (th.meltC === undefined || p.st.temperature <= th.meltC) return
    const rate = (th.meltRate ?? 0.05) * ((p.st.temperature - th.meltC) / 100)
    p.st.melt = Math.min(1, p.st.melt + rate * dt)
    syncMass(p)
    if (p.structural) o.dirty = true
    markDamaged(p)
    p.rt.dripT += dt
    if (p.rt.dripT >= 0.25) {
      p.rt.dripT -= 0.25
      const b = partWorldAabb(o, p)
      const pt: Vec3 = [b.min[0] + (b.max[0] - b.min[0]) * (0.2 + 0.6 * rnd()), b.min[1], b.min[2] + (b.max[2] - b.min[2]) * (0.2 + 0.6 * rnd())]
      emit({ ...base(o), type: 'drip', part: p.spec.id, point: pt, material: p.mat.id })
    }
    if (p.st.melt - p.rt.meltEmitted >= 0.05 || p.st.melt >= 1) {
      p.rt.meltEmitted = p.st.melt
      emit({ ...base(o), type: 'melt', part: p.spec.id, melt: p.st.melt })
    }
    if (p.st.melt >= 1) {
      p.st.status = 'melted'
      p.st.hp = 0
      p.st.mass = 0
      p.st.burning = false
      p.rt.jet = false
      partLost(o, p)
    }
  }

  const stepObject = (o: ObjRT, dt: number, sources: Array<{ o: ObjRT; p: PartRT; flame: number }>) => {
    const parts = o.parts
    const T0 = o.tmp
    T0.length = parts.length
    for (let i = 0; i < parts.length; i++) T0[i] = parts[i].st.temperature
    let hot = false
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i]
      if (isLost(p)) continue
      const th = p.mat.thermal
      const hc = th.heatCapacity ?? 1
      const s = p.st
      if (p.rt.jet) {
        s.temperature = Math.max(s.temperature, 900)
      } else if (s.burning) {
        burnStep(o, p, dt)
        if (isLost(p)) continue
      }
      if (!s.burning && !p.rt.jet) {
        // conduction from hotter neighbours through closed joints, then cooling
        let dT = 0
        let maxN = s.temperature
        for (const j of o.byPart.get(p.spec.id)!) {
          if (j.st.open) continue
          const k = j.ia === i ? j.ib : j.ia
          if (isLost(parts[k]) || T0[k] <= T0[i]) continue
          const c = (th.conductivity + parts[k].mat.thermal.conductivity) / 2
          dT += (T0[k] - T0[i]) * (1 - Math.exp((-1.2 * c * dt) / hc))
          if (T0[k] > maxN) maxN = T0[k]
        }
        if (dT > 0) s.temperature = Math.min(s.temperature + dT, maxN)
        s.temperature += (ambient - s.temperature) * (1 - Math.exp(-dt / (20 * hc)))
        if (Math.abs(s.temperature - ambient) < 0.05) s.temperature = ambient
      }
      meltStep(o, p, dt)
      if (isLost(p)) continue
      checkIgnite(o, p)
      const ex = p.spec.explodes
      if (ex && chainDelayOf(p.spec, 'fire') !== undefined) {
        if (s.temperature >= (ex.atC ?? FIRE_PRIME_C)) prime(o, p, 'fire')
      } else if (ex && ex.atC !== undefined && s.temperature >= ex.atC) {
        failPart(o, p, null, null, 0, 40)
        continue
      }
      // leaks
      const cont = p.spec.contains
      if (cont && (s.liters ?? 0) > 0) {
        let rate = 0
        for (const h of s.holes) if (h.through) rate += holeRate(h, !!cont.pressurized, cont.viscosity)
        if (rate > 0) {
          s.liters = Math.max(0, (s.liters ?? 0) - rate * dt)
          hot = true
          if (FLAMMABLE_FLUIDS.includes(cont.fluid) && (s.temperature >= 350 || p.rt.lit) && !p.rt.jet) {
            p.rt.lit = false
            if (ex && chainDelayOf(p.spec, 'fire') !== undefined) {
              prime(o, p, 'fire')
              continue
            }
            if (ex) {
              failPart(o, p, null, null, 0, 40)
              continue
            }
            p.rt.jet = true
            s.burning = true
            emit({ ...base(o), type: 'ignite', part: p.spec.id, point: partXf(o, p).c })
          }
        }
      }
      if ((s.liters ?? 0) <= 0) p.rt.lit = false
      if (p.rt.jet && (s.liters ?? 0) <= 0) {
        p.rt.jet = false
        s.burning = false
        emit({ ...base(o), type: 'extinguish', part: p.spec.id })
      }
      // thermal shock
      const sc = th.thermalShockC
      if (sc !== undefined) {
        p.rt.shockT = Math.max(0, p.rt.shockT - dt)
        const rate = Math.abs(s.temperature - p.rt.prevTemp) / dt
        p.rt.prevTemp = s.temperature
        if (rate > sc && p.rt.shockT <= 0) {
          p.rt.shockT = 1
          const { c, q } = partXf(o, p)
          const lp: Vec3 = [(rnd() - 0.5) * p.dims[0], (rnd() - 0.5) * p.dims[1], (rnd() - 0.5) * p.dims[2]]
          const sp = surfacePoint(p.spec.shape, lp)
          addCrack(o, p, toWorld(c, q, sp.point), rotateVec(q, sp.normal), 0.1 + (rate / sc) * 0.1)
          applyDamage(o, p, p.st.maxHp * 0.25, 'heat', null, null, 5, 3)
          if (isLost(p)) continue
        }
      }
      if (s.burning || p.rt.jet) sources.push({ o, p, flame: p.rt.jet ? 900 : th.flameC ?? 800 })
      if (s.burning || p.rt.jet || s.temperature > ambient + 0.5) hot = true
    }
    if (o.hasStructure) {
      settleStructure(o)
      if (o.dirty) {
        o.dirty = false
        solveStructure(o)
      }
      for (const p of parts) {
        if (!p.structural || isLost(p)) continue
        // a part the overload broke just now changed what the next ones carry
        settleStructure(o)
        const stress = p.st.stress ?? 0
        p.rt.stressT = Math.max(0, (p.rt.stressT ?? 0) - dt)
        if (stress > 1) {
          if (p.rt.stressT <= 0) {
            p.rt.stressT = 0.5
            emit({ ...base(o), type: 'stress', part: p.spec.id, stress, load: p.st.load ?? 0 })
            // the bare steel of an overloaded part bends further each time
            if (p.spec.reinforcement && (p.st.stripped || p.st.chipped?.length || p.st.opening)) exposeRebar(o, p)
          }
          overloading = p
          try {
            applyDamage(o, p, overloadRate(stress) * p.st.maxHp * dt, 'blunt', null, null, 5, 3)
          } finally {
            overloading = null
          }
        } else if (stress > 0.8 && p.mat.ductility < 0.3 && p.rt.stressT <= 0 && p.st.cracks.length < 6) {
          p.rt.stressT = 0.5
          const { c, q } = partXf(o, p)
          const sp = surfacePoint(p.spec.shape, [(rnd() - 0.5) * p.dims[0], (rnd() - 0.5) * p.dims[1], (rnd() - 0.5) * p.dims[2]])
          addCrack(o, p, toWorld(c, q, sp.point), rotateVec(q, sp.normal), 0.1 + (stress - 0.8) * 0.5)
        }
      }
      settleStructure(o)
      if (o.maxStress > 0.8) hot = true
    }
    o.active = hot
  }

  /** A leak of flammable fluid within `ignition.fireNear.radius` of a burning part (or of a jet) lights at `chancePerSecond`. */
  const igniteLeaksNearFire = (sources: Array<{ o: ObjRT; p: PartRT; flame: number }>, dt: number) => {
    const { radius, chancePerSecond } = ignitionRules.fireNear
    if (chancePerSecond <= 0) return
    const chance = 1 - Math.exp(-chancePerSecond * dt)
    for (const src of sources) {
      if (!src.p.st.burning && !src.p.rt.jet) continue
      const sc = partXf(src.o, src.p).c
      for (const o of objects.values()) {
        for (const q of o.parts) {
          if (q === src.p || isLost(q) || q.rt.lit || q.rt.jet || !leaksFlammable(q)) continue
          if (vec.distance(partXf(o, q).c, sc) - q.bound - src.p.bound > radius) continue
          if (rnd() < chance) {
            q.rt.lit = true
            o.active = true
          }
        }
      }
    }
  }

  const spread = (sources: Array<{ o: ObjRT; p: PartRT; flame: number }>, dt: number) => {
    for (const src of sources) {
      if (!src.p.st.burning && !src.p.rt.jet) continue
      const sc = toWorld(src.o.st.position, src.o.st.rotation, src.p.pos)
      const A = partWorldAabb(src.o, src.p)
      for (const o of objects.values()) {
        if (o === src.o) continue
        if (vec.distance(toWorld(o.st.position, o.st.rotation, o.bc), sc) > o.br + src.p.bound + fireSpread) continue
        for (const q of o.parts) {
          if (isLost(q) || q.st.burning) continue
          const B = partWorldAabb(o, q)
          const gap = Math.hypot(
            Math.max(0, A.min[0] - B.max[0], B.min[0] - A.max[0]),
            Math.max(0, A.min[1] - B.max[1], B.min[1] - A.max[1]),
            Math.max(0, A.min[2] - B.max[2], B.min[2] - A.max[2]),
          )
          if (gap >= fireSpread || src.flame <= q.st.temperature) continue
          const f = 1 - gap / fireSpread
          q.st.temperature += (src.flame - q.st.temperature) * (1 - Math.exp((-0.6 * f * dt) / (q.mat.thermal.heatCapacity ?? 1)))
          o.active = true
        }
      }
    }
  }

  // -------------------------------------------------------------------------------------------------------------------------------------------
  // World API
  // -------------------------------------------------------------------------------------------------------------------------------------------

  /** The primed part that goes off first: earliest due time, then the older object, then the part listed first. */
  const nextPrimed = (until: number): { o: ObjRT; p: PartRT } | null => {
    let best: { o: ObjRT; p: PartRT } | null = null
    for (const [p, o] of primed) {
      if (objects.get(o.id) !== o || isLost(p)) {
        primed.delete(p)
        continue
      }
      const due = p.rt.chainDue as number
      if (due > until) continue
      if (!best) best = { o, p }
      else {
        const bestDue = best.p.rt.chainDue as number
        if (due < bestDue || (due === bestDue && (o.order < best.o.order || (o.order === best.o.order && (o.idx.get(p.spec.id) ?? 0) < (best.o.idx.get(best.p.spec.id) ?? 0))))) best = { o, p }
      }
    }
    return best
  }

  /**
   * Explodes the primed parts whose delay ran out by `until`, one at a time in order of time; each blast is resolved before the next part goes off,
   * so a part it primes counts its delay from that moment, not from the end of the frame.
   */
  const detonatePrimed = (until: number) => {
    const end = time
    let fired = 0
    for (let next = nextPrimed(until); next && fired < chainLinkCap; next = nextPrimed(until)) {
      fired++
      primed.delete(next.p)
      time = Math.max(0, Math.min(end, next.p.rt.chainDue as number))
      next.p.rt.chainDue = undefined
      failPart(next.o, next.p, null, null, 0, 40)
      drainBlasts()
    }
    time = end
  }

  /** Lands the damage of the glass the blast front has reached by `time`, the nearest first. */
  const releaseFront = () => {
    if (frontQueue.length === 0) return
    frontQueue.sort((a, b) => a.due - b.due)
    while (frontQueue.length > 0 && frontQueue[0]!.due <= time) {
      const hit = frontQueue.shift()!
      if (objects.get(hit.o.id) !== hit.o) continue
      applyDamage(hit.o, hit.p, hit.amount, 'explosive', hit.point, null, hit.fragEnergy, 40, hit.src)
    }
  }

  /** Collapse and detach events come at the end of the operation (`flushCollapse`, `emitDetaches`): the result carries them. */
  const withCollapses = (r: { value: HitResult[]; events: DestructionEvent[] }): HitResult[] => {
    const last = r.value[r.value.length - 1]
    if (!last) return r.value
    for (const e of r.events) {
      if ((e.type !== 'collapse' && e.type !== 'detach') || r.value.some((h) => h.events.includes(e))) continue
      const into = (e.type === 'detach' ? r.value.find((h) => h.object === e.object) : undefined) ?? last
      into.events.push(e)
    }
    return r.value
  }

  /** An explosive hit on an impl: a blast of its own when blast options are on, else the plain hit. */
  const blastImpl = (im: ImplRT, h: Hit): HitResult => {
    const call = h.blast || h.confinement !== undefined ? { ...h.blast, ...(h.confinement !== undefined ? { confinement: h.confinement } : {}) } : undefined
    const cfg = blastCfg(call)
    if (!cfg.shelter && !cfg.frag && cfg.conf === null) return implHit(im, h)
    const world = h.space === 'local' ? toWorld(im.position, im.rotation, h.point) : h.point
    const r = blastWorld(world, h.energy ?? 0, h.radius ?? 2, h.source, call, im)
    return r.find((x) => x.object === im.impl.id) ?? implHit(im, h)
  }

  const whole = (fn: () => HitResult): HitResult => {
    const r = run(fn)
    r.value.events = r.events
    return r.value
  }

  /** One object as `serialize` writes it, and as `loadObject` takes it back. */
  const serializeObject = (o: ObjRT): DestructionSnapshot['objects'][number] => {
    const runtime: ObjectRuntime = { parts: {}, joints: {}, collapsed: [...o.collapsed], ...(o.loose ? { loose: true } : {}), ...(o.unanchored.size ? { unanchored: [...o.unanchored] } : {}), ...(o.soil?.sets.size ? { soil: Object.fromEntries(o.soil.sets) } : {}), ...(o.wind ? { wind: [o.wind.dyn.x, o.wind.dyn.v, o.wind.dyn.y, o.wind.dyn.w, o.wind.dyn.peak] as [number, number, number, number, number] } : {}) }
    for (const p of o.parts) runtime.parts[p.spec.id] = clone(p.rt)
    for (const j of o.joints) runtime.joints[j.spec.id] = j.step
    return { id: o.id, spec: clone(o.spec), state: clone(o.st), runtime }
  }
  const buildFromEntry = (e: DestructionSnapshot['objects'][number], id: string): ObjRT => {
    const state = clone(e.state)
    const carry: Carry = {
      parts: new Map(
        state.parts.map((st) => [st.id, { st, rt: e.runtime?.parts[st.id] ? clone(e.runtime.parts[st.id]) : { ...freshRuntime(), prevTemp: st.temperature } }]),
      ),
      joints: new Map(state.joints.map((st) => [st.id, { st, step: e.runtime?.joints[st.id] ?? 0 }])),
      collapsed: e.runtime?.collapsed,
      ...(e.runtime?.unanchored ? { unanchored: e.runtime.unanchored } : {}),
      ...(e.runtime?.wind ? { wind: e.runtime.wind } : {}),
      ...(e.runtime?.loose ? { loose: true } : {}),
    }
    let pos = state.position, rot = state.rotation
    if (state.soil) {
      // the saved pose has the settlement on top of the host's: take it off to get the host's back
      carry.soil = state.soil
      if (e.runtime?.soil) carry.soilSets = e.runtime.soil
      rot = quat.normalize(quat.mul(state.rotation, quat.conjugate(state.soil.offset.rotation)))
      pos = vec.sub(state.position, rotateVec(rot, state.soil.offset.position))
    }
    return build(clone(e.spec), id, pos, rot, carry)
  }

  const world: DestructionWorld = {
    materials,
    get time() {
      return time
    },
    add(spec, opts: AddOptions = {}) {
      finishExplosions()
      const id = opts.id ?? nextId()
      if (taken(id)) throw new Error(`object "${id}" already exists`)
      putObject(id, build(resolveSpec(spec), id, opts.position ?? [0, 0, 0], opts.rotation ?? [0, 0, 0, 1]))
      return id
    },
    register(impl, opts: AddOptions = {}) {
      finishExplosions()
      const id = opts.id ?? impl.id
      if (taken(id)) throw new Error(`object "${id}" already exists`)
      implsRevision++
      impls.set(id, { impl, position: opts.position ?? [0, 0, 0], rotation: opts.rotation ?? [0, 0, 0, 1], poses: new Map(), posesVersion: 0 })
      return id
    },
    setPartPose(objectId, partId, position, rotation) {
      finishExplosions()
      const q = quatFromEuler(...(rotation ?? [0, 0, 0]))
      const im = impls.get(objectId)
      if (im) {
        im.impl.setPartPose?.(partId, position, rotation)
        im.poses.set(partId, { pos: [position[0], position[1], position[2]], q })
        im.posesVersion++
        return
      }
      const o = getObj(objectId)
      const p = getPart(o, partId)
      p.pos = [position[0], position[1], position[2]]
      p.q = q
      p.posed = true
      poseVersion++
      objectPoses.set(o, (objectPoses.get(o) ?? 0) + 1)
      updateBound(o)
      markMoved(o)
      if (o.hosted && (o.hostedHosts?.has(partId) || (p.spec.hostedIn !== undefined && p.st.exposed !== true))) dirtyHosted.add(o)
    },
    remove(id) {
      finishExplosions()
      impls.get(id)?.impl.dispose?.()
      const existing = objects.get(id)
      if (existing) dirtyHosted.delete(existing)
      dropObject(id)
      impls.delete(id)
      implsRevision++
    },
    has: (id) => taken(id),
    ids: () => [...objects.keys(), ...impls.keys()],
    setTransform(id, position, rotation) {
      finishExplosions()
      const im = impls.get(id)
      if (im) {
        im.position = [position[0], position[1], position[2]]
        im.rotation = [rotation[0], rotation[1], rotation[2], rotation[3]]
        return
      }
      const o = getObj(id)
      o.base = { pos: [position[0], position[1], position[2]], rot: [rotation[0], rotation[1], rotation[2], rotation[3]] }
      applySoilPose(o)
      slideOffResting(o, rotation)
    },
    splitGroup(id, group, newId) {
      if (impls.has(id)) throw new Error(`object "${id}" is a registered DestructibleImpl and cannot be split; its module owns its pieces`)
      const o = getObj(id)
      if (o.st.groups.length < 2) return id
      const names = o.st.groups[group]
      if (!names) throw new Error(`object "${id}" has no group ${group}`)
      const nid = newId ?? nextId()
      if (objects.has(nid)) throw new Error(`object "${nid}" already exists`)
      return splitInto(o, [{ moved: new Set(names), id: nid }])[0]!
    },
    splitGroups(id, groups) {
      if (impls.has(id)) throw new Error(`object "${id}" is a registered DestructibleImpl and cannot be split; its module owns its pieces`)
      const o = getObj(id)
      if (o.st.groups.length < 2 || groups.length === 0) return []
      if (new Set(groups).size !== groups.length) throw new Error(`object "${id}": a group is given twice to split`)
      const cuts = groups.map((group) => {
        const names = o.st.groups[group]
        if (!names || group < 1) throw new Error(`object "${id}" has no loose group ${group}`)
        return { moved: new Set(names), id: '' }
      })
      for (const cut of cuts) {
        cut.id = nextId()
        if (objects.has(cut.id)) throw new Error(`object "${cut.id}" already exists`)
      }
      return splitInto(o, cuts)
    },
    hit(objectId, h) {
      const im = impls.get(objectId)
      if (im) return whole(() => (h.type === 'explosive' ? blastImpl(im, h) : implHit(im, h)))
      const o = getObj(objectId)
      return whole(() => doHit(o, h))
    },
    stopMotion(objectId, energy, direction, source) {
      const o = objects.get(objectId)
      if (!o) return []
      return run(() => stopOwnMotion(o, energy, vec.normalize(direction, [0, -1, 0]), source)).events
    },
    hitPart(objectId, partId, h) {
      const im = impls.get(objectId)
      if (im) return whole(() => implHit(im, h))
      const o = getObj(objectId)
      const p = getPart(o, partId)
      return whole(() => doHit(o, h, p))
    },
    blastProbe() {
      return { ...blastProbe }
    },
    explosionProbe() {
      return { ...explosionProbe }
    },
    structureProbe() {
      return { solves: structureSolves }
    },
    hostedProbe() {
      return { runs: hostedRuns, objects: hostedObjects }
    },
    blastReach(point, target, options = {}) {
      const L = vec.distance(point, target)
      if (L < 1e-4) return 1
      const shelter: Required<ShelterOptions> = { ...SHELTER_DEFAULTS, ...options.shelter }
      const ignore = new Set(options.ignore ?? [])
      const d = vec.scale(vec.sub(target, point), 1 / L)
      let t = 1
      for (const o of objects.values()) {
        if (ignore.has(o.id) || raySphereMiss(point, d, toWorld(o.st.position, o.st.rotation, o.bc), o.br, L)) continue
        for (const p of o.parts) {
          if (isLost(p) || p.st.stripped) continue
          const r = rayPart(o, p, point, d)
          if (!r) continue
          const t0 = Math.max(r.t0, 0)
          const path = Math.min(r.t1, L) - t0
          if (path < shelter.minPath) continue
          // a hole the line goes through (a breached wall, an open window) lets the blast by
          if (p.st.opening && insideOpening(o, p, toLocal(o.st.position, o.st.rotation, vec.madd(point, d, t0 + path / 2)))) continue
          t *= Math.exp(-(p.mat.hpPerKg * p.mat.density * path * (p.mat.damageScale?.shelter ?? 1)) / shelter.k)
          if (t < 1e-4) return 0
        }
      }
      // hosted bodies (a vehicle): a part with a thickness is a shell, crossed through its two walls, not through the air inside it
      for (const im of impls.values()) {
        if (ignore.has(im.impl.id)) continue
        for (const ps of im.impl.describe().parts) {
          const mat = materials.get(ps.material)
          if (!mat) continue
          const ov = im.poses.get(ps.id)
          const r = rayPartRaw(im.position, im.rotation, ps, ov?.q ?? quatFromEuler(...(ps.rotation ?? [0, 0, 0])), point, d, ov?.pos)
          if (!r || r.t1 < 0 || r.t0 > L) continue
          let path = Math.min(r.t1, L) - Math.max(r.t0, 0)
          if (ps.thickness !== undefined && ps.thickness > 0) path = Math.min(path, 2 * ps.thickness)
          else if (path < shelter.minPath) continue
          t *= Math.exp(-(mat.hpPerKg * mat.density * path * (mat.damageScale?.shelter ?? 1)) / shelter.k)
          if (t < 1e-4) return 0
        }
      }
      return t
    },
    explode(point, energy, radius, source, blast) {
      if (runDepth > 0) {
        blastProbe.partsTested = 0
        blastProbe.partsNear = 0
        return withCollapses(run(() => blastWorld(point, energy, radius, source, blast)))
      }
      // one shot: the resumable explosion run to its end at once (after any begun before it)
      const job = beginExplosion(point, energy, radius, source, blast)
      while (!job.advance(Infinity));
      return job.result()
    },
    beginExplosion,
    cancelExplosions,
    setRayBroadPhase(broadPhase) {
      rayBroad = broadPhase
    },
    setSurfaceTracer(tracer) {
      surfaceTracer = tracer
    },
    groundLoss(loss) {
      if (!(loss.radius > 0) || !(loss.depth > 0) || !Number.isFinite(loss.x) || !Number.isFinite(loss.z)) return
      pendingLosses.push({ ...loss })
    },
    raycast(origin, direction, maxDistance = Infinity, options) {
      const ignoredParts = options?.ignoreParts
      const ignore = ignoredParts?.length ? new Set(ignoredParts.map((ignored) => `${ignored.object}\0${ignored.part}`)) : undefined
      const r = raycastInternal(origin, direction, maxDistance, ignore, false, true, options)
      if (!r) return null
      const terrain = objects.get(r.object)?.parts.find((p) => p.spec.id === r.part)?.spec.tags?.includes('terrain') === true
      return { object: r.object, part: r.part, point: r.point, normal: r.normal, distance: r.distance, ...(terrain ? { terrain: true as const } : {}) }
    },
    raycastInto(origin, direction, maxDistance, out, options) {
      const ignoredParts = options?.ignoreParts
      const ignore = ignoredParts?.length ? new Set(ignoredParts.map((ignored) => `${ignored.object}\0${ignored.part}`)) : undefined
      bestInto = bestScratch
      let r: BestHit | null
      try {
        r = raycastInternal(origin, direction, maxDistance, ignore, false, true, options)
      } finally {
        bestInto = null
      }
      if (!r) return false
      out.object = r.object
      out.part = r.part
      out.point[0] = r.point[0]
      out.point[1] = r.point[1]
      out.point[2] = r.point[2]
      out.normal[0] = r.normal[0]
      out.normal[1] = r.normal[1]
      out.normal[2] = r.normal[2]
      out.distance = r.distance
      out.terrain = isTerrainPart(r.object, r.part)
      out.proxy = r.proxy === true
      return true
    },
    sweepBox(box, direction, distance, options = {}) {
      const d = vec.normalize(direction)
      const ignoredIds = options.ignore === undefined ? [] : typeof options.ignore === 'string' ? [options.ignore] : options.ignore
      const ignore = new Set<string>()
      for (const id of ignoredIds) {
        const ignored = objects.get(id)
        // an object hosted by an impl (a vehicle) is ignored by its own parts too
        const hosted = ignored ? undefined : impls.get(id)
        if (ignored) for (const p of ignored.parts) ignore.add(`${ignored.id}\0${p.spec.id}`)
        else if (hosted) for (const p of hosted.impl.describe().parts) ignore.add(`${hosted.impl.id}\0${p.id}`)
      }
      let best: RayHit | null = null
      const origins = sweepOrigins(box, d, options.spacing ?? 0.2)
      const length = distance + SWEEP_BACK
      broadVisits = 0
      const scope = broadPhase ? (sweepScope(origins, d, length, ignore) ?? undefined) : undefined
      const counts = { objectVisits: 0, partVisits: 0, shapeTests: 0, blockTests: 0, shapeTested: new Set<string>() }
      sweepCounts = counts
      sweeping = { center: vec.scale(vec.add(box.min, box.max), 0.5), half: vec.scale(vec.sub(box.max, box.min), 0.5) }
      try {
        for (const origin of origins) {
          const r = raycastInternal(origin, d, length, ignore.size > 0 ? ignore : undefined, false, false, {}, scope)
          if (!r || (best && r.distance >= best.distance)) continue
          best = { object: r.object, part: r.part, point: r.point, normal: r.normal, distance: Math.max(0, r.distance - SWEEP_BACK) }
        }
      } finally {
        sweeping = null
        sweepCounts = null
        lastSweep = { objectVisits: counts.objectVisits, partVisits: counts.partVisits, shapeTests: counts.shapeTests, blockTests: counts.blockTests, shapeTested: [...counts.shapeTested], broadVisits }
      }
      return best
    },
    hostedSolids(id) {
      const im = impls.get(id)
      return im ? implSolidsOf(im) : null
    },
    sweepProbe() {
      return lastSweep
    },
    shoot(origin, direction, energy, caliber, source, round) {
      const extras: BallisticExtras = typeof round === 'number' ? { piercing: round } : round ?? {}
      return withCollapses(run(withBlow('ballistic', () => shootRay(origin, direction, energy, caliber, source, extras))))
    },
    disassemble(objectId, jointId, tool: ToolKind, dt) {
      const im = impls.get(objectId)
      if (im) return im.impl.disassemble ? im.impl.disassemble(jointId, tool, dt) : -1
      const o = getObj(objectId)
      const j = o.jointMap.get(jointId)
      if (!j || !j.spec.tools.includes(tool)) return -1
      if (j.st.open) return 1
      return run(() => {
        j.st.progress = Math.min(1, j.st.progress + (j.spec.seconds > 0 ? dt / j.spec.seconds : 1))
        if (j.st.progress >= 1 - 1e-9) j.st.progress = 1
        const step = Math.floor(j.st.progress * 10 + 1e-9)
        if (step > j.step || j.st.progress >= 1) {
          j.step = step
          emit({ ...base(o), type: 'disassemble_progress', joint: j.spec.id, tool, progress: j.st.progress })
        }
        if (j.st.progress >= 1) {
          j.st.open = true
          j.st.openedBy = 'tool'
          loosened(o, [j], 'tool')
          collapseCheck(o)
        }
        return j.st.progress
      }).value
    },
    take(objectId, partId): CarryHands | null {
      if (impls.has(objectId)) return null
      const o = getObj(objectId)
      const part = o.byId.get(partId)
      const hands = part?.spec.hands
      if (!part || !hands || isLost(part)) return null
      const holding = (o.byPart.get(partId) ?? []).filter((j) => !j.st.open)
      if (holding.length === 0 || holding.some((j) => !j.spec.tools.includes('hand'))) return null
      run(() => {
        for (const j of holding) {
          j.st.progress = 1
          j.st.open = true
          j.st.openedBy = 'tool'
        }
        loosened(o, holding, 'tool')
        collapseCheck(o)
      })
      return hands
    },
    workableJoints(objectId, tool) {
      const im = impls.get(objectId)
      if (im) {
        const spec = im.impl.describe()
        return im.impl.state().joints.filter((js) => {
          const j = (spec.joints ?? []).find((x) => (x.id ?? `${x.a}~${x.b}`) === js.id)
          return !js.open && !!j && (j.tools ?? JOINT_DEFAULTS[j.kind].tools).includes(tool)
        })
      }
      return getObj(objectId).joints.filter((j) => !j.st.open && j.spec.tools.includes(tool)).map((j) => j.st)
    },
    nearestJoint(objectId, point, maxDistance = 0.3, tool) {
      const im = impls.get(objectId)
      // Candidates: closed joints with their world position and whether `tool` can undo them.
      const cands: { st: JointState; d: number; ok: boolean }[] = []
      if (im) {
        const spec = im.impl.describe()
        for (const js of im.impl.state().joints) {
          if (js.open) continue
          const pos = implJointPos(im, js.a, js.b)
          const j = (spec.joints ?? []).find((x) => (x.id ?? `${x.a}~${x.b}`) === js.id)
          cands.push({ st: js, d: pos ? vec.distance(pos, point) : Infinity, ok: !!j && (j.tools ?? JOINT_DEFAULTS[j.kind].tools).includes(tool as ToolKind) })
        }
      } else {
        const o = getObj(objectId)
        for (const j of o.joints) {
          if (j.st.open) continue
          cands.push({ st: j.st, d: vec.distance(jointWorld(o, j), point), ok: tool ? j.spec.tools.includes(tool) : true })
        }
      }
      const pick = (only: boolean): JointState | null => {
        let best: JointState | null = null
        let bd = maxDistance
        for (const c of cands) {
          if (only && !c.ok) continue
          if (c.d <= bd) {
            bd = c.d
            best = c.st
          }
        }
        return best
      }
      return (tool ? pick(true) : null) ?? pick(false)
    },
    extinguish(objectId, partId, coolC = 200) {
      const im = impls.get(objectId)
      if (im) {
        run(() => im.impl.extinguish?.(partId))
        return
      }
      const o = getObj(objectId)
      run(() => {
        for (const p of partId ? [getPart(o, partId)] : o.parts) {
          if (isLost(p)) continue
          if (p.st.burning) {
            p.st.burning = false
            p.rt.jet = false
            emit({ ...base(o), type: 'extinguish', part: p.spec.id })
          }
          p.st.temperature = Math.max(ambient, p.st.temperature - coolC)
        }
        o.active = true
      })
    },
    setWind(next) {
      windOpts = { ...windOpts, ...Object.fromEntries(Object.entries(next).filter(([, v]) => v !== undefined)) }
      windCfg = resolveWind(windOpts)
      for (const o of objects.values()) {
        if (!o.hasStructure || o.spec.wind === false) continue
        o.wind ??= newWind(o)
        o.dirty = true
        o.active = true
      }
    },
    vent(objectId, partId, opening = {}) {
      if (impls.has(objectId)) return false
      const o = getObj(objectId)
      const p = getPart(o, partId)
      const c = p.spec.contains
      if (!c || isLost(p) || (p.st.liters ?? 0) <= 0) return false
      if (p.st.holes.some((h) => h.vent)) return true
      return run(() => {
        const wp = opening.point ?? partXf(o, p).c
        const wn = vec.normalize(opening.normal ?? [0, 1, 0])
        const hole: Hole = { point: objLocal(o, wp), normal: objLocalDir(o, wn), diameter: opening.diameter ?? VENT_DIAMETER, through: true, vent: true }
        p.st.holes.push(hole)
        if (p.st.holes.length > maxHoles) p.st.holes.shift()
        o.active = true
        emit({
          ...base(o), type: 'leak', part: partId, fluid: c.fluid, point: wp,
          direction: c.outflow ? vec.normalize(rotateVec(o.st.rotation, rotateVec(p.q, c.outflow))) : wn, rate: holeRate(hole, !!c.pressurized, c.viscosity), pressurized: !!c.pressurized,
        })
        return true
      }).value
    },
    seal(objectId, partId) {
      if (impls.has(objectId)) return 0
      const o = getObj(objectId)
      const p = getPart(o, partId)
      const before = p.st.holes.length
      p.st.holes = p.st.holes.filter((h) => !h.vent)
      o.active = true
      return before - p.st.holes.length
    },
    setLiters(objectId, partId, liters) {
      if (impls.has(objectId)) return
      const p = getPart(getObj(objectId), partId)
      if (!p.spec.contains) return
      p.st.liters = clamp(liters, 0, p.spec.contains.liters)
      getObj(objectId).active = true
    },
    update(dt) {
      if (!(dt > 0)) return []
      return run(() => {
        time += dt
        applyGroundLosses()
        const sources: Array<{ o: ObjRT; p: PartRT; flame: number }> = []
        // a snapshot per pass: objects born during a pass wait for the next, ones removed are skipped
        const all = updateScratch
        all.length = 0
        for (const o of objects.values()) all.push(o)
        for (let i = 0; i < all.length; i++) if (all[i].active) stepObject(all[i], dt, sources)
        all.length = 0
        for (const o of objects.values()) all.push(o)
        for (let i = 0; i < all.length; i++) if (all[i].soil && objects.get(all[i].id) === all[i]) stepSoil(all[i], dt)
        all.length = 0
        for (const o of objects.values()) all.push(o)
        for (let i = 0; i < all.length; i++) if (all[i].wind && objects.get(all[i].id) === all[i]) stepWind(all[i], dt)
        all.length = 0
        if (sources.length) {
          spread(sources, dt)
          igniteLeaksNearFire(sources, dt)
        }
        detonatePrimed(time)
        releaseFront()
        for (const im of [...impls.values()]) {
          if (!im.impl.update) continue
          for (const e of im.impl.update(dt) ?? []) emit(e.time === undefined ? { ...e, time } : e)
        }
      }).events
    },
    state: (id) => objects.get(id)?.st ?? impls.get(id)?.impl.state() ?? null,
    layers: (id, partId) => objects.get(id)?.byId.get(partId)?.spec.layers ?? [],
    anchoredParts: (id) => objects.get(id)?.parts.filter((p) => p.anchored && !isLost(p)).map((p) => p.spec.id) ?? [],
    fixedInPlace: (id) => {
      const o = objects.get(id)
      return !!o && o.spec.fixed === true && o.parts.some((p) => p.anchored && !isLost(p))
    },
    snapshot: (id) => {
      const st = objects.get(id)?.st ?? impls.get(id)?.impl.state()
      return st ? clone(st) : null
    },
    part: (id, partId) => objects.get(id)?.byId.get(partId)?.st ?? impls.get(id)?.impl.state().parts.find((p) => p.id === partId) ?? null,
    assemblyFlex(id, options) {
      const o = objects.get(id)
      if (!o) return null
      const lost = new Set(options?.lost ?? [])
      // the piece that keeps the object's id, and the parts that just went from it
      const kept = new Set(o.st.groups[0] ?? [])
      const framed = o.parts.filter((p) => lost.has(p.spec.id) || (kept.has(p.spec.id) && !isLost(p)))
      const ids = new Set(framed.map((p) => p.spec.id))
      const parts: FlexPart[] = framed.map((p) => ({
        id: p.spec.id,
        material: p.mat,
        dims: p.dims,
        position: p.pos,
        rotation: p.q,
        // a part that went is taken whole, as it was while it held
        mass: lost.has(p.spec.id) ? p.mass0 : p.st.mass,
        ...(p.spec.grain ? { grain: GRAIN_AXIS[p.spec.grain] } : {}),
        ...(p.spec.shape.kind === 'cylinder' ? { round: true } : {}),
      }))
      const joints: FlexJoint[] = o.joints
        .filter((j) => ids.has(j.spec.a) && ids.has(j.spec.b) && (!j.st.open || lost.has(j.spec.a) || lost.has(j.spec.b)))
        .map((j) => ({ a: j.spec.a, b: j.spec.b, kind: j.spec.kind, position: j.pos }))
      return assemblyFlex({ parts, joints, lost: [...lost], ...(options?.loads ? { loads: options.loads } : {}), ...(options?.friction !== undefined ? { friction: options.friction } : {}), ...(options?.linear ? { linear: options.linear } : {}) })
    },
    reset(id) {
      finishExplosions()
      const im = impls.get(id)
      if (im) {
        im.impl.reset?.()
        return
      }
      const o = getObj(id)
      dirtyHosted.delete(o)
      putObject(id, build(o.origin ?? o.spec, id, o.base.pos, o.base.rot))
    },
    on(type: DestructionEventType | '*', fn) {
      const known = listeners.get(type) ?? []
      if (!known.includes(fn)) listeners.set(type, [...known, fn])
      return () => {
        const current = listeners.get(type)
        if (current) listeners.set(type, current.filter((other) => other !== fn))
      }
    },
    serialize(): DestructionSnapshot {
      finishExplosions()
      return {
        version: 1,
        time,
        rng: rng.state(),
        counter,
        ...(tears > 0 ? { tears } : {}),
        objects: [...objects.values()].map(serializeObject),
        ...(impls.size
          ? { impls: [...impls.values()].map((im) => ({ id: im.impl.id, position: [...im.position] as Vec3, rotation: [...im.rotation] as Quat, data: im.impl.serialize?.() })) }
          : {}),
      }
    },
    serializeObject: (id) => {
      const o = objects.get(id)
      return o ? serializeObject(o) : null
    },
    loadObject(entry, id = entry.id) {
      finishExplosions()
      const existing = objects.get(id)
      if (existing) dirtyHosted.delete(existing)
      putObject(id, buildFromEntry(entry, id))
    },
    load(snap) {
      // the whole world is replaced: what an open blast would still do belongs to the world that goes
      cancelExplosions()
      if (snap.version !== 1) throw new Error(`unsupported snapshot version ${String(snap.version)}`)
      dirtyHosted.clear()
      objects.clear()
      slots.clear()
      objectsRevision++
      time = snap.time
      rng.set(snap.rng)
      counter = snap.counter ?? 0
      tears = snap.tears ?? 0
      for (const e of snap.objects) putObject(e.id, buildFromEntry(e, e.id))
      for (const e of snap.impls ?? []) {
        const im = impls.get(e.id)
        if (!im) continue
        im.position = [e.position[0], e.position[1], e.position[2]]
        im.rotation = [e.rotation[0], e.rotation[1], e.rotation[2], e.rotation[3]]
        if (e.data !== undefined) im.impl.load?.(e.data)
      }
    },
  }
  return world
}
