export type * from './types'
export type { HostedSolid } from './hosted-solids'
export { BREACH_GRID_CAP } from './breach'
export { thinAxisOf } from './layers'
export { rebarBars, ringArea, ringBarRadius, ringSectionOf, stretchBow } from './rebar'
export type { BowedStretch, RingSection } from './rebar'
export { createDestruction, SHELTER_DEFAULTS, FRAGMENT_HIT_DEFAULTS, CONFINEMENT_DEFAULTS, TEAR_CALIBERS } from './world'
export { explosivePart, FIRE_PRIME_C } from './chain'
export { casingFlight, concreteSpall, failureWork, fragmentCaliberMm, fragmentDrag, mottMass, projectedArea, reflectedLoad, waveWork } from './blast-wave'
export type { ConcreteSpall, ConcreteSpallInput, FailureInput, FailureWork, WaveLoad, WaveWork, WaveWorkInput } from './blast-wave'
export { GROUND_LOSS_DEFAULTS, resolveGroundLoss, settlementAt, undercutAt } from './ground-loss'
export type { ChainTrigger, ExplosivePartOptions, WorldExplosive } from './chain'
export { assemblyFlex, fastenerStiffness, torsionConstant, JOINT_FASTENERS } from './assembly-flex'
export type { AssemblyFlex, AssemblyFlexInput, FlexJoint, FlexLoad, FlexPart } from './assembly-flex'
export { MATERIALS, JOINT_DEFAULTS, JOINT_BY_MATERIALS, inferJoints, guessMaterial, partVolume, partMass, partThickness, partCapacity, fragility, bluntBlowDamage, DMG_PER_J } from './materials'
export { fineFuelBurnFraction, type FineFuelBurnParams } from './fine-fuel'
export { ASSEMBLIES, createAssemblies, defaultAssemblies, registerAssembly, getAssembly, assemblyPart, assemblyDepth } from './assemblies'
export type { Assemblies, AssembliesOptions, AssemblyDef, AssemblyPartOptions } from './assemblies'
export { buildFrame } from './frame'
export type { FrameOptions } from './frame'
export { sizeStructure, sizeRebar } from './size'
export {
  GRAVITY, FLEXURE_DEFAULTS, MASONRY_DEFAULTS, bearingWallThickness, bendGeometry, blastImpulse, crackingMoment, elasticEnergy, impulseEnergy, momentOfEnergy,
  sectionMoments, slendernessFactor, spanMoment, spanOf, steelMoment, tensionSteel,
} from './flexure'
export type { BearingWallOptions, BendGeometry, BendSection, SectionMoments, TensionSteel } from './flexure'
export {
  SOILS, SOIL_DEFAULTS, footingArea, footingSoil, layersBetween, pileCapacity, pileLength, pileStiffness, profileOf, soilAt, solveFoundation, stiffnessCentre,
  subgradeModulus,
} from './soil'
export type { FoundationSolve, SoilSpring } from './soil'
export { EMBEDMENT_DEFAULTS, embedmentResistance, embedmentStrength, postEmbedment } from './embedment'
export type { EmbedmentParams } from './embedment'
export { PENETRATION_REFERENCE, contactDepthMm } from './contact-penetration'
export type { ContactDepthParams, ContactShape } from './contact-penetration'
export { LODGED_RELEASE_SPEED, lodgedRelease } from './lodged-hold'
export type { LodgedHold } from './lodged-hold'
export { vec, quat, quatFromEuler, rotateVec, toLocal, toWorld } from './math'
export { resolveStrings, locales } from './locale'
export type { DestructionStrings, DestructionLocale } from './locale'
export { checkDestructible, checkHit, IMPACT_CONTRACT } from './contracts'
export type { DestructibleImpl, ImpactContract, CheckOptions } from './contracts'
export {
  WIND_DEFAULTS, WIND_TERRAIN, analyzeWind, damperAmplification, damperTuning, exposureOf, gustAt, heightFactor, makeGust, meanHeightFactor, momentNodes, resolveWind, shapeAt, shearNodes,
  solveWallFrame, stepSway, tBeamInertia, tensionCapacity, turbulenceIntensity, windClass, windPressure,
} from './wind'
export type { Gust, ResolvedWind, SwayState, SwaySystem, WallFrameSolution, WindAnalysis, WindCase, WindPartInput } from './wind'
export { DEBRIS_EVENTS, DEBRIS_FAMILIES, FAMILY_COLORS, WOOD_ONLY_COLORS, debrisColor, debrisFamily, debrisLook, dustColor, fragmentTone } from './debris-look'
export type { DebrisEvent, DebrisFamily, DebrisLook, DebrisLookOptions, DebrisMark, FragmentFace, ImpactRecipe } from './debris-look'
