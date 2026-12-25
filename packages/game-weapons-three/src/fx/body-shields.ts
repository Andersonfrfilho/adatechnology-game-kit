import type * as THREE_NS from 'three'
import type { ModuleHost, ToolHand } from '@adatechnology/game-contracts'
import { WEAPONS, bashEnergy, goesWithShield, shieldOf } from '@adatechnology/game-weapons'
import type { ShieldId } from '@adatechnology/game-weapons'

import { shieldItemId } from '../models/shield'
import { createShieldInHand } from './shield-in-hand'
import type { ShieldInHand } from './shield-in-hand'

type Three = typeof THREE_NS

/** A shield in a body's hand, and the object of the world it is: the rounds of others meet that one. */
export interface BodyShield {
  readonly tool: ShieldInHand
  readonly body: { readonly root: unknown; letGo?(): void; remove(): void }
}
export interface BodyShields {
  create(request: { readonly THREE: Three; readonly id: string; readonly side: ToolHand; /** On another body than the player's: it stops the player's rounds. */ readonly isOthers?: boolean; readonly onBlow: (energy: number) => void }): BodyShield | null
  goesWith(id: string, weapon: string): boolean
}

const arsenal = { weapons: new Map(WEAPONS.map((def) => [def.id, def])) }

/** The shields for the hands of a body, each an object of the host's world (`ModuleHost.addObject`, an item of the weapons module). */
export const createBodyShields = (addObject: ModuleHost['addObject']): BodyShields => ({
  create({ THREE, id, side, isOthers, onBlow }) {
    const contract = shieldOf(id)
    const body = contract && addObject?.(shieldItemId(id as ShieldId, side), { position: [0, 0, 0], carried: isOthers ? 'other' : true })
    if (!contract || !body) return null
    const tool = createShieldInHand({ THREE, side, id: id as ShieldId })
    tool.onBlow = (attack) => onBlow(bashEnergy(contract, attack))
    return { tool, body }
  },
  goesWith: (id, weapon) => goesWithShield(arsenal, id, weapon),
})
