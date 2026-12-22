import { groundKeysKind, jointReachKind, kickKeysKind, skinWeightsKind, stageInteractionKind, steppingKeysKind } from '@adatechnology/game-characters/worker-kinds'
import type { AnyWorkerKind } from '@adatechnology/game-contracts'
import { crowdPhysicsKind } from '@adatechnology/game-crowd'
import { groundTilesKind, staticCollidersKind } from '@adatechnology/game-destruction-three/worker-kinds'
import { shapesGenerateKind, shapesTubeKind } from '@adatechnology/game-shapes/worker-kinds'
import { doorSkinKind, doorTearKind, hullPlanKind } from '@adatechnology/game-vehicles/worker-kinds'

/**
 * Every kind of the kit a game hands to workers (CLAUDE.md §14): the file each worker loads installs them, with the game's own after them.
 * `dist/kit-worker.js` (a module) and `dist/kit-worker.global.js` (a classic script, for a Blob of a one-file page) are that file with the
 * kit's kinds alone.
 */
export const KIT_WORKER_KINDS: readonly AnyWorkerKind[] = Object.freeze([crowdPhysicsKind as AnyWorkerKind, groundTilesKind as AnyWorkerKind, staticCollidersKind as AnyWorkerKind, shapesGenerateKind as AnyWorkerKind, shapesTubeKind as AnyWorkerKind, hullPlanKind as AnyWorkerKind, doorSkinKind as AnyWorkerKind, doorTearKind as AnyWorkerKind, groundKeysKind as AnyWorkerKind, stageInteractionKind as AnyWorkerKind, kickKeysKind as AnyWorkerKind, steppingKeysKind as AnyWorkerKind, skinWeightsKind as AnyWorkerKind, jointReachKind as AnyWorkerKind])
