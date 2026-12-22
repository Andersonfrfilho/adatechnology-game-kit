// A worker_threads worker of the coordinator hosting the skeleton's solves, from the built package (the test job builds it first).
import { installWorkerHost } from '@adatechnology/game-workers'
import { nodeWorkerScope } from '@adatechnology/game-workers/node'

import { groundKeysKind, kickKeysKind, jointReachKind, skinWeightsKind, stageInteractionKind, steppingKeysKind } from '../../dist/worker-kinds.js'

installWorkerHost(nodeWorkerScope(), [groundKeysKind, stageInteractionKind, kickKeysKind, steppingKeysKind, skinWeightsKind, jointReachKind])
