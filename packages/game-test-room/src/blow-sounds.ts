import { SWING_LEAD_SECONDS } from '@adatechnology/game-contracts'
import type { BlowId, HostBodySounds } from '@adatechnology/game-contracts'

import type { BodySounds } from './body-sounds'

/** A blow of the room's own (a click) while a module's body watches it: what tells the room it met that body, so the world behind it does not sound as hit too. */
export type BlowClaim = { readonly blow: BlowId; watched: boolean; claimed: boolean }

export type RoomBlowSounds = {
  /** The port lent to modules (`ModuleHost.bodySounds`). */
  readonly host: HostBodySounds
  /** Runs `strike` (the avatar's, which tells the module of it at once) as a blow of the room: the room sounds its swing, so the module's own call for it is left out. */
  claim(blow: BlowId, strike: () => void): BlowClaim
  /** The sound of the room's blow on the world: now, or for a watched one once the module's bodies had their frame to claim the contact. */
  onWorld(claim: BlowClaim | undefined, sound: () => void): void
  /** Once a frame, after the bodies moved. */
  step(): void
  /** Forgets the blows in the air (the room was reset: they never land). */
  reset(): void
}

/** Claims kept open: a blow or two in the air at a time. */
const OPEN_CLAIMS = 4

export function createRoomBlowSounds(sounds: BodySounds): RoomBlowSounds {
  /** The blows a module's body may still meet: one leaves when it is claimed, or when the frame it had after landing is over. */
  const open: BlowClaim[] = []
  const close = (claim: BlowClaim): void => {
    const at = open.indexOf(claim)
    if (at >= 0) open.splice(at, 1)
  }
  let throwing: BlowClaim | null = null
  let held: Array<{ claim: BlowClaim; frames: number; sound: () => void }> = []
  return {
    host: {
      swing(blow, position, options = {}) {
        if (options.from === 'player' && throwing) {
          throwing.watched = true
          return
        }
        const lead = SWING_LEAD_SECONDS[blow]
        sounds.swing(blow, position, Math.max(0, (options.toContact ?? 0) - lead), !options.from && !options.to)
      },
      hit(blow, target, position, force) {
        if (force.from === 'player') {
          const claim = open.find((entry) => entry.blow === blow)
          if (claim) {
            claim.claimed = true
            close(claim)
          }
        }
        sounds.hit(blow, target, position, force.energyJ, { blocked: force.blocked, bystanders: !force.from && !force.to })
      },
    },
    claim(blow, strike) {
      const claim: BlowClaim = { blow, watched: false, claimed: false }
      throwing = claim
      try {
        strike()
      } finally {
        throwing = null
      }
      // a blow no module's body observed is nothing to claim: kept, it would take the hit of a later one
      if (claim.watched) open.push(claim)
      if (open.length > OPEN_CLAIMS) open.shift()
      return claim
    },
    onWorld(claim, sound) {
      // the room's strike and the body's clip meet their contact on the same frame or the next one
      if (claim?.watched) held.push({ claim, frames: 1, sound })
      else sound()
    },
    step() {
      if (held.length === 0) return
      held = held.filter((entry) => {
        if (entry.claim.claimed) return false
        if (entry.frames-- > 0) return true
        close(entry.claim)
        entry.sound()
        return false
      })
    },
    reset() {
      open.length = 0
      held = []
    },
  }
}
