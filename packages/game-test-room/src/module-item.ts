/** A module's item (`TestableItem`) as an entry of the room's catalogue (`TestRoomItem`): the same item, its builders narrowed to three.js. */
import type * as THREE_NS from 'three'
import type { TestableItem } from '@adatechnology/game-contracts'

import type { TestRoomItem } from './types'

/** The catalogue entry of the module item `item`, shown under the module's `group`. */
export function roomItemOf(item: TestableItem, group: string): TestRoomItem {
  return {
    // every field the module declares reaches the room; a field copied by name alone was lost when a new one came (`supportGripDistance`, the bar grip of a broom)
    ...item,
    group,
    build: (T) => item.build(T) as THREE_NS.Object3D,
    spec: item.spec as TestRoomItem['spec'],
    // read live: an item that knows it stands free on the floor only once drawn (what fixes a piece is drawn)
    get pushable() {
      return item.pushable
    },
    physical: item.physical as TestRoomItem['physical'],
    impl: item.impl as TestRoomItem['impl'],
    // read live: an item that learns its clips when drawn (a lid read from the builder) has none yet when the catalogue is made
    get animations() {
      return item.animations
    },
    controls: item.controls as TestRoomItem['controls'],
  }
}
