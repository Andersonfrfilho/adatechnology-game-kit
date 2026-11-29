/** What the room keeps for each object it holds, and the fires and burning stains it follows. */
import type { Piece } from '@adatechnology/game-destruction-three'
import type { Vec3 } from '@adatechnology/game-contracts'

import type { SceneryFollower, SpawnedObject, TestRoomItem } from './types'

export interface Entry {
  so: SpawnedObject
  /** What draws the object's own damage on it (`SceneryObject.follow`). */
  follower?: SceneryFollower | null
  item?: TestRoomItem
  name: string
  arena: boolean
  containerId?: string
  fluidPart?: string
  fluidOffset: Vec3
  uses: string[]
  piece: Piece | null
  last: Vec3
  velocity: Vec3
  /** Heavy but not fixed (a fridge, a table): not grabbable, yet a blast that reaches it with enough speed makes it a piece and shoves it. */
  free?: boolean
  /** A sealed item (`TestRoomItem.seal`) was opened. */
  opened?: boolean
  /** Litres the container started with, and litres the player ate or drank out of it: the rest of a loss is a leak. */
  fluidStart?: number
  fluidUsed?: number
  /** Kg of liquid out of the container that the piece's mass already reflects. */
  fluidMassLost?: number
  /** Litres in the container when the piece's mass was first weighed. */
  fluidMassStart?: number
  /** Litres a sealed item had lost when it was opened (`sealLoss`). */
  sealLoss?: number
  /** Leaning on it pushes it. */
  pushable?: boolean
}

export interface FireZone {
  /** The renderer's place on fire (`DestructionRenderer.burnAt`). */
  key: string
  point: Vec3
  radius: number
  temperature: number
  remaining: number
  acc: number
}

export interface BurningStain {
  key: string
  center: Vec3
  remaining: number
  acc: number
}
