/**
 * @adatechnology/game-characters: living bodies without an engine. Proportions and rig, the 17-segment tree with the 6 crowd regions, the
 * registries of presets, and the damage model (protection, penetration, severity, dismemberment, death, bleeding) as a `DestructibleImpl`.
 * Knows nothing about any game: content packs (people, uniformed forces, undead) add presets. Engine units: joules, metres, seconds.
 */
export { createCharacters, applyPreset, resolveDamageRules, DEFAULT_CORPSES, PERSON_PRESET } from './kit'
export type { CharacterKit } from './kit'
export type { Character, ResolvedCharacterSpec } from './character'
export { GUIDE, TEAM_GAME, JOINT_IDS, createBodySpec } from './body/body-spec'
export type { BodySpec, JointId } from './body/body-spec'
export {
  BODY_TYPE_IDS,
  HEIGHTS_BY_TYPE_METRES,
  HEIGHT_RANGE_METRES,
  InvalidHeightError,
  REFERENCE_HEIGHT_METRES,
  assertHeight,
  defaultHeightMetres,
  heightFactor,
} from './body/height'
export type { BodyTypeId } from './body/height'
export { ANTHROPOMETRY_RATIOS, ANTHROPOMETRY_SOURCE, bodyMeasures } from './body/measures'
export { MUSCLE_REGIONS, muscleLeftAt, muscleScaleOf } from './body/muscle-mass'
export type { MuscleRegion } from './body/muscle-mass'
export { ORGAN_MASS_IDS, organMassOf } from './body/organ-mass'
export type { OrganMass, OrganMassId } from './body/organ-mass'
export { ANTHROPOMETRY_REFERENCE, lengthRuler, rangeRuler } from './body/anthropometry'
export type { AnthropometryTable, InertiaEntry, LengthEntry, LengthLandmark, NoRulerEntry, Population, RangeEntry, RangeKind, Ruler } from './body/anthropometry'
export type { BodyMeasuresParams } from './body/measures'
export { createRig, GAME_BONES, JOINT_PARENTS } from './body/rig'
export { ragdollOfRig, RAGDOLL_LIMITS } from './body/ragdoll'
export type { RagdollOfRigParams } from './body/ragdoll'
export { chainOfRig } from './body/chain'
export { corpseBodyKit } from './body/corpse-kit'
export { createDoll } from './body/doll'
export type { CreateDollParams, Doll, DollPart, DollTier } from './body/doll'
export { cutSegment, tearOff } from './body/dismember'
export type { Dismembered } from './body/dismember'
export type { CreateRigParams, Rig } from './body/rig'
export { SEGMENT_TREE, SEGMENT_IDS, SEGMENT_NUMBERS, segmentNode, segmentsBelow, isSegmentId } from './body/segment-tree'
export type { SegmentId, SegmentNode, SegmentNumbers, SegmentSide } from './body/segment-tree'
export { BODY_REGIONS, LIMB_REGIONS, REGION_HIT_POINTS, REGION_SEGMENTS, isBodyRegion } from './body/regions'
export type { LimbRegion } from './body/regions'
export { BODY_MATERIAL, describeBody } from './body/describe'
export { mergeById, applyPatches, removeIds } from './registry'
export * from './gait'
export { createConditionTimeline } from './condition/timeline'
export type { ConditionOptions, ConditionPhase, ConditionSample, ConditionTimeline } from './condition/timeline'
export { CORPSE_SINK_DEPTH, createCorpseLedger } from './corpses'
export type { CorpseEntry, CorpseLedger, CorpseListener, CorpseRemoval } from './corpses'
export * from './appearance'
export type { DamageCharacter } from './damage/damage-character'
export {
  ARSENAL_RULES,
  DAMAGE_PRESETS,
  DEFAULT_DAMAGE_RULES,
  ELENCO_RULES,
  PROTECTION_PRESETS,
  TEAM_GAME_CALIBERS,
  TEAM_GAME_CALIBER_KEYS,
} from './damage/defaults'
export {
  PENETRATION_MODELS,
  PHYSICAL_PENETRATION,
  TEAM_GAME_PENETRATION,
  TORSO_RESISTANCE,
  energyKept,
  segmentResistance,
  teamGameCost,
  teamGameFalloff,
} from './damage/penetration'
export { createRng, cutOf, penetrationForce, pointsFromEnergy, projectileOf, resolvePoints, spreadPoints } from './damage/points'
export { LAYERED_PROTECTION_CAP, layeredProtection, layersOn, protect } from './damage/protection'
export type { ProtectionOutcome } from './damage/protection'
export { penetrateLine } from './damage/line'
export type { LineHit, LineResult, LineShot, LineTarget, PenetrateLineParams } from './damage/line'
export { bluntWoundOf } from './damage/blunt-wound'
export type { BluntBlow, BluntWound } from './damage/blunt-wound'
export { bulletWoundOf } from './damage/bullet-wound'
export { ORGAN_WOUNDS, isOrganId, organHarmOf } from './damage/organ-strike'
export type { OrganId, OrganWound } from './damage/organ-strike'
export { BONE_LIMITS, BONE_RADIUS, boneStrikeOf } from './damage/bone-strike'
export type { BoneBreak, BoneStrike, LongBone } from './damage/bone-strike'
export { DEFAULT_WOUND_RULES, createWoundCapabilities, resolveWoundRules, woundSeverityOf } from './damage/wound-capabilities'
export type {
  ArmCapability,
  BodyCapabilities,
  HandCapability,
  WoundCapabilities,
  WoundCause,
  WoundGait,
  WoundRegion,
  WoundRules,
  WoundRulesPatch,
  WoundSeverityParams,
  WoundTreatment,
  WoundedBody,
} from './damage/wound-capabilities'
export type { BulletRound, BulletWound } from './damage/bullet-wound'
export { BLOOD_LITERS_PER_DROP, bleedRateAt } from './damage/bleeding'
export type { Bleeder } from './damage/bleeding'
export type {
  BallisticClass,
  BlastRules,
  BodyHit,
  CaliberEntry,
  DamageRules,
  DeathRule,
  HitReport,
  PenetrationModel,
  ProjectileInfo,
  ProtectionLayer,
  SegmentRuleId,
  SeverityRules,
} from './damage/types'
export type {
  AgeGroup,
  BodyMultipliers,
  CharacterPack,
  CharacterPreset,
  CharacterSpec,
  CharactersOptions,
  CorpseOptions,
  DamageOptions,
  Detail,
  SegmentState,
  SegmentStatus,
} from './types'
export * from './pose-clips'
export { ARM_POSE_SIZE, ARM_RESIDUAL_SIZE, ARM_STATE_SIZE, ARM_TARGET_SIZE, ARM_THREAD_CELL, armBlend, armCrossAt, armEasiest, armForward, armLay, armPinAt, armPinMarch, armPushAt, armReachOf, armStep, armSwivelBetween, armThread, armTrack, turnBetween } from './arm/arm-chain'
export type { ArmChainSpec, ArmSwingLimits } from './arm/arm-chain'
export { ARM_JOINT_LIMITS, ARM_REACH } from './arm/arm-ranges'
export { STRIKE_JOINT_RATE, strikeArmSpecOf } from './arm/strike-arm-spec'
export * as skeleton from './skeleton/index'
export * as skinning from './skinning/index'
