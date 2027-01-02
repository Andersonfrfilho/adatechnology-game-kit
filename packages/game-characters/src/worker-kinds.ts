// The kinds a worker of the coordinator hosts (CLAUDE.md §14), on an entry of their own so a worker's file bundles the skeleton's solves and not the whole package.
export { groundKeysKind, interactionOfRef, jointReachKind, solveJointReach, kickKeysKind, solveKickKeysJob, meanDistanceOf, solveGroundKeys, solveStagedKeys, solveSteppingKeys, stageInteractionKind, steppingKeysKind } from './skeleton/kinds'
export type { GroundKeysJob, JointReachJob, GroundKeysResult, KickKeysJob, KickKeysResult, InteractionRef, MeanDistance, StageInteractionJob, SteppingKeysJob, SteppingKeysResult } from './skeleton/kinds'
export type { StagedKeys } from './skeleton/interaction/stage'
export { skinWeightsKind } from './skinning/kind'
export type { SkinFit, SkinFitInput } from './skinning/fit'
