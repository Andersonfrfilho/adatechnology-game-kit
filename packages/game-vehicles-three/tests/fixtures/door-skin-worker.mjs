// A worker_threads worker of the coordinator hosting the cut of the doors' skins, from the built three-free entry of game-vehicles.
import { installWorkerHost } from '@adatechnology/game-workers'
import { nodeWorkerScope } from '@adatechnology/game-workers/node'

import { doorSkinKind } from '@adatechnology/game-vehicles/worker-kinds'

installWorkerHost(nodeWorkerScope(), [doorSkinKind])
