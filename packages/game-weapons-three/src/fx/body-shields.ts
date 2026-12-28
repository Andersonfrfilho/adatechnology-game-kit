import type * as THREE_NS from 'three'
import type { ModuleHost, ToolHand, Vec3 } from '@adatechnology/game-contracts'
import { WEAPONS, bashEnergy, bashImpulse, goesWithShield, shieldOf } from '@adatechnology/game-weapons'
import type { ShieldId } from '@adatechnology/game-weapons'

import { shieldItemId } from '../models/shield'
import { createShieldInHand } from './shield-in-hand'
import type { ShieldInHand } from './shield-in-hand'

type Three = typeof THREE_NS

/** A shield in a body's hand, and the object of the world it is: the rounds of others meet that one. */
export interface BodyShield {
  readonly tool: ShieldInHand
  readonly body: { readonly root: unknown; /** The middle of its bar, and half its height and its breadth, in its own space: how a hand finds it on the floor. */ readonly grasp?: { readonly at: Vec3; readonly half: readonly [number, number] }; letGo?(): void; takeUp?(): void; remove(): void }
}
export interface BodyShields {
  create(request: { readonly THREE: Three; readonly id: string; readonly side: ToolHand; /** On another body than the player's: it stops the player's rounds. */ readonly isOthers?: boolean; /** One that lies there, let go of before (`BodyShield.body`): it is taken up with the holes it has. */ readonly from?: BodyShield['body']; readonly onBlow: (energy: number, impulse: number) => void }): BodyShield | null
  goesWith(id: string, weapon: string): boolean
}

const arsenal = { weapons: new Map(WEAPONS.map((def) => [def.id, def])) }

/** The shields for the hands of a body, each an object of the host's world (`ModuleHost.addObject`, an item of the weapons module). */
export const createBodyShields = (addObject: ModuleHost['addObject']): BodyShields => ({
  create({ THREE, id, side, isOthers, from, onBlow }) {
    const contract = shieldOf(id)
    const made = from ?? (contract && addObject?.(shieldItemId(id as ShieldId, side), { position: [0, 0, 0], carried: isOthers ? 'other' : true }))
    if (!contract || !made) return null
    const { grip: { at }, size } = contract
    const body = from ?? { ...made, grasp: { at: [at[0], at[1], side === 'L' ? at[2] : -at[2]] as const, half: [size.height / 2, size.middle / 2 + size.wing * Math.cos(size.wingTurn)] as const } }
    from?.takeUp?.()
    const tool = createShieldInHand({ THREE, side, id: id as ShieldId })
    tool.onBlow = (attack) => onBlow(bashEnergy(contract, attack), bashImpulse(contract, attack))
    return { tool, body }
  },
  goesWith: (id, weapon) => goesWithShield(arsenal, id, weapon),
})
