export { createVehicleKit } from './kit'
export { GLOSSY_ROUGHNESS, reflects } from './materials'
export { carDoorEdges, DIVISION_HALF, divisionSpan, doorEdgesOf, doorGlassSplits, seamOnDoorEdge, splitSidePolys } from './door-edges'
export type { CarDoorEdges, DoorGreenhouse, GlassSplit } from './door-edges'
export { GREENHOUSE_FOOT_DROP, greenhouseFootOf } from './greenhouse-foot'
export { CABIN_PARTS, cabinPartOf, isCabinPartId } from './cabin-part'
export type { CabinPart } from './cabin-part'
export { bulletHoleShape, holeStyleOf, GOUGE_COS, HEAVY_CALIBER_MM, RIFLE_ENERGY_DENSITY, RIFLE_SPEED } from './hole-shape'
export type { BulletHoleInput, BulletHoleShape, HoleStyle } from './hole-shape'
export { HOLE_MIN_MARK, EXIT_SPREAD } from './hole-shape'
export { holeMarkGeometry, holeMarkMaterial } from './destructible/hole-mark'
export type { MarkKit, MarkLook, MarkStyle } from './destructible/hole-mark'
export { strikeMarkShape, CUT_ENERGY, GASH_ENERGY, PAINT_CRACK_DEPTH } from './strike-shape'
export type { StrikeInput, StrikeMarkKind, StrikeMarkShape } from './strike-shape'
export { registerLocale, resolveStrings, listLocales, format, createTranslate } from './locale'
export type { LocaleStrings, PartialLocaleStrings, Translate } from './locale'
export { LEGACY_STATES, LEGACY_ZONE_IDS, SEED_SALTS, legacyZoneId, legacyGlassId, legacyLightId, registerLegacySeeds } from './legacy-seeds'
export { defaultLodSettings, createLod, wrapThreeForLod } from './lod'
export type { LodSettings } from './lod'
export type { SceneNode } from './types'
export { defaultDamageableKinds } from './damageables'
export type { DamageableKind, DamageableMaterial, DamageableSide } from './damageables'
export { hash, clamp, smooth, rng, strHash } from './util'
export { FINISH_DETAIL, SHUT_LINE_LIFT, SHUT_LINE_RADIUS, isFinishDetail, markFinishDetail, shutLinePoints } from './shut-line'
export type { SideHit } from './shut-line'
export { PLUME_PUFFS, SHELL_FIRE, SMOKE_LOOKS, SMOKE_WIND, SmokeCause, UNDER_LID, burnShare, engineBayVent, smokeCauseOfEmitter, smokePuff, smokeRate, underLid } from './engine-smoke'
export type { EngineBay } from './engine-smoke'
export type { BayBox, SmokeLook, SmokePuff, SmokePuffParams } from './engine-smoke'
export type {
  Band,
  BandId,
  BandIndex,
  BandOverride,
  BuildFunction,
  BuildOptions,
  Damageable,
  BuildState,
  DamageMapOptions,
  DamageZone,
  ExplodeOptions,
  FlagEffect,
  FluidDefinition,
  ImpactOptions,
  KitConfiguration,
  KitInternals,
  KitTexts,
  OverallHealth,
  PartLabel,
  Plugin,
  ResolvedConfiguration,
  ScenarioContext,
  ScenarioDefinition,
  ScenarioResult,
  SplatOptions,
  ThreeObject,
  ThreeVector,
  UiHelpers,
  VehicleContext,
  VehicleKit,
  ParticleMaterials,
  VehicleKitOptions,
  VehicleMeta,
  VehiclePart,
  VehicleSpec,
  VehicleLamp,
  RollState,
  HeadlightLens,
  ZoneDamageEntry,
  ZoneEffect,
  BuildZoneState,
  ZoneState,
} from './api'
export type { StrayLamp } from './stray-lamps'
export { strayLampsOf } from './stray-lamps'
export { DOOR_SHELL_DEPTH, DOOR_SHELL_MAX_DEPTH, DOOR_SHELL_MIN_DEPTH, doorShell, openEdgeCount } from './destructible/door-shell'
export type { DoorShellParams, DoorShellResult } from './destructible/door-shell'
export { edgeProbe } from './destructible/edge-probe'
export type { EdgeHit, EdgeProbeRect } from './destructible/edge-probe'
export { ARMOUR_LEVELS, armourLevelOf, COST_KINDS, COST_PER_THOUSAND, costUnits, CONSEQUENCE_SCHEDULE_KEEP_STEPS, CONSEQUENCE_UNITS_PER_STEP, CONSEQUENCE_WEIGHT, createConsequenceQueue, CRASH_RULES, crashDeltaV, crashVehicle, createCreaseQueue, createVehicleDestructible, buildVehicleItem, buildVehicleModel, JOINT_RULES, trackCabinEnclosure, trackBayEnclosure, bayEnclosure, bayBoxOf, BAY_LEAK, cabinEnclosure, cabinBoxOf, swingOf, CABIN_LEAK, createVehicleRainCover, RAIN_MOVE_STEP, RAIN_OPENING_DIAMETER, RAIN_TURN_STEP } from './destructible'
export { knownRoofLine, roofLine, roofLineAt, ROOF_LINE_SAMPLES, UNDER_SKIN } from './destructible'
export { MAX_PROXY_BOXES, vehicleProxy } from './destructible'
export type { VehicleProxyBuilder } from './destructible'
export type { RoofLineBox } from './destructible'
export type {
  DriveReport,
  ArmourLevel,
  ArmourLevelId,
  CrashOptions,
  CrashResult,
  CrashRules,
  CabinBox,
  CabinEnclosureOptions,
  CabinSource,
  TrackedCabin,
  VehicleRainCover,
  VehicleRainCoverOptions,
  CreaseQueue,
  CreaseWork,
  ConsequenceEntry,
  ConsequenceKind,
  ConsequenceQueue,
  JointDef,
  LocalBox,
  PartDef,
  PartRole,
  VehicleDestructible,
  VehicleDestructibleOptions,
  SurfaceReadCounts,
  SkinWork,
  PartSink,
  VehicleItem,
  VehicleItemOptions,
  VehicleModel,
  VehicleStatus,
} from './destructible'
export type { ParticleEffects, ParticleEffectRequest } from './routed-particles'
export type { WarpOptions, WarpFn, LoftRow, SmoothLoftOptions } from './warp'
export type { CutTest, PathItem, TumbleSpec, LoftStation } from './geometry'
export type { Greenhouse, ShellSpec, WheelHousing } from './body'
export type { CarSpec, CarWheel, UnderbodySpec } from './car'
export type { GlassOptions, GlassQuad, PaneLook } from './glass'
export type { LabelArgument } from './context'
export type { HeadlightOptions, TaillightOptions, GrilleOptions } from './lights'
export type { EngineBaySpec } from './hood'
export type { SeatOptions, DashboardOptions, InteriorOptions, BusRowsOptions } from './interior'
export type { Puddle, PuddleLobe, Splat } from './fluids'
export type { ZoneDef } from './zone-derive'
export { crackedGlassMaterial } from './glass-damage'
export { trunkCarpetMaterial } from './destructible/trunk-bay'
export { CABIN_CATEGORIES, CABIN_MINIMUMS, CABIN_SOURCE, ENTRY_DUCK_FACTOR, cabinMinimumOf } from './cabin'
export type { CabinCategory, CabinDoorMinimum, CabinMinimum } from './cabin'
export { hullPlanKind, planHulls } from './hull-plan-kind'
export type { HullPlanJob, HullPlanLeaf, HullPlanPiece, HullPlanResult } from './hull-plan-kind'
export { creaseNormals, cutDoorSkins, doorSkinKind, sideFaceBottomOf, skinFlagsOf } from './destructible/door-skin-kind'
export type { DoorSkinCacheStats } from './destructible/door-skin-cache'
export { BLAST_DENT_FRAME, DOOR_TEAR_FRAMES } from './destructible/door-tear'
export type { DoorTearStats } from './destructible/door-tear'
export { blastShape, BlastShape } from './destructible/blast-shape'
export { doorTearKind } from './destructible/door-tear-kind'
export type { BlastDentMesh, BlastDentResult, BlastShapeJob, BlastShapeResult, DoorTearCut, DoorTearResult } from './destructible/blast-shape'
export type { DoorSkinCut, DoorSkinDoor, DoorSkinDoorResult, DoorSkinJob, DoorSkinMesh, DoorSkinPart, DoorSkinResult } from './destructible/door-skin-kind'
export { newHullPlan, planDivision } from './hull-plan'
export type { DivisionLimits, HullPlan } from './hull-plan'
export { FLOATING_AREA } from './hull-excess'
export { leavesOf, protrusionsOf, unitsOf } from './hull-split'
export type { CutNode } from './hull-split'
export { FLAT_PAD, MAX_HULL_POINTS, hullOf } from './vehicle-hulls'
export type { HullSoup } from './vehicle-hulls'
export { convexFaces, hullVolume, reducePoints } from './hull-geometry'
export type { HullFace } from './hull-geometry'
export { fits } from './fit'
export type { FitCheckParams } from './fit'
