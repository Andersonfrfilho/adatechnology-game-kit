/**
 * The seats of the houses' furniture go to the host's seating (`ModuleHost.seating`): the kit world of a house only records who sits where, so its `seat` event
 * hands the piece and its seats to the host, which poses the body, holds the walk and gets the player up. Getting up there lets go of the kit world's record too.
 */
import type * as THREE_NS from 'three'
import type { HostSeating } from '@adatechnology/game-contracts'
import type { WorldEvent } from '@adatechnology/game-interactables'
import type { HouseInteractives, KitSeat } from '../kernel-types-systems.js'

/** A house laid now: its kit side and the group it is drawn in (the kit's objects are in the house's own coordinates). */
export type SeatedHouse = { readonly interactives: HouseInteractives | null; readonly group: THREE_NS.Object3D }

export type HouseSeatsOptions = {
  readonly THREE: () => typeof THREE_NS | null
  /** The host's seating now, or null when the host has none. */
  readonly seating: () => HostSeating | null | undefined
  /** Each house laid now, in order. */
  readonly houses: () => readonly SeatedHouse[]
}

/** The holder id of a kit object of the `index`-th house: unique among every house laid. */
const holderId = (index: number, object: string): string => `house${index}:${object}`

/** The handler for the kit's `onSeat` (`interactives.onSeat`). */
export function createHouseSeats(o: HouseSeatsOptions): (seat: KitSeat | null, event: WorldEvent) => void {
  return (_seat, event) => {
    if (event.type !== 'seat') return
    const seating = o.seating()
    if (!seating) return
    const houses = o.houses()
    const index = houses.findIndex((house) => house.interactives?.entries.has(event.object))
    const laid = houses[index]
    const house = laid?.interactives
    if (!laid || !house) return
    const id = holderId(index, event.object)
    if (!event.seated) {
      if (seating.current?.objectId === id) seating.stand()
      return
    }
    const entry = house.entries.get(event.object)
    const THREE = o.THREE()
    if (!entry || !THREE) {
      house.stand()
      return
    }
    // the kit's object is placed in the house's coordinates and drawn merged into the house: the seat rides an anchor in the house's group at that place
    entry.root.updateMatrix()
    const anchor = new THREE.Object3D()
    anchor.matrixAutoUpdate = false
    anchor.matrix.copy(entry.root.matrix)
    laid.group.add(anchor)
    const leave = (): void => {
      // eslint-disable-next-line kit/no-bare-remove -- the anchor is an empty Object3D: no geometry or material on the GPU to release
      anchor.removeFromParent()
      house.stand()
    }
    if (!seating.sit({ objectId: id, root: anchor, seats: entry.spec.seats ?? [] }, event.seat, leave)) leave()
  }
}
