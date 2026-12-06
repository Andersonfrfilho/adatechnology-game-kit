/** A module's item (`TestableItem`) as an entry of the room's catalogue (`TestRoomItem`): the same item, its builders narrowed to three.js. */
import type * as THREE_NS from 'three'
import type { TestableItem } from '@adatechnology/game-contracts'

import type { TestRoomItem } from './types'

/** The catalogue entry of the module item `item`, shown under the module's `group`. */
export function roomItemOf(item: TestableItem, group: string): TestRoomItem {
  return {
    id: item.id,
    name: item.name,
    group,
    build: (T) => item.build(T) as THREE_NS.Object3D,
    spec: item.spec as TestRoomItem['spec'],
    movable: item.movable,
    // read live: an item that knows it stands free on the floor only once drawn (what fixes a piece is drawn)
    get pushable() {
      return item.pushable
    },
    slow: item.slow,
    fluid: item.fluid,
    seal: item.seal,
    upright: item.upright,
    use: item.use,
    wash: item.wash,
    consumable: item.consumable,
    catalogId: item.catalogId,
    weapon: item.weapon,
    tools: item.tools,
    physical: item.physical as TestRoomItem['physical'],
    impl: item.impl as TestRoomItem['impl'],
    // read live: an item that learns its clips when drawn (a lid read from the builder) has none yet when the catalogue is made
    get animations() {
      return item.animations
    },
    seats: item.seats,
    ...(item.pits ? { pits: item.pits } : {}),
    ...(item.ladders ? { ladders: item.ladders } : {}),
    sounds: item.sounds,
    thumbnail: item.thumbnail,
    thumbnailCredit: item.thumbnailCredit,
    controls: item.controls as TestRoomItem['controls'],
  }
}
