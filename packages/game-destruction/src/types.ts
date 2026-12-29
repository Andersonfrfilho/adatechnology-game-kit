/**
 * Public types of @adatechnology/game-destruction.
 *
 * The model is renderer-free. An object is an assembly of parts (simple shapes with a material) held together by joints. Materials decide what a
 * hit does: ductile parts dent and get holes, brittle parts crack and shatter, wood splinters, masonry crumbles, flammable parts ignite, char and
 * turn to ash, fusible parts melt and drip. Joints break under impulse or when their parts are destroyed (the object breaks apart), or are undone
 * with the right tool (the object is taken apart). The world reports everything as events that a renderer draws.
 *
 * Units: metres, kilograms, seconds, joules, degrees Celsius. Every random choice comes from the world seed, so the same inputs give the same
 * events on every machine (a LAN host can run the world and send only the inputs, or the events).
 */

import type {
  PartSettlement,
  CarryHands,
  BallisticExtras,
  ShelterOptions,
  BlastOptions,
  DamageType,
  DebrisKind,
  DestructibleImpl,
  DestructibleSpec,
  DestructionEvent,
  DestructionEventType,
  FractureStyle,
  IgnitionRules,
  JointState,
  MaterialId,
  ObjectState,
  PartState,
  SurfaceLayer,
  Quat,
  RayHit,
  HitResult,
  Hit,
  GroundLoss,
  SoilProfile,
  StructureRole,
  ToolKind,
  Vec3,
  WindExposure,
} from '@adatechnology/game-contracts'

// The contract types live in @adatechnology/game-contracts; they are re-exported so that no import from this package breaks.
export type {
  BallisticExtras,
  HitIgnition,
  ChainDelay,
  BendHinge,
  CarryHands,
  Crack,
  DamageStage,
  DamageType,
  DebrisKind,
  Dent,
  DestructibleImpl,
  DestructibleSpec,
  DestructionEvent,
  DestructionEventType,
  BlastCasing,
  BlastCharge,
  BlastOptions,
  BlastReport,
  ConfinementOptions,
  ExplosionChain,
  FragmentHitOptions,
  ShelterOptions,
  FluidKind,
  Fragment,
  FragmentMark,
  FractureStyle,
  Hit,
  HitResult,
  Hole,
  ImpactContract,
  JointKind,
  JointSpec,
  JointState,
  MaterialId,
  ObjectState,
  PartBreach,
  PartShape,
  PartSpec,
  PartState,
  PartStatus,
  PartSolid,
  PartUnits,
  Quat,
  RayHit,
  Reinforcement,
  TensionRebar,
  PileSpec,
  GroundLoss,
  PartSettlement,
  SoilLayer,
  SoilProfile,
  SoilState,
  StructureRole,
  SurfaceLayer,
  ToolKind,
  TunedMassDamper,
  Vec3,
  WindExposure,
  WindState,
} from '@adatechnology/game-contracts'

/** The elements a bed of thin fuel is made of. */
export interface FineFuel {
  /** Thickness of one element in metres (a leaf blade, a sheet, a cloth). */
  thicknessM: number
  /** Density of the element itself (kg/m^3); the material's density when omitted. */
  particleKgM3?: number
}

export interface MaterialThermal {
  /** Temperature at which the part catches fire. Omit for non-flammable. */
  ignitionC?: number
  /** Flame temperature while burning (default 800). */
  flameC?: number
  /** Fraction of the part's mass that can burn, 0..1 (wood 0.9, fabric 1, plastic 0.8). */
  fuelFraction?: number
  /** Burn speed in kg per second per square metre of surface (wood ~0.012, fabric ~0.05, foliage ~0.08). */
  burnRate?: number
  /** Thin fuel (leaves, paper, cloth): a loose bed of it burns through by its reaction velocity, not by its outer surface (see `fineFuelBurnFraction`). */
  fineFuel?: FineFuel
  /** Temperature at which the part starts to melt. Omit for materials that do not melt in game (wood, fabric). */
  meltC?: number
  /** Melt speed: fraction of the part per second per 100 °C above `meltC` (default 0.05). */
  meltRate?: number
  /** Heat transfer to touching parts, 0..1 (copper 1, steel 0.5, wood 0.05). */
  conductivity: number
  /** Temperature change per second per unit of heat input; lower means it heats and cools faster (default 1). */
  heatCapacity?: number
  /** Brittle parts crack when their temperature changes faster than this many °C per second (glass ~150). */
  thermalShockC?: number
  /** Smoke the material gives while burning (`black` for plastic and rubber). */
  smoke?: 'white' | 'grey' | 'black'
}

/**
 * How a material comes apart (`MaterialDef.splitForm`): `slivers` (solid wood: pointed splinters of many sizes along the grain, with
 * ragged ends), `plies` (plywood: thin splinters, and the veneer sheets peel apart in layers), `granules` (no grain: MDF and particle board in crumbly
 * lumps and dust, foam torn into lumps), `plates` (rigid plastic and paper: flat pieces cut by straight cracks with sharp corners), `strips` (cloth, leather,
 * rubber: ribbons torn along the threads, frayed at the ends and sagging), `sheets` (sheet metal: jagged pieces bent along a fold, never broken flat).
 */
export type SplitForm = 'slivers' | 'plies' | 'granules' | 'plates' | 'strips' | 'sheets'

/** What one kind of blow does to a material where it lands (`MaterialDef.hits`). */
export interface MaterialHit {
  /**
   * Pieces torn out at the point hit: `splinters` (solid wood, plywood: long thin pieces along the grain), `lumps` (pressed fibre such as MDF:
   * short crumbly pieces; tufts of foam), `strips` (cloth: long thin strips torn along the cut) or `none`. A round tears them out of the exit (and one in
   * three out of the entry), a blow out of the face it lands on.
   */
  tear?: 'splinters' | 'lumps' | 'strips' | 'none'
  /** Joules per torn piece (default 150). A blow weaker than one piece's worth tears nothing; a round always tears at least one. */
  tearJoules?: number
  /**
   * Joules per kilogram of a unit (`PartSpec.units`: a brick, a block of concrete) that knock it out of its part; blows of this kind wear the unit they
   * land on (and a little the ones around it) until one comes out (`chip`). Default `breach.chipEnergy` of the world.
   */
  unitJoules?: number
  /**
   * Joules of each blow that only scar the surface and wear no unit: a small round or a fist leaves a crater in concrete and takes nothing out, a heavy
   * round takes what it carries above this (default 0).
   */
  floor?: number
  /** The blow leaves a crater in the bare surface of the material (a `spall` with `layer` -1) where it lands, with its dust and chips. */
  crater?: boolean
  /** Where `unitJoules` and `floor` come from, and how far a source backs them. */
  source?: string
}

/**
 * Real bending strengths of a material, for blows on single parts (`bending.ts`). `yieldMPa`: yield strength of a ductile plate (mild steel 250); a blow
 * past the elastic limit bends a thin plate for good (`PartState.bend`). `ruptureMPa`: modulus of rupture of a wood (hardwood 100); a long piece snaps
 * across when the blow flexes it past the moment its section holds.
 */
export interface MaterialBending {
  yieldMPa?: number
  ruptureMPa?: number
  /** Modulus of elasticity in GPa (steel 200, ash 12). */
  elasticGPa?: number
  /** Share of a blow's energy that flexes the part; the rest moves it (steel 0.2: a heavy plate on a pivot, wood 0.4). */
  absorbed?: number
}

/** Read as it is when the world is made (`DestructionOptions.materials`) and never written after: the world remembers what it derives from a part's material. */
export interface MaterialDef {
  id: MaterialId
  /** Density in kg/m³ (used when a part has no `mass`). */
  density: number
  /** Structural hit points per kilogram. */
  hpPerKg: number
  /**
   * Energy in joules a projectile needs to go through 1 mm of this material. A projectile that carries more than `penetration * thicknessMm` goes
   * through and keeps the rest; one that carries less stops (dent, crack or lodge).
   */
  penetration: number
  /**
   * Which entry of `Hit.penetration` this material is measured by (`steel`, `concrete`, `brick`, `wood`; default its own id). A structural steel beam is
   * `steel`, an aluminium sheet is `steel` too, softwood is `wood`.
   */
  penetrationClass?: string
  /**
   * Millimetres of this material a round goes through for every millimetre of its `penetrationClass` reference in the table (default 1). Structural
   * steel (S235) is softer than the RHA the tables use, so 1.3; softwood against hardwood 1.5; aluminium against steel 3.
   */
  penetrationScale?: number
  /** 0 = brittle (glass), 1 = very ductile (soft steel). Ductile parts dent and bend before they break; brittle parts crack and shatter. */
  ductility: number
  /** How the part fails when its hp reaches 0. */
  fracture: FractureStyle
  /** Fragment size range in metres (default `[0.04, 0.2]`). */
  fragmentSize?: [number, number]
  /**
   * Largest grain of the aggregate the material is made with, metres: structural concrete is cast with gravel no. 1 (brita 1), 19 mm (NBR 7211 table 6; NBR 6118
   * 7.4.7.6 sizes the cover by it), mortar with sand up to 4.8 mm (NBR 7211 table 2). A crack runs round the grains it meets, not through them, so a broken face of
   * the material strays from a plane by about one grain: a renderer draws the lumps of it a bar still grips that rough. Omit for a material with no grain (it breaks
   * along planes).
   */
  aggregate?: number
  /**
   * How a wood-based material comes apart when it breaks and where a blow tears it (see `SplitForm`); the renderer draws its splinters, sheets and lumps
   * by it. Omit for a material that is not made of wood fibre.
   */
  splitForm?: SplitForm
  /**
   * A cellular material (foam), mostly air between its cell walls: a round that goes through a part of it leaves only the energy it took to cross it, as through a
   * hollow shell, and does not shred the part. Default false.
   */
  cellular?: boolean
  /**
   * Strain at break in tension (a fraction: 0.2 is 20 %). A sheet that stretches at least `ROUND_PASS_ELONGATION` before it breaks (woven cloth 15–30 %, leather
   * 30–60 %, rubber 300–700 %) parts its fibres round a bullet, as the cloth of a soft armour does: the round goes through and leaves in it only the work of
   * crossing it. One that stretches less (paper 1–3 %, ISO 1924-2) bursts and takes the whole shock. Default 0.
   */
  elongation?: number
  /**
   * Thickness of one sheet, in metres, for a material that comes in sheets (paper). A `tear` part much thicker than a sheet is a stack of them (a book,
   * a ream, a magazine) and comes apart as thin loose scraps (`Fragment.inner` for the pages) instead of slabs as thick as the part.
   */
  sheet?: number
  /**
   * What a blow of each damage type takes out of the material where it lands (the same blow does different things to different materials, and a shot
   * is not a punch). See `MaterialHit`.
   */
  hits?: Partial<Record<DamageType, MaterialHit>>
  /** How a thin plate of the material bends for good, or a long piece of it snaps, under a heavy blow. See `MaterialBending`. */
  bending?: MaterialBending
  /**
   * The grade of the material as the bars of a reinforcement (`PartSpec.reinforcement.material`): a reinforcing bar is not the structural plate its material bends as
   * (`bending.yieldMPa`), its yield is its grade's, with the standard that gives it (`source`). The bars of a cut or a crushed member hinge, kink and bow at it.
   */
  rebar?: {
    grade: string
    yieldMPa: number
    /** Least tensile strength of the grade (MPa): what a bar pulled until it tears holds at the most. */
    ultimateMPa: number
    /** Least elongation at the greatest force (a share): how far a bar stretches along its whole free run before it necks and tears. */
    uniformElongation: number
    source: string
  }
  /** Damage multipliers per damage type (default 1); `shelter` multiplies the resistance the material adds between a blast and a target (`blast.shelter`). */
  damageScale?: Partial<Record<DamageType | 'shelter', number>>
  /** Debris emitted on a hit that does not break the part. */
  hitDebris: DebrisKind
  /** Debris emitted when the part fractures. */
  breakDebris: DebrisKind
  /** A ballistic hit at a grazing angle (below this many degrees from the surface) ricochets; 0 = never (default 0). */
  ricochetDeg?: number
  thermal: MaterialThermal
  /** Hints for the renderer. Colours are `0xRRGGBB`. */
  visual?: {
    /** Colour a fully charred surface turns to (default 0x1a1410). */
    charColor?: number
    /** The material glows red to white when hot (metals, glass). */
    glows?: boolean
    /** Transparent (glass): cracks are drawn as a star on the surface. */
    transparent?: boolean
    /** Colour of the inside, for the inner fragments and the hit debris (the pages of a book under its cover); default the colour of the part. */
    innerColor?: number
    /** Colour of a whole unit of it (a fired brick), for the units a wall of laid units loses whole at its joints; default the colour of the part. */
    unitColor?: number
  }
  /** Free tags, e.g. `metal`, `organic`, `conductive`. */
  tags?: string[]
  /**
   * Stress in MPa at which a plate of the material fails under a blast: the yield stress of a ductile material (steel 250), the flexural strength of a brittle one (annealed glass 45,
   * masonry 0.4). With it the wave work on a part is turned into the share of the part it breaks (`failureWork`); without it the part takes the work at `DMG_PER_J`.
   */
  failureMPa?: number
  /**
   * Modulus of elasticity in GPa of a plate of the material failing under a blast: how far it bends at its failure stress, at most its thickness (`failureWork`); without it the plate
   * bends through its thickness. Grey cast iron 100 (ASTM A48 class 20 to 30: 69 to 117), vitreous china 70 (porcelain 67 to 150), glass 70, MDF 3 (EN 622-5 1.9 to 2.7, North
   * American mills 2.7 to 3.5). Masonry has none: elastic flexure is not how a wall holds, and with it a grenade breaks brick panels from 10 m. Its own field, not `elastic`: that one
   * also makes a frame of the material flex (`assemblyFlex`).
   */
  failureGPa?: number
  /**
   * Load a structural part of this material carries per square metre of cross-section, in kg (game-tuned: concrete 444 000, brick 40 000,
   * softwood 100 000, steel 2 000 000). Default 20 000. See `PartSpec.structure`.
   */
  compressive?: number
  /**
   * Engineering strengths of the material, in real units. When present they replace the game-tuned `compressive` for the capacity of the part and
   * turn on the bending model of beams and slabs (`tensileMPa`). See `MaterialStrength`.
   */
  strength?: MaterialStrength
  /** How the material carries a pull along its length, as a wire or a cable does (`MaterialTension`). */
  tension?: MaterialTension
  /** How stiff the material is: what a frame of parts of it gives by under its weight (`assemblyFlex`). Without it a part of the material is taken as rigid. See `MaterialElastic`. */
  elastic?: MaterialElastic
}

/**
 * Elastic moduli of a material, for the give of a frame of parts (spec 023; the source of each value is in its table 1). Wood is far stiffer along the grain than across
 * it: red oak 12 / 1.42 / 1.02, loblolly pine 12.3 / 1.17 / 1.0 (Wood Handbook, tables 5-1 and 5-3); steel 200 / 77, aluminium 69 / 26, soda-lime glass 70 / 29.
 */
export interface MaterialElastic {
  /** Modulus of elasticity in GPa: of an isotropic material, or along the grain of wood. */
  alongGPa: number
  /** Modulus of elasticity across the grain in GPa (wood); default `alongGPa`. */
  acrossGPa?: number
  /** Shear modulus in GPa: what the twist of a bar or a board is held by. */
  shearGPa: number
}

/**
 * Real tensile properties of a material drawn as a wire or a cable: a span hung between two points stretches by `elasticGPa` once it is pulled straight, and snaps
 * where its stress passes `ultimateMPa`. Hard-drawn copper 117 / 250, aluminium conductor (1350-H19) 69 / 170, mild steel strand 200 / 400.
 */
export interface MaterialTension {
  /** Modulus of elasticity in GPa. */
  elasticGPa: number
  /** Ultimate tensile strength in MPa: the stress the wire breaks at. */
  ultimateMPa: number
}

/**
 * Real strengths of a structural material (characteristic values). Concrete C25 (NBR 6118 / Eurocode 2): compressive 25, tensile 0.3 * fck^(2/3) = 2.56,
 * elastic 5600 * sqrt(fck) = 28 GPa. Clay brick masonry (Eurocode 6, fk = 0.55 * fb^0.7 * fm^0.3 with fb 4 MPa, mortar M5): compressive 2.35.
 */
export interface MaterialStrength {
  /** Characteristic compressive strength in MPa (fck of concrete, fk of a masonry wall). */
  compressiveMPa: number
  /** Mean axial tensile strength in MPa (fctm of concrete). Without it the material does not take part in the bending model. */
  tensileMPa?: number
  /** Modulus of elasticity in GPa (tangent at the origin, Eci, for the dynamic stiffness). */
  elasticGPa?: number
  /**
   * Masonry and plain concrete walls and pillars lose capacity with their slenderness and the unavoidable eccentricity of the load (`structure.masonry`).
   * Default true for materials tagged `masonry` that are not reinforced.
   */
  slender?: boolean
  /**
   * A piece of a case (`BlastCasing`) goes through this material only if the modified NDRC formula (`concretePerforation`) lets it as well as the linear rule. Set on
   * concrete, which the formula was fitted on; masonry stays on the linear rule.
   */
  ndrc?: boolean
}

/** Bending of beams, slabs, roofs and stairs (`DestructionOptions.structure.flexure`). Every number is configurable; the defaults are real values. */
export interface FlexureOptions {
  /** Off: beams and slabs are checked in compression only, as before (default true). */
  enabled?: boolean
  /** Roles the bending model applies to (default beam, slab, roof, stair). Only parts whose material has `strength.tensileMPa`. */
  roles?: readonly StructureRole[]
  /**
   * Which beams and slabs the bending model takes. `rebar` (default): those that declare their tension steel in `structure.rebar` (a ratio of 0 is
   * plain concrete). `reinforced`: also those with only a `reinforcement` cage, their steel taken from the cage. `all`: every one, and those with no
   * steel at all are plain concrete. The default leaves structures made before this model as they were.
   */
  scope?: 'rebar' | 'reinforced' | 'all'
  /** Factor alpha on the tensile strength for the cracking moment of a rectangular section, `Mr = alpha * fct * b * h^2 / 6` (NBR 6118 17.3.1: 1.5). */
  crackFactor?: number
  /** Yield strength of the tension steel in MPa when the part does not say it (500: CA-50, NBR 7480). */
  rebarYieldMPa?: number
  /** Cover from the tension face to the bar in metres when the part does not say it (0.03: NBR 6118 table 7.2, class II, beams). */
  cover?: number
  /**
   * Largest neutral axis depth over d of a ductile section (0.45: NBR 6118 14.6.4.3). Steel beyond it is taken as double reinforcement (it adds its
   * pull times `d - d'`).
   */
  neutralAxisLimit?: number
  /** Support rotation in degrees at which a reinforced member fails under a blast (10: PDC-TR 06-08, hazardous damage of RC beams and slabs). */
  failRotationDeg?: number
  /** Load factor of the equivalent one-degree-of-freedom system (0.64: Biggs 1964, simply supported, uniform load, elastic). */
  loadFactor?: number
  /** Mass factor of the equivalent system (0.50: Biggs 1964, same case). */
  massFactor?: number
  /** Joules per kilogram of TNT to turn a blast energy into a charge mass (4.184e6, the definition of the TNT equivalent). */
  tntJoules?: number
  /** Incident impulse coefficient in Pa s m / kg^(2/3): `i = impulse * W^(2/3) / R` (200: Sadovsky). */
  impulse?: number
  /** Reflected over incident impulse far from the charge (2: normal reflection of a weak shock). */
  reflection?: number
  /** Rise of the reflection near the charge, in m/kg^(1/3): the factor is `reflection + reflectionNear / Z` (4: about 4 at Z = 2, 6 at Z = 1). */
  reflectionNear?: number
  /** Smallest scaled distance in m/kg^(1/3) the impulse formula is used at; nearer, the breach model of the hit points takes over (0.5). */
  nearScaled?: number
}

/** Crushing of bearing walls and pillars of masonry or plain concrete (`DestructionOptions.structure.masonry`). */
export interface MasonryOptions {
  /** Unavoidable eccentricity of the load over the thickness (0.05: NBR 16868-1 and Eurocode 6 6.1.2.2): the capacity is times `1 - 2 * e`. */
  minEccentricity?: number
  /** Slenderness `h / t` at which the capacity reaches zero in `1 - (lambda / limit)^3` (40: NBR 16868-1 reduction factor R). */
  slendernessLimit?: number
  /** Share of the cross-section of concrete counted in the axial capacity of a reinforced pillar, `0.85 * fck` (0.85: NBR 6118 17.2.2). */
  concreteFactor?: number
}

/** What a soil is made of: decides the pile factors (Décourt-Quaresma) and the modulus correlation. */
export type SoilKind = 'clay' | 'silt' | 'sand' | 'gravel' | 'rock'

/** A soil class of the registry (`SOILS`, `soils.json`): real allowable pressures and stiffness. Add or override them with `soil.soils`. */
export interface SoilDef {
  id: string
  kind: SoilKind
  /** Allowable pressure of a shallow footing in kPa (NBR 6122 basic pressures); the soil gives way at `allowableKPa * soil.safety`. */
  allowableKPa: number
  /** SPT blow count N (NBR 6484), used for the pile resistance (Décourt-Quaresma). */
  spt: number
  /** Young's modulus in MPa (Teixeira & Godoy: `alpha * K * N`). */
  elasticMPa: number
  /** Poisson's ratio. */
  poisson: number
  /** Ultimate pile resistances in kPa when they do not come from `spt` (rock): end bearing at the tip and skin friction on the shaft. */
  pile?: { tipKPa?: number; skinKPa?: number }
}

/**
 * What ground taken away under a building does to it (`DestructionWorld.groundLoss`). Every number has a default; see `GROUND_LOSS_DEFAULTS`. The soil
 * under a footing bears through a zone that widens downward from the edge of the footing; a hole that cuts into that zone takes away its support there.
 */
export interface GroundLossOptions {
  /** Metres under the surface a part that rests on the terrain bears at: the shallow footing of a pillar or a wall of a house (default 0.5). */
  footingDepth?: number
  /** Horizontal metres the bearing zone of a footing widens per metre down (default 1: the 45 degree spread a hole beside it must not cut into). */
  spread?: number
  /** Metres of support lost under a point of a footing past which the point bears on nothing (default 0.05). */
  voidDepth?: number
  /** Most a part sinks where the ground under it slumps before it hangs on what is around it, metres (default 0.05). */
  maxSettlement?: number
  /**
   * Angular distortion (relative deflection of the wall over a metre, its rigid tilt taken off: Burland & Wroth 1974) at which an infill panel of a frame
   * (a `partition`) cracks (default 1/300) and is damaged (default 1/150): the panel-wall limits of Skempton & MacDonald (1956) and Bjerrum (1963).
   */
  crackDistortion?: number
  damageDistortion?: number
  /**
   * The same for a load-bearing wall (role `wall`, confined masonry), stiffer and more sensitive: it cracks at 1/500 (Bjerrum's limit where no cracking
   * is acceptable) and is damaged at 1/300 (default).
   */
  bearingCrackDistortion?: number
  bearingDamageDistortion?: number
  /** Share of its hit points a masonry part loses past its damage distortion (default 0.3; it never breaks from this alone). */
  distortionDamage?: number
  /** Longest void a ground beam bridges between supports, in beam depths (default 10: NBR 6118 sizes a beam's depth at about a tenth of its span); a cantilever half of it. */
  bridgeSpanDepth?: number
  /** Tension steel ratio of a concrete ground beam whose spec carries no rebar (default 0.004: two 10 mm bars in a 15 x 30 cm beam). */
  beamRebarRatio?: number
}

/** The soil model. Every number has a real default; see `SOIL_DEFAULTS`. */
export interface SoilOptions {
  /** Extra or overriding soil classes (merged over `SOILS` by id). */
  soils?: SoilDef[]
  /** Profile for objects with foundations whose spec has no `soil` (default none: only objects with `soil` bear on the ground). */
  site?: string | SoilProfile
  /** Global safety factor of a shallow footing: the soil gives way at this times the allowable pressure (3: NBR 6122). */
  safety?: number
  /** Global safety factor of a pile (2: NBR 6122); `pileLength` sizes with it. */
  pileSafety?: number
  /** Influence factor of a rigid footing in the elastic settlement `q B (1 - nu^2) Iw / E` (0.82: rigid square, Bowles). */
  rigidity?: number
  /** Depth under a footing, in footing widths, whose soil it bears on (2: the stress bulb of a square footing). */
  influence?: number
  /** Out-of-plumb of a building, radians (1/200: Eurocode 2 5.2 basic imperfection); it leans this way before any load. */
  imperfection?: number
  /** Footing cells per side for the contact pressure (default 4). */
  cells?: number
  /** Speed at which a yielding foundation sinks, in m/s of game time (0.05; the real thing takes hours to days). */
  sinkRate?: number
  /** Speed at which a yielding object leans further, in degrees per second of game time (1.5). */
  tiltRate?: number
  /** Width a footing has at least under a part that rests on a `terrain` foundation, metres (0.6: NBR 6122 minimum), unless the profile says. */
  footingWidth?: number
  /** Young's modulus of the piles in GPa when the material has no `strength.elasticGPa` (25). */
  pileElasticGPa?: number
}

/** A terrain roughness category of the wind profile (`wind.terrains`, `WIND_TERRAIN`): NBR 6123 table 1 and the roughness length. */
export interface WindTerrainDef {
  id: string
  /** Gradient height in metres: the profile stops growing above it. */
  zg: number
  /** Parameter `b` of the profile `S2 = b * Fr * (z / 10)^p`, by class of the building. */
  b: { A: number; B: number; C: number }
  /** Exponent `p` of the profile, by class. */
  p: { A: number; B: number; C: number }
  /** Roughness length in metres, for the turbulence intensity `1 / ln(z / z0)` (EN 1991-1-4 4.4). */
  z0: number
}

/**
 * The wind. Every number has a real default; see `WIND_DEFAULTS`. The fields of `WindExposure` are the defaults for every object; an object's
 * `DestructibleSpec.wind` replaces them for itself.
 */
export interface WindOptions extends WindExposure {
  /** Basic wind speed V0 in m/s: the 3 s gust at 10 m over flat open ground, 50-year return (NBR 6123 isopleths; 40). */
  speed?: number
  /** Direction the wind blows towards, in world space (the horizontal part is used; default `[1, 0, 0]`). */
  direction?: Vec3
  /** Air density in kg/m³ (1.226: `q = 0.613 V^2`). */
  airDensity?: number
  /** Lowest height the profile is evaluated at, metres (5: NBR 6123). */
  minHeight?: number
  /** Height of one slice of the building, metres (3). */
  bandHeight?: number
  /** Share of the gross stiffness the cracked structure keeps (0.8: NBR 6118 15.7.3). */
  stiffnessFactor?: number
  /** Share of the gross stiffness the cracked beams keep (0.4: NBR 6118 15.7.3); they set how much the columns of a frame resist. */
  beamFactor?: number
  /** Share of the span each side of the web that the slab adds to a beam as a flange (0.1: NBR 6118 14.6.2.2); 0 leaves the slab out of the frame. */
  flange?: number
  /** Drift limit, top deflection over height (1/500). */
  driftLimit?: number
  /** Factor on the wind in the strength checks of the parts and the overturning (1.4: NBR 8681 variable action). */
  loadFactor?: number
  /** Count the axial stiffness of the columns in the bending of the whole building (false: a frame of shallow beams does not act as a tube). */
  chord?: boolean
  /** Fraction of the design gust the 10-minute mean wind is (0.69: NBR 6123 chapter 9). */
  meanRatio?: number
  /** Gust factor Fr of each class (NBR 6123 table 1: 1, 0.98, 0.95). */
  gustFactor?: { A: number; B: number; C: number }
  /** Extra or overriding terrain categories (merged over `WIND_TERRAIN` by id). */
  terrains?: WindTerrainDef[]
  /** The gust in time: sines drawn from the Davenport spectrum (`components` of them up to `maxHz`, `scale` metres in `x = scale f / V10`, `seed` for the phases). */
  gust?: { components?: number; maxHz?: number; scale?: number; seed?: number }
  /** Seconds in which the recorded peak of the sway decays by a factor e (60). */
  peakDecay?: number
  /** Tuning of a tuned mass damper that gives no frequency: `den-hartog` (harmonic force) or `warburton` (random force). */
  tuning?: 'den-hartog' | 'warburton'
}

// ---------------------------------------------------------------------------------------------------------------------------------------------
// World
// ---------------------------------------------------------------------------------------------------------------------------------------------

/** Cost of one `sweepBox`, ray by ray (`DestructionWorld.sweepProbe`). */
export interface SweepProbe {
  /** Objects and hosted bodies each ray looked at (one per ray and object). */
  readonly objectVisits: number
  /** Parts each ray looked at, before their bounding sphere (one per ray and part). */
  readonly partVisits: number
  /** Parts each ray was tried against shape by shape (`rayShape`). */
  readonly shapeTests: number
  /** Blocks of the parts' grids (the ones still standing, the ones knocked out) a point of a ray was compared against, past a part's gaps (`PartState.chipped`). */
  readonly blockTests: number
  /** Objects and hosted bodies at least one part of which was tried shape by shape, in the order first tried. */
  readonly shapeTested: readonly string[]
  /** Objects the broad phase looked at before the rays (`DestructionOptions.broadPhase`): the ones the ray grid names near the sweep, 0 without a broad phase. */
  readonly broadVisits: number
}

export interface DestructionOptions {
  /** Extra or overriding materials (merged over `MATERIALS` by id). */
  materials?: MaterialDef[]
  /**
   * The most fragments of a case one cast ray may stand for when a blast qualifies more than `BlastCharge.maxRays` (default 8). Past it the fragments are left out: a case
   * with more than `maxRays x fragmentMaxWeight` qualifying pieces in a stratum delivers `fragmentMaxWeight x picked / qualifying` of their hit points.
   */
  fragmentMaxWeight?: number
  /** Seed for every random choice (default 1). */
  seed?: number
  /** Ambient temperature (default 20). */
  ambientC?: number
  /** Called for every event, in order. */
  onEvent?: (event: DestructionEvent) => void
  /** Maximum fragments in one `fracture` event (default 24). The renderer can draw fewer. */
  maxFragments?: number
  /**
   * World height in metres of the floor that loose things lie on (default 0; `-Infinity` for none): a plate that lies on it is not bent by a blow that drives it
   * into the floor, which dents it instead (`pressedAgainstFloor`).
   */
  groundHeight?: number
  /** Maximum dents kept per part; older nearby dents merge (default 24). */
  maxDents?: number
  /** Maximum holes kept per part (default 32). */
  maxHoles?: number
  /**
   * Most primed explosives that go off in one `update` (default: no cap). The rest wait, ordered by due time, then older object, then part
   * order, and go off in the next updates, so a long chain spreads over steps by count and not by the speed of the machine.
   */
  chainLinksPerUpdate?: number
  /**
   * Broad phase of the rays (default true): `sweepBox` first keeps only the objects and parts whose bounds the box can reach on its way, and every ray skips a
   * hosted body (a vehicle) whose box around all its parts it misses, before trying any of its parts or its `surfaceRay`. The hit is the same either way;
   * false tries every object and every hosted part for every ray, the reference the broad phase is measured against.
   */
  broadPhase?: boolean
  /** Distance at which a burning part heats parts of other objects, in metres (default 0.6). */
  fireSpread?: number
  /**
   * The structure solver. A slab or beam is held by the sum of the capacities of what it rests on: its load is shared among the supports that are
   * left, so losing columns moves the load to the rest and the structure falls when the capacity left (the sum) is less than the load.
   * The capacity of each part is `structure.capacity`, else the material's `compressive` (kg/m², in `MaterialDef`) times its section.
   */
  structure?: {
    /**
     * Multiplies every load before it is compared with the capacities: stress = `load * safetyFactor / capacity` (default 1). Above 1 the whole
     * structure is loaded harder than its capacities were sized for (a worn building, a weaker material); below 1 it has extra margin. It does not
     * change the capacities; to size them use `sizeStructure({ safety })`.
     */
    safetyFactor?: number
    /** Bending of beams and slabs: the tension face cracks, the steel carries the pull, a member without steel snaps. See `FlexureOptions`. */
    flexure?: FlexureOptions
    /** Crushing of bearing walls and pillars with slenderness. See `MasonryOptions`. */
    masonry?: MasonryOptions
  }
  /** The ground under objects that have `DestructibleSpec.soil` (or `soil.site`): settlement, tilt, bearing failure and piles. See `SoilOptions`. */
  soil?: SoilOptions
  /** What a crater, a slab that gave way or sand that slid under a building does to its foundations (`DestructionWorld.groundLoss`). See `GroundLossOptions`. */
  groundLoss?: GroundLossOptions
  /**
   * The wind of the world on every structure (default none: no wind). A lateral load that grows with height, the core and the frame that resist it, the
   * sway of the top and tuned mass dampers. See `WindOptions`.
   */
  wind?: WindOptions
  /**
   * What lights the flammable fluid that leaks from a container (a fuel tank, a jerrycan, a gas bottle). A round that goes through only makes a
   * leak; it lights it only when `Hit.ignition` (a spark on metal), `Hit.incendiary` or `Hit.tracer` say so, by the chance of the round weighed by
   * how full the container is; a burning part within `fireNear.radius` or a blast also lights it. See `IgnitionRules` of the contracts for every
   * number and its default.
   */
  ignition?: Partial<IgnitionRules>
  /** Breach of staged parts (see `PartSpec.breach`). */
  breach?: {
    /** Metres around a hit within which through damage adds up (default 0.55). */
    radius?: number
    /** Multiplier of the breach area a blast makes over a blow of the same damage: a blast loads the whole crater (default 6). */
    blastFactor?: number
    /**
     * Joules per kilogram of a unit (`PartSpec.units`: a brick, a block) that knock it out of its wall: shots and blows wear the unit they land on and
     * a little the ones around it, and a unit that took this much comes out (`chip` event). Default 200 (a 4 kg brick: two 9 mm rounds, one
     * rifle round), for a material with no value of its own (`hits.*.unitJoules`, which brick has for shots); 0 turns it off.
     */
    chipEnergy?: number
  }
  /**
   * Speed of the blast front in m/s. A glass part at distance `d` from an explosion breaks `d / blastFrontSpeed` seconds later, in `update`
   * (the speed of sound is 340). Default off: every part takes the blast at once.
   */
  blastFrontSpeed?: number
  /**
   * Defaults of every blast (`explode`, an explosive `hit`, a part that explodes); each call can override them. All off by default, and a world
   * with all of them off gives the results it always gave. See `ShelterOptions`, `FragmentHitOptions` and `ConfinementOptions`.
   */
  blast?: BlastOptions
}

export interface SizeStructureOptions {
  /** Stress every structural part has at rest after sizing (`load / capacity`), 0..1 (default 0.65). */
  safety?: number
  /** Stress at rest per structural role, over `safety` (a house: beams, slabs, roofs and stairs at 0.45 so they outlast a lost column). */
  safetyByRole?: Partial<Record<StructureRole, number>>
  /** Roles whose parts are removed one at a time by the redundancy check (default `['column']`; a house adds `'wall'`). */
  redundancyRoles?: readonly StructureRole[]
  /**
   * Redundancy target: when set, the capacity of a part is raised (never lowered) until losing any single part of `redundancyRoles` leaves every other
   * structural part at this stress or below, e.g. 0.97 (an N-1 design: the building stands with one column gone). Omit to skip the check.
   * Should be above `safety` and, to let the structure fall when a second column goes, below 1.
   */
  redundancy?: number
  /** Extra or overriding materials, the same list given to `createDestruction`. */
  materials?: MaterialDef[]
  /**
   * Bending options of the world the spec will go into (`DestructionOptions.structure.flexure`). Reinforced beams and slabs (a `reinforcement` cage
   * or `structure.rebar`) get the tension steel ratio they need: at rest at `safety` (per role) of their moment, and, with `redundancy`, after the loss
   * of any part of `redundancyRoles`. Steel is only added, never removed, and plain concrete stays plain.
   */
  flexure?: FlexureOptions
  /**
   * The wind the structure is designed for (the same `WindOptions` the world will have): each wall and column gets the capacity for its dead load
   * plus the factored axial force the wind adds to it, at `safety`, and a reinforced one that the wind pulls past its dead load gets bars thick enough
   * (to 40 mm) to hold the pull at `safety`. Beams and slabs do not change (the wind moment in the frame is not modelled).
   */
  wind?: WindOptions
}

/*
 * Notes on behaviour that the types cannot express:
 * - `leak` events carry the hole's world point, the outward normal as `direction`, and `rate` in litres per second; `PartState.liters` drops
 *   in `update` while the part has through holes.
 * - `state()` and `part()` return live views owned by the world. Do not mutate them; copy them if you need a snapshot.
 * - A part with `explodes` can be destroyed even if its material never fractures (`fracture: 'none'`); it then fractures as `snap`.
 */

export interface AddOptions {
  /** Object id (default a generated `obj_1`, `obj_2`...). */
  id?: string
  position?: Vec3
  rotation?: Quat
}

/** A blast begun with `DestructionWorld.beginExplosion`, run a few fragment rays at a time. */
export interface ExplosionJob {
  /** true once the blast is over: it ran to its end (its results are ready), or a step threw (`result()` throws it again). */
  readonly isDone: boolean
  /**
   * Runs the blast on: the blasts begun before it first (each to its end), then up to `rays` fragment rays of this one (at least 1), or, its rays all cast, up to
   * `waveParts` of the parts its wave reaches, nearest first (default all: the wave whole); the wave never starts in a call that cast rays. Returns `isDone`.
   */
  advance(rays: number, waveParts?: number): boolean
  /** What `explode` would have returned; throws while the blast is not done, and throws what a step threw. A job dropped by a throw is never advanced again (`advance` returns true). */
  result(): HitResult[]
}

export interface DestructionWorld {
  readonly materials: ReadonlyMap<MaterialId, MaterialDef>
  /** Add an object and return its id. */
  add(spec: DestructibleSpec, options?: AddOptions): string
  /**
   * Host an object whose behaviour a game module owns (see `DestructibleImpl`) next to the world's own objects. Returns its id (`options.id`, else
   * `impl.id`). Raycast, shoot, explode, hit, disassemble, extinguish, update, state, reset, remove and `on` route to it; its events go through the
   * same listeners in order. `splitGroup` on it throws.
   */
  register(impl: DestructibleImpl, options?: AddOptions): string
  remove(id: string): void
  has(id: string): boolean
  ids(): string[]
  /** Move an object (the renderer or physics owns transforms; keep the world in sync so world-space hits land). */
  setTransform(id: string, position: Vec3, rotation: Quat): void
  /**
   * Move a part's collision shape (raycast, hits, blast and joint distance) to an object-local pose; the part's spec is unchanged. Animations are
   * visual, so a host that plays a clip calls this every frame with `rest + clip offset`. `rotation` is Euler XYZ (radians), default none. For a
   * registered impl it forwards to the optional `DestructibleImpl.setPartPose` and otherwise only moves the world's raycast shape. Dents and holes
   * stay in object space.
   */
  setPartPose(objectId: string, partId: string, position: Vec3, rotation?: Vec3): void
  /**
   * Split a loose group into its own object (after a `detach`, when the renderer makes the piece a separate body). The parts move with their
   * state; the new object starts at the old object's transform. Returns the new id.
   */
  splitGroup(id: string, group: number, newId?: string): string
  /**
   * `splitGroup` for several loose groups at once (`groups`: distinct indices into the object's groups now, each > 0): each becomes its own object, in the
   * order given, with the ids and part states `splitGroup` would have given one after another, and what is left is built once instead of once per group (the
   * open joints it keeps for show may come in another order). Returns the new ids.
   */
  splitGroups(id: string, groups: readonly number[]): string[]
  /** Apply a hit to one object (to the part it lands on, or for `explosive`/`fire`/`heat`, to every part in `radius`). */
  hit(objectId: string, hit: Hit): HitResult
  /** Apply a hit to a known part (e.g. after the host's own raycast). */
  hitPart(objectId: string, partId: string, hit: Hit): HitResult
  /**
   * The object's own motion was stopped by a blow of `energy` J along `direction` (a loose piece landing, a piece thrown into a wall: the host's contact with what it met).
   * Every part is stopped with it, so each joint carries the inertia of the part it holds: laid masonry (units on `mortar`) lets go where that passes the bond of the
   * mortar (`strength.tensileMPa` of the masonry over the face the units share), and brickwork that lands hard comes apart into bricks and clumps. Nothing else is
   * damaged here (the blow on the part it landed on is a `hit`). An object still anchored that is no piece cut off another (`splitGroup`), or unknown, is left as it is. Returns the events.
   */
  stopMotion(objectId: string, energy: number, direction: Vec3, source?: string): DestructionEvent[]
  /**
   * A blast in world space against every object in range. With `options` (else `DestructionOptions.blast`) the blast can be sheltered by what
   * stands in the way, throw the fragments of what it breaks and gain pressure in an enclosed volume; each `HitResult.blast` says what it did to
   * that target, and a `blast` event sums it up.
   */
  explode(point: Vec3, energy: number, radius: number, source?: string, options?: BlastOptions): HitResult[]
  /**
   * The same blast as `explode`, resumable: nothing runs until `advance`, which casts the fragments of the case (`BlastCharge.casing`) a fixed number of rays per call and
   * then runs the wave, in calls of its own, a fixed number of the parts it reaches per call (all by default). Run to its end with nothing else in between, it emits the same events and leaves the same state and results as `explode`, for
   * any number of rays per call (the blast is the same operation, cut). A blast begun while another is open waits for it and never runs inside it; any other operation of
   * the world (`explode`, `shoot`, `hit`, `update`, `add`, `serialize`...) first runs every open one to its end (counted in `explosionProbe`). Inside an operation (a listener of an event) it runs whole at once, as
   * `explode` there does. The host that spreads it over frames holds the simulation meanwhile (`game-runtime`'s `holdFixed`).
   */
  beginExplosion(point: Vec3, energy: number, radius: number, source?: string, options?: BlastOptions): ExplosionJob
  /** Drops every open `beginExplosion` where it stands: nothing more of it runs and its `result()` throws. For a host clearing or replacing its world (`load` does it itself). */
  cancelExplosions(): void
  /**
   * The share (0..1) of a blast at `point` that reaches `target` through what stands between them: every part the straight line crosses lets
   * `exp(-r / k)` through (`ShelterOptions`; `r` the hit points of the slab per square metre), a broken part or a hole lets it all by. Always on, whatever
   * `BlastOptions.shelter` says: the shove of a blast (people, the player, loose things) is blocked by cover in every room. `ignore` lists objects that never
   * block (the explosive itself, the body being shoved).
   */
  blastReach(point: Vec3, target: Vec3, options?: { readonly ignore?: readonly string[]; readonly shelter?: ShelterOptions }): number
  /** Cost of the last `explode`: parts in range of the broad phase (`partsTested`) and those whose bounding sphere the blast reached (`partsNear`). */
  blastProbe(): { partsTested: number; partsNear: number }
  /** Open explosions (`beginExplosion`) an operation of the world ran to their end before itself, since the world was made: what a host spreading blasts over frames lost to them. */
  explosionProbe(): { finishedByOperation: number }
  /** Times the world has solved the load path of an object (`solveStructure`) since it was made: inside an operation, once per object it changed and at each read of it. */
  structureProbe(): { solves: number }
  /** Times `revealHostedIn` ran (`runs`) and objects whose hosted parts were checked (`objects`) since the world was made. */
  hostedProbe(): { runs: number; objects: number }
  /** Cost of the last `sweepBox` (`SweepProbe`). */
  sweepProbe(): SweepProbe
  /**
   * Ground was taken away under the world (a crater, a slab that gave way, sand that slid; `GroundLoss` of the contracts). The terrain reports it while a
   * blast is being resolved, so it is queued and applied at the start of the next `update`: every object whose foundations bear over the disc settles,
   * cracks or loses its support there (`subside` events), and what is left without a load path falls (`collapse`).
   */
  groundLoss(loss: GroundLoss): void
  /**
   * A broad phase from outside (the physics engine) for the rays of the world: before a ray reads an object's parts it asks whether the object may be met; the answer only
   * leaves objects out, so the hit is still the drawn surface the world tests. Null (the default) tries every object by its bounding sphere, as always.
   */
  setRayBroadPhase(broadPhase: RayBroadPhase | null): void
  /**
   * The drawn surface of the parts, from the host that draws them (the renderer): a round (`shoot`, and the pieces a blast throws) that meets a part's shape asks it where the drawn
   * surface is along the ray inside the shape. The shape only says where to look (a round post is a box, a pipe bent over is the box around its bend): the hit is where
   * the surface is, with its normal, and a ray that crosses only the air of the shape passes on. Null (the default) takes the shape as the surface.
   */
  setSurfaceTracer(tracer: PartSurfaceTracer | null): void
  /** Raycast against every part shape (world space). `options` leaves out what a query has no use for (loose pieces, small objects) before testing it. */
  raycast(origin: Vec3, direction: Vec3, maxDistance?: number, options?: RaycastOptions): RayHit | null
  /**
   * `raycast` writing its hit into `out` (arrays the caller keeps) instead of a new object: for a query asked many times a frame (the air asks once per puff of smoke).
   * True with a hit; false leaves `out` as it was.
   */
  raycastInto(origin: Vec3, direction: Vec3, maxDistance: number, out: RayHitInto, options?: RaycastOptions): boolean
  /**
   * The first thing a world-axis box meets moving `distance` metres along `direction`, or null: a grid of rays leaves its leading faces, no gap wider than `spacing`
   * (default 0.2 m). `ignore` is the object that is moving. What the box already overlaps does not stop it, so it can always back out.
   */
  sweepBox(box: { readonly min: Vec3; readonly max: Vec3 }, direction: Vec3, distance: number, options?: { readonly ignore?: string | readonly string[]; readonly spacing?: number }): RayHit | null
  /**
   * The parts of a hosted body (`register`: a vehicle) still on it, as boxes turned as the body holds them (world): what a physics engine collides with in its
   * place, since its drawn meshes are its own module's. The same list until a part breaks, comes off, is posed or the body moves. Null for an id that is not a
   * hosted body.
   */
  hostedSolids?(id: string): readonly HostedSolid[] | null
  /** Ballistic shot: raycast, hit, and continue through with the exit energy (up to 4 objects/parts). */
  shoot(origin: Vec3, direction: Vec3, energy: number, caliber: number, source?: string, round?: number | BallisticExtras): HitResult[]
  /**
   * Work on a joint with a tool for `dt` seconds (call every frame while the player holds the button). Returns the progress 0..1, or -1 when the
   * tool cannot undo this joint. At 1 the joint opens (`detach` with `by: 'tool'`).
   */
  disassemble(objectId: string, jointId: string, tool: ToolKind, dt: number): number
  /** Joints of an object that `tool` can undo now (open joints excluded). */
  workableJoints(objectId: string, tool: ToolKind): JointState[]
  /**
   * Takes a part off its object by hand (a book off its shelf): the part must say how many hands carry it (`PartSpec.hands`) and every closed joint of it must be
   * one a hand undoes (`resting`). They open at once (`detach` with `by: 'tool'`) and the part becomes a loose group, which the renderer makes a piece of its own.
   * Returns the hands it takes, or null when it cannot be taken (no `hands`, a joint a hand cannot undo, already loose, destroyed, a hosted body).
   */
  take(objectId: string, partId: string): CarryHands | null
  /**
   * Joint nearest to a world point (for "aim at the screw"). With `tool`, the nearest open-able joint that tool can undo within `maxDistance`
   * wins; only when none qualifies does it fall back to the nearest joint of any kind.
   */
  nearestJoint(objectId: string, point: Vec3, maxDistance?: number, tool?: ToolKind): JointState | null
  /** Put out fire on a part or the whole object, and cool it by `coolC` (default 200). */
  extinguish(objectId: string, partId?: string, coolC?: number): void
  /** Advance fire, heat transfer, cooling, melting, leaks and delayed explosions. */
  update(dt: number): DestructionEvent[]
  /**
   * The object's LIVE state: the same object the world mutates every update (parts, joints, groups). Treat it as read-only and change the world only
   * through the API (`hit`, `disassemble`, `setLiters`...). Do not keep it across frames to compare "before" and "after": use `snapshot`.
   */
  state(id: string): ObjectState | null
  /**
   * The parts that hold the object to the world now: anchored by its spec (`PartSpec.anchored`: set in the ground, fixed to a wall), not lost and not let go by the
   * ground under them (`groundLoss`). An object with one stands by its own load path, so a host never makes it a loose body for having lost its feet. Empty for an
   * unknown object or a registered impl.
   */
  anchoredParts(id: string): string[]
  /**
   * Whether the object is fixed where it was laid (`DestructibleSpec.fixed`: a pole set in the ground, a mast clamped to a wall) and still has an anchored part
   * (`anchoredParts`): what is left of it stands by its own load path, so a host never lets it go as a loose body for having lost its feet. False for an unknown object.
   */
  fixedInPlace(id: string): boolean
  /** The part's LIVE state (see `state`): read-only, mutated by the world. */
  part(id: string, partId: string): PartState | null
  /**
   * How the frame of an object's parts gives under its own weight (`assemblyFlex`, spec 023): the parts of the piece that keeps the object's id and the joints still closed
   * between them, with `lost` (ids of parts that went just now, and the joints that opened with them) as what it stood with before. `loads` are what rests on it (object
   * frame). Null for an unknown object or a registered impl, and when the kernel cannot tell (a material without `elastic` data, fewer than three feet holding).
   */
  assemblyFlex(id: string, options?: { lost?: readonly string[]; loads?: readonly FlexLoad[]; friction?: number; /** @internal What the frame is solved with (a test's dense matrix). */ linear?: FlexLinear }): AssemblyFlex | null
  /**
   * The coats over a part's core as its spec gives them (`PartSpec.layers`; a `spall` event's `layer` indexes them), so a renderer draws a coat that tears
   * (cloth) torn and one that flakes (plaster) as a patch. Empty for a part with none, an unknown part or a registered impl.
   */
  layers(id: string, partId: string): readonly SurfaceLayer[]
  /**
   * Joules per kilogram a blow of this kind takes to break a piece of the material out of what holds it, or a loose piece of it apart (`hits[kind].unitJoules`, else the world's
   * `breach.chipEnergy`): the rule the units of a wall break by, for a renderer that breaks the debris it holds the same way.
   */
  breakJoules?(material: MaterialId, kind: 'ballistic' | 'blunt'): number
  /** A deep copy of the object's state at this moment: safe to keep, compare and mutate. Null for an unknown id. */
  snapshot(id: string): ObjectState | null
  /** Repair an object to its spec (test benches use it for "reset"). */
  reset(id: string): void
  on(type: DestructionEventType | '*', fn: (event: DestructionEvent) => void): () => void
  /** Plain JSON of every object (spec + state + transform) and the rng state. */
  serialize(): DestructionSnapshot
  load(snapshot: DestructionSnapshot): void
  /** One object as `serialize` writes it (spec, state with its damage, runtime), or null for an unknown id: the object can be taken out of the world and put back later with `loadObject`. */
  serializeObject(id: string): DestructionSnapshot['objects'][number] | null
  /** Puts an object back from `serializeObject` with all its damage (under `id`, default the one it had; an object with that id is replaced). Its transform is the saved one: `setTransform` moves it. */
  loadObject(entry: DestructionSnapshot['objects'][number], id?: string): void
  /**
   * Fill or empty a container part (`PartSpec.contains`); `liters` is clamped to `[0, contains.liters]` of its spec. Used by fluid simulations
   * that drain or refill the part. Does nothing when the part has no `contains`.
   */
  setLiters(objectId: string, partId: string, liters: number): void
  /**
   * Opens a through opening of `diameter` metres (default 8 mm) in a container part (`PartSpec.contains`) at a world point, as a valve or a tap does: the part leaks like it does from a bullet hole
   * (a `leak` event, the level drops in `update`, gas lights from a flame and then burns or goes off by its `explodes.chain`) but nothing is damaged and no `hole` event is sent. `point` defaults to the part's
   * centre and `normal` (the way the fluid leaves) to up. Returns false when the part holds nothing, is lost or the object is a registered impl; true when it is open (also when it already was).
   */
  vent(objectId: string, partId: string, opening?: { point?: Vec3; normal?: Vec3; diameter?: number }): boolean
  /** Closes the openings `vent` made in a part; returns how many it closed. The leak stops (a gas jet that is burning goes out when the level reaches zero or the fluid no longer flows). */
  seal(objectId: string, partId: string): number
  /**
   * Change the wind of the world (`DestructionOptions.wind`) while playing: its speed and the direction it blows towards. Turns the wind on when the
   * world was made without it.
   */
  setWind(wind: { speed?: number; direction?: Vec3 }): void
  /** Seconds since creation. */
  readonly time: number
}

/** Internal bookkeeping of a part that is saved with the world so that a loaded world continues identically. Treat as opaque. */
export interface PartRuntime {
  /** Last melt fraction reported in a `melt` event. */
  meltEmitted: number
  /** Seconds since the last `drip`. */
  dripT: number
  /** Temperature at the end of the previous update (thermal shock). */
  prevTemp: number
  /** Seconds left before another thermal crack is allowed. */
  shockT: number
  /** A leaking flammable fluid is burning on this part. */
  jet: boolean
  /** A spark, a flame or a blast reached the flammable fluid that leaks from this part: it burns (or goes off) at the next update. */
  lit?: boolean
  /** Seconds left before the next `stress` event. */
  stressT?: number
  /** World time at which a primed explosive part goes off (`explodes.chain`). */
  chainDue?: number
  /** Patches of surface layers that came off (`layers.ts`). */
  spalls?: Array<[number, number, number, number, number, number]>
  /** Through damage so far: `[x, y, z, area]` in object space, newest last. */
  breach?: Array<[number, number, number, number]>
  /** Energy each unit of the part took so far (`breach.chipEnergy`), by its index in the unit grid; -1 when the unit came out. */
  chips?: Record<number, number>
  /** Face area (m²) the craters of shots took out of each unit so far, by its index in the unit grid: the rest of a unit comes out past `CRATER_SPENT`. */
  craters?: Record<number, number>
  /** Share of the section of a reinforced member the shots took out so far, by band along its length (`MEMBER_BAND` from its negative end). */
  bands?: Record<number, number>
  /** Metres of the section's perimeter the holes took out of a thin tube (a pipe, a mast's stretch): past `SHELL_SEVER_SHARE` of it the tube is cut there. */
  shellCut?: number
  /** Concrete each unit of a reinforced member lost to craters (m³), by unit index: what of it is cover goes out of the section when the unit comes out. */
  cellWear?: Record<number, number>
  /**
   * Metres the craters of rounds dug into each unit of a reinforced part (by unit index), the scab of the far face counted when a round went through: the unit
   * comes out when they reach across it (`ROUND_CRATER_CALIBRES`).
   */
  cellDug?: Record<number, number>
  /** The bars of a reinforced member that rounds cut through where its section was cut (indices into its `rebarBars`): the hinge across the cut holds only the rest. */
  severedBars?: number[]
  /**
   * The bars of a reinforced member a blow kinked out of line where it crushed the concrete off them (`crushMember`; indices into its `rebarBars`, one list for the pieces
   * a cut parted): a kinked bar has buckled, so it carries no compression across the cut, but it is not cut and still holds what hangs on it in tension.
   */
  bentBars?: number[]
  /**
   * Joules of bending each bar of a reinforced member took from blows that bared it and had too little left to kink it (`crushMember`), by bar index, one record for the
   * pieces a cut parted: the next blow there kinks it with what the bar still lacks.
   */
  barWork?: Record<number, number>
  /**
   * The stretches of bars of a reinforced member that the blast of a charge bared and did not cut left bowed (`barBowOf`), in the object's frame: the point of the bar
   * nearest the charge (`base`), the bar's way (`axis`), the way it was pushed (`push`, across it), the bare span bowed (`span`, m) and the bow at its middle (`bow`, m).
   * A bar buckles sooner across a cut inside its bowed stretch (Perry-Robertson), and is drawn bent there. One list for the sides a cut parted (`partAtCut`).
   */
  barBow?: Array<{ readonly base: Vec3; readonly axis: Vec3; readonly push: Vec3; readonly span: number; readonly bow: number }>
  /**
   * The free ends of bars a cut had already parted when a blast reached them (`curlTurn`), in the part's own frame (it goes where the piece goes): a point of the bar (`line`), the way from where the concrete
   * grips it to its torn end (`toMouth`) and the turn the blast left on it (`turn`, radians, its way the way it bent, across the bar), spread over the free stretch as it is drawn.
   */
  /**
   * The ends of this member (along its axis, part frame, and the way out there) where a joint to the next piece of it, as cast, opened (`mouthsOf`): its bars tore across.
   * Kept on the part: the piece across may leave the object.
   */
  mouths?: Array<{ readonly at: number; readonly sign: 1 | -1; readonly joint: string }>
  barCurl?: Array<{ readonly line: Vec3; readonly toMouth: Vec3; readonly turn: Vec3 }>
  /** Height (object frame) of the cut through this member whose last bar went (`dropAboveCut`): nothing of it, concrete or steel, stands above it any more. */
  cutThrough?: number
  /** The plastic hinges across a cut through this part (`yield`): the joint each was on, its point and lean (object frame) and the moment it holds; kept on the part, which stays when what leaned on it leaves the object. */
  hinges?: Array<{ joint: string; point: Vec3; toward: Vec3; moment: number; /** Newtons that rested on the cut when it gave (`barsMoment`). */ weight?: number }>
  /** Places of a reinforced member whose cover the shots took off (part space): its bars show there although no unit came out. */
  bared?: Array<{ center: Vec3; size: Vec3 }>
  /**
   * Blocks of a cast member (indices into its unit grid) that the crack of a cut ran round a bar (`breakRagged`): out of the concrete, so the bar is bare across them
   * (`bareRuns`), but still gripped by the bar they were cast on (Tepfers 1979), drawn on it (`expose` lumps) and moved with it where it bows.
   */
  clinging?: number[]
  /**
   * The piece of concrete each block of `clinging` is part of (same order): blocks of one blow on one bar whose joint the blow did not crack (`grippedByBars`) are
   * one piece, drawn as one lump; a block on its own has a piece of its own.
   */
  clingingPiece?: number[]
  /**
   * The concrete each block of `clinging` left on its bar (same order; part frame), where the blow threw the rest of the block (`bondShells`): the bond zone round a bar
   * (its ribs and a cover round it), smaller than the block. `null` where the whole block hangs.
   */
  clingingBox?: Array<{ center: Vec3; size: Vec3 } | null>
  /** Mass in kg that left the part in a breach. */
  removed?: number
  /** Damage taken by each band across a long wooden part (`splinter`), by band index from its negative end: the band that runs out breaks it there. */
  cuts?: Record<number, number>
  /** Where along its long axis (part space) the part broke across (`cuts`). */
  cutAt?: number
  /** Joules of blunt blows a thin ductile sheet (a casing, a slat) took so far: it rips when they add up to the work of tearing it (`SHEET_TEAR_MAX`). */
  sheetWork?: number
  /** Plastic rotation in radians a reinforced beam or slab took in bending (blasts add it up; `flexure.failRotationDeg` breaks it). */
  hinge?: number
  /** Largest angular distortion the ground taken from under its support gave this part so far (`groundLoss`): it cracks again only past it. */
  distortion?: number
  /**
   * Stretches where the part broke and no longer bears what rests on it (a bond beam over the opening of a wall that lost its ground): `[axis, from,
   * to]`, object-local metres along x (0) or z (2).
   */
  broken?: Array<[number, number, number]>
}

/** Opaque bookkeeping of an object (see `PartRuntime`). `joints` holds the last disassembly step reported per joint id. */
/** One part along a precise ray, for the host that draws it (`DestructionWorld.setSurfaceTracer`): the ray's span inside the part's shape, `near` to `far` metres from `origin`. */
export interface PartSurfaceQuery {
  readonly object: string
  readonly part: string
  readonly origin: Vec3
  /** Unit length. */
  readonly direction: Vec3
  readonly near: number
  readonly far: number
}

/** Where a ray meets the drawn surface of a part: metres from the ray's origin, and the world normal of the face, against the ray. */
export interface PartSurfaceHit {
  readonly distance: number
  readonly normal: Vec3
}

/**
 * The drawn surface of a part along a ray (`DestructionWorld.setSurfaceTracer`): the hit inside the span, null when the drawing of the part is not there (the ray crosses
 * only the air of its shape), undefined when the host does not draw the part by itself (the shape stands for it).
 */
export type PartSurfaceTracer = (query: PartSurfaceQuery) => PartSurfaceHit | null | undefined

/** What the engine tells the world about one ray (`DestructionWorld.setRayBroadPhase`). */
export interface RayBroadPhase {
  /** Prepares the answer for a ray; false when it cannot tell (an endless ray): then every object is tried. Called once per ray, before `mayMeet`. */
  begin(origin: Vec3, direction: Vec3, maxDistance: number): boolean
  /** Whether the object may be met by the ray `begin` was given: true for any object the engine knows nothing about, false only for one it proves out of the ray's way. */
  mayMeet(objectId: string): boolean
  /**
   * Lets the world visit only the objects the ray may meet instead of asking `mayMeet` of each: the engine's answer is exact for the objects it covers (`met` after `begin`, `covers`
   * says whether the engine holds every part of an object), and `revision` changes whenever a `covers` answer may have. The world tries every object that is not covered, and visits
   * them all in its own order, so the hit is the same as with `mayMeet`.
   */
  readonly candidates?: {
    met(): readonly string[]
    covers(objectId: string): boolean
    revision(): number
  }
}

/** What a `DestructionWorld.raycast` leaves out before testing it, so the ray never reads its shapes. Nothing by default. */
/** What `raycastInto` writes: the first hit of a ray, in arrays the caller keeps. `terrain` as `RayHit.terrain`. */
export interface RayHitInto {
  object: string
  part: string
  readonly point: [number, number, number]
  readonly normal: [number, number, number]
  distance: number
  terrain: boolean
  /** The ray met a hosted body's proxy (`RaycastOptions.bodies: 'proxy'`), always from outside it; written by `raycastInto` on every hit. */
  proxy?: boolean
}

export interface RaycastOptions {
  /** Leaves out the loose pieces: the objects `splitGroup` made of what came off, whatever their size. A part that fell but is still part of its object (`collapsed`) still counts. */
  readonly skipLoose?: boolean
  /** Leaves out every object whose bounding sphere has a smaller radius (metres). The parts of a larger object always count. Registered impls are never left out. */
  readonly minObjectRadius?: number
  /** Parts the ray passes through as if absent (an impl's part too): from inside one it answers what is past it. */
  readonly ignoreParts?: readonly RaycastPartRef[]
  /**
   * The ray stands for a body flying (a thrown grenade, a launched round): it strikes the core behind the cover a member lost and the bars standing across
   * a cut, where the rays of sight and aim (and a round, which cuts the bars it meets) go on through the gap.
   */
  readonly body?: boolean
  /** The rays of one pass (the steps of the air in one frame, nothing moving between them) carry the same number, handed on to a hosted body's `SurfaceRay.pass`; such a ray
   * asks the world's own grid, never the engine's broad phase (`setRayBroadPhase`). */
  readonly pass?: number
  /**
   * How a hosted body with a proxy (`DestructibleImpl.proxy`: a vehicle) answers the ray. `'drawn'` (the default): its parts, then its drawn surface. `'proxy'`:
   * the few boxes of its proxy, from outside only (a ray that starts inside one meets none of the body), the hit naming no part (`''`) and passing `ignoreParts`
   * by. `'none'`: the body is left out. A body without a proxy (the ground) answers as drawn whatever this says.
   */
  readonly bodies?: 'drawn' | 'proxy' | 'none'
}

/** One part of one object, as a ray hit names it. */
export interface RaycastPartRef {
  readonly object: string
  readonly part: string
}

export interface ObjectRuntime {
  /** The object is a piece `splitGroup` cut from another (see `RaycastOptions.skipLoose`). */
  loose?: boolean
  parts: Record<string, PartRuntime>
  joints: Record<string, number>
  /** Parts of groups that already reported a `collapse`. */
  collapsed?: string[]
  /** Permanent settlement of the soil under each footing cell or pile that yielded (`DestructibleSpec.soil`), metres. */
  soil?: Record<string, number>
  /** Parts anchored in the spec that lost the ground under them (`groundLoss`): they no longer hold. */
  unanchored?: string[]
  /** Sway of the top and of the tuned mass damper: `[x, v, y, w, peak]` (displacement and velocity of the building, of the damper, recorded peak). */
  wind?: [number, number, number, number, number]
}

export interface DestructionSnapshot {
  version: 1
  time: number
  rng: number
  /** Counter for generated object ids (`obj_1`...). */
  counter?: number
  /** Running number of the torn pieces (`Fragment.id` of splinters, lumps and strips). */
  tears?: number
  objects: Array<{ id: string; spec: DestructibleSpec; state: ObjectState; runtime?: ObjectRuntime }>
  /** Registered impls: transform and `serialize()` data. `load` restores them into impls registered under the same ids. */
  impls?: Array<{ id: string; position: Vec3; rotation: Quat; data?: unknown }>
}

/**
 * One part of a hosted body as a box turned as the body holds it (world): what a physics engine collides with in its place. A drawn piece (`DestructibleImpl.colliders`)
 * carries its part id as `key` and, where no box fits it, its triangles (`mesh`) with the box around them as the box.
 */
export interface HostedSolid {
  readonly center: Vec3
  readonly half: Vec3
  readonly rotation: Quat
  readonly key?: string
  readonly mesh?: HostedMesh
  /**
   * Of a vehicle's body (`DestructibleImpl.collidesAs`): `piece` for one of its drawn pieces, `standIn` for one box of its proxy, held as well so another vehicle's hull and
   * what flies off a blast meet these boxes and not the pieces.
   */
  readonly vehicle?: 'piece' | 'standIn'
}

/**
 * Triangles of a hosted part. With `frame` the vertices are in that frame (the body's: where it is and how it is turned, world), the same array while the piece does not change,
 * so a body that only moved (a car thrown up by its own tank) is the same triangles at a new place; without it they are in world space.
 */
export interface HostedMesh {
  readonly vertices: Float32Array
  readonly indices: Uint32Array
  readonly frame?: { readonly position: Vec3; readonly rotation: Quat }
}

/**
 * A symmetric positive matrix of a frame as `assemblyFlex` keeps it: only its lower half, the diagonal entry `i` at index `i` of the values. The kernel has one of its own
 * (sparse); this is what a test gives it to solve the same frame with a dense one and compare.
 * @internal
 */
export interface FlexMatrixShape {
  /** The rank each node is numbered with: its six degrees of freedom are `6 * rank` to `6 * rank + 5`. */
  readonly order: Int32Array
  /** Numbers a matrix of this shape takes. */
  readonly size: number
  /** The rows from here on are the only ones the feet change: the rows before are factored once (`factor(k, 0, head)`), these every time the feet that hold change. */
  readonly head: number
  /** Where the entry (i, j) of the lower half (j not past i) is kept. */
  placeOf(i: number, j: number): number
  /** Cholesky in place of the rows `from` (0 or `head`) to `to`, the rows before `from` factored already. False when the matrix is not positive. */
  factor(k: Float64Array, from: number, to: number): boolean
  /** Solves k x = f in place of `f`, `k` factored. */
  substitute(k: Float64Array, f: Float64Array): void
  /** k x into `out`, `k` not factored. */
  multiply(k: Float64Array, x: Float64Array, out: Float64Array): void
}

/**
 * Makes the shape of the matrix of a frame of `count` nodes joined in `pairs`, the nodes in `last` being the ones with a foot.
 * @internal
 */
export type FlexLinear = (count: number, pairs: ReadonlyArray<readonly [number, number]>, last: ReadonlySet<number>) => FlexMatrixShape

/** Something that stands on the assembly and is no part of it (a crate on a table): its weight, where it stands. */
export interface FlexLoad {
  readonly position: Vec3
  readonly mass: number
}

export interface AssemblyFlex {
  /** Mass (kg) and centre of mass (object frame) of the parts left (not of the `loads` on them), before they sag. */
  readonly mass: number
  readonly centre: Vec3
  /** How far that centre of mass moves when what is left sags under its weight and its loads (m, object frame). */
  readonly shift: Vec3
  /** Elastic energy (J) let go when the supports of the lost parts went: the work the frame does going from the shape it had to the one it settles in. */
  readonly released: number
  /**
   * The rigid motion that energy starts: a turn of `rate` rad/s about the line through `point` along `axis` (object frame, on the floor), the edge of its feet the piece is
   * nearest to going over; positive by the right hand takes the centre of mass outward. `energy` (J) is what that turn carries, of the parts and their loads together, and
   * `barrier` (J) what it takes to lift their centre of mass, sagged, over that edge: with more energy than barrier it goes over. Null when nothing was lost or the frame
   * does not move that way.
   */
  readonly spin: { readonly point: Vec3; readonly axis: Vec3; readonly rate: number; readonly energy: number; readonly barrier: number } | null
  /** The points of the feet that hold what is left (object frame). */
  readonly feet: readonly Vec3[]
  /** Displacement (m) of the point of part `id` nearest to `point` once what is left has sagged; null when the part is not in the frame. */
  deflection(id: string, point: Vec3): Vec3 | null
  /**
   * How far down each point of part `id` is once what is left has sagged, as a settlement line along the part (`PartSettlement`: what the renderer draws a part gone down
   * by); a part that is carried goes with what carries it. Null when the part is not in what is left.
   */
  settlement(id: string): PartSettlement | null
}
