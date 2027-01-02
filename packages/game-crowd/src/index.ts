/**
 * @adatechnology/game-crowd: any crowd as a struct of arrays, pure and seeded. A literal port of the team game's horde (`jogo.js` G 66714-67430):
 * relevance bands with hysteresis, perception by sight, hearing and smell, the sliced flow field, the spatial hash and separation, six attack slots,
 * chain alerts, doors, piles against walls, the special moves as type traits, corpses, the blood trail, the population and migration.
 * The pack (types, ages, outfits) is data: `game-characters-undead` gives the undead one.
 */
export { CROWD_DEFAULTS, createCrowd } from './crowd'
export { SWARM_PHASE, SWARM_TOWER_DEFAULTS, createSwarmTower } from './swarm-tower'
export type { SwarmAnchor, SwarmLeave, SwarmPlace, SwarmTower, SwarmTowerNumbers, SwarmTowerOptions } from './swarm-tower'
export type { Led, LedPoint } from './led'
export type { Swarms } from './swarms'
export { relocateCorpse } from './corpse-relocate'
export { corpsePlaceAt, corpseYawAt, deathSlideOf } from './corpse-rest'
export { DROPS, FALL_SIDE, HURLED, fallSideOf } from './fall-side'
export type { Corpse, Crowd, CrowdBand, CrowdHunt, CrowdNumbers, CrowdOptions, CrowdPlugin, CrowdUpdateContext, CrowdView, MigrationOptions, PlayerCrowdLike } from './crowd'
export { HIT_REACTION_DEFAULTS, hitSecondsOf, hitStrengthOf, jerkOfShove } from './hit-reaction'
export type { HitReactionRules } from './hit-reaction'
export { DOOR_DEFAULTS, createDoors } from './doors'
export type { Door, DoorEventMap, DoorEventName, DoorNumbers, Doors } from './doors'
export { CELL, createNavGrid } from './grid'
export { createMovableContacts, walksInto } from './movables'
export type { CrowdMovable, CrowdShove, MovableContacts, MovableHit } from './movables'
export type { NavGrid, NavGridOptions } from './grid'
export { bindNavObstacles } from './obstacles'
export type { NavObstacleBinding, NavObstacleBindingOptions } from './obstacles'
export { createRng } from './rng'
export { AGENT_FIELDS, createStore } from './store'
export type { CrowdStore } from './store'
export { MISSING, STATE } from './types'
export type * from './types'
export { CIVILIAN_DEFAULTS, CIVILIAN_OPEN, PREY, createCivilians } from './behaviours/civilians'
export type { Civilian, CivilianBuilding, CivilianEventMap, CivilianEventName, CivilianNumbers, CivilianOptions, CivilianSpec, CivilianState, Civilians } from './behaviours/civilians'
export { FEAST, GONE as FEAST_GONE, createFeast } from './behaviours/feast'
export type { Feast, FeastBody, FeastPlace, FeastTear } from './behaviours/feast'
export { HERD_DEFAULTS, HERD_ROLES, createHerd } from './behaviours/herd'
export type { Herd, HerdAnimal, HerdAnimalSpec, HerdEventMap, HerdEventName, HerdNumbers, HerdOptions, HerdRole } from './behaviours/herd'
export { carrionCenter, createFlock } from './behaviours/flock'
export { PEDESTRIAN_DEFAULTS, PLAYER_SEES, STREET_KINDS, WALKERS, createPedestrianFlow, pressedCrowd } from './behaviours/pedestrians'
export { IMPACT_DEFAULTS, createContactLatch, createImpactTracker, facesWithin } from './behaviours/contact'
export type { ContactLatch, ContactNumbers, ImpactNumbers, ImpactTracker } from './behaviours/contact'
export type { FlowExternal, Pedestrian, PedestrianBehaviour, PedestrianBlow, PedestrianBump, PedestrianComplaint, PedestrianFlow, PedestrianFlowOptions, PedestrianKind, PedestrianNumbers, PedestrianPhysics, PedestrianReaction, PedestrianState, PedestrianStats, StreetLayout } from './behaviours/pedestrians'
export type { Flock, FlockBird, FlockMode, FlockOptions } from './behaviours/flock'
export { bindInfection } from './behaviours/infection'
export type { InfectionBinding, InfectionBindingOptions, InfectionModelLike } from './behaviours/infection'
export { BALANCE, FALL_CAUSE } from './types'
export { mix32, unit, identityOf } from './identity'
export { BALANCE_DEFAULTS, CROWD_PHYSICS_DEFAULTS, resolvePhysics } from './physics/options'
export type {
  CrowdBalanceOptions,
  CrowdBlastOptions,
  CrowdContactOptions,
  CrowdDensityOptions,
  CrowdMoundOptions,
  CrowdPersonalityOptions,
  CrowdPhysicsOptions,
  CrowdPlayerPressureOptions,
  CrowdPressureOptions,
  CrowdThrownOptions,
  ResolvedPhysics,
} from './physics/options'
export { contactStep, createContactView } from './physics/contact'
export type { ContactParams, ContactResult, ContactView } from './physics/contact'
export type { PhysicsStats } from './physics/context'
export { CARRIED_BODY, FREE_SLOT } from './physics/thrown'
export type { ThrownPool } from './physics/thrown'
export { createCoordinatorRunner, crowdPhysicsKind } from './physics/offload/kind'
export type { CrowdPhysicsInit } from './physics/offload/kind'
export { HORDE_COMMAND, HORDE_SIM_ID, createHordeCrowd, hordeSimModule, hordeSnapshotBytes, hordeSnapshotLayout, readHordeSnapshot, writeHordeSnapshot } from './sim/horde'
export type { HordeSimInit, HordeThreadLike } from './sim/horde'
export { attachPhysicsWorker } from './physics/offload/worker-host'
export type { WorkerPort } from './physics/offload/worker-host'
export type { OffloadTransport, PhysicsWorkerFactory, PhysicsWorkerHandle } from './physics/offload/types'
export { createAgentBodies } from './engine-agents'
export type { AgentBodies, AgentBodiesOptions } from './engine-agents'
export { createDoorBodies } from './engine-doors'
export type { DoorBodies, DoorBodiesOptions } from './engine-doors'
export { AFTERMATH_RULES, aftermathChancesOf, aftermathOf, apologyOf, temperOf } from './behaviours/aftermath'
export type { AftermathKind, AftermathPlan, AftermathRules } from './behaviours/aftermath'
export { BLINDED, CHEST_SIDE_BITS, EYELESS, LIMB_CUT_BITS, SHREDDED_FROM, SIDE_TORN_OFF, TORN_OFF, blowOnLimb, cutOfLimb, roundOnLimb, tornShareOf } from './limb-damage'
export type { LimbHit, LimbSegment } from './types'
export { CROWD_BODY, crowdCaliberOf, rayHitCrowd, shootBodies, shootCrowd, bladeHit, shootThrough } from './shots'
export { energyPast, pathThrough } from './body-passage'
export type { CrowdRayHit, CrowdRayOptions, CrowdShotOptions, CrowdShot, CrowdBodyHit, CrowdShotBodyVolume, CrowdShotHit, ShotCrowd, ShotWorld, WorldShot, CrowdRound, CrowdRoundOptions, RoundObstacle, RoundPassage } from './shots'
export { SURVIVOR_DEFAULTS, createSurvivors } from './behaviours/survivors'
export type { Survivor, SurvivorGun, SurvivorNumbers, SurvivorSpec, SurvivorState, Survivors, SurvivorsOptions } from './behaviours/survivors'
export { BLOW_RULES, knockoutChanceOf } from './behaviours/blows'
export type { BlowRules, BlowZone } from './behaviours/blows'

export { LIMB_WINDUP } from './crowd'
export type { BladeBlow } from './shots'
export { approachOf } from './approach'
export type { ApproachRules } from './approach'
