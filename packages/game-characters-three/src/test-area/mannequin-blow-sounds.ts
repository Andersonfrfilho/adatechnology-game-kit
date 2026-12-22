import { skeleton as pure } from '@adatechnology/game-characters'
import type { BlowId, HostBodySounds, Vec3 } from '@adatechnology/game-contracts'

/**
 * The sounds of the blows between the bodies of the area (owner: "temos os sons do movimento do golpe, mas não temos o de atingimento"): this only names the blow, the place hit and
 * its force, and asks the host (`ModuleHost.bodySounds`); what it sounds like is the host's. A host without the port leaves the area silent.
 */

/** Joules of the strongest blow (`BoutMove.force` 1): what the host turns into the level of the sound. */
const FULL_BLOW_JOULES = 400

/** How far into the blow's own track a contact of a staged action still counts: past it the frame that crossed it was not seen (the mode came back). */
const STAGED_LATE = 0.25

export const blowIdOf = (strike: string): BlowId => (strike === 'shove_two_hands' ? 'shove' : strike === 'front_kick' || pure.isKickClip(strike) ? 'kick' : 'punch')

export type BlowSides = { readonly from?: 'player'; readonly to?: 'player' }

export type StagedBlow = BlowSides & { readonly strike: string; readonly local: number; readonly skill: pure.SkillLevel; readonly attacker: Vec3; readonly target: Vec3 }

export type BlowSounds = {
  /** A strike was thrown, `toContact` seconds from its contact. */
  thrown(strike: string, at: ArrayLike<number>, toContact: number, sides?: BlowSides): void
  /** A strike met a body (never called for a miss or a dodge); `force` 0 to 1. */
  landed(strike: string, target: 'body' | 'head', at: ArrayLike<number>, force: number, sides: BlowSides & { readonly blocked?: boolean }): void
  /** A strike of a staged action (its track plays both bodies and the second takes it), called each frame: its swing and its hit are played once each, by the track's own clock. */
  staged(track: object, blow: StagedBlow, force: number): void
}

const vec = (at: ArrayLike<number>): Vec3 => [at[0]!, at[1]!, at[2]!]

export function createBlowSounds(port: () => HostBodySounds | undefined): BlowSounds {
  const tracks = new WeakMap<object, { local: number; swung: boolean; hit: boolean }>()
  const sounds: BlowSounds = {
    thrown(strike, at, toContact, sides) {
      port()?.swing(blowIdOf(strike), vec(at), { ...sides, toContact })
    },
    landed(strike, target, at, force, sides) {
      port()?.hit(blowIdOf(strike), target, vec(at), { ...sides, energyJ: force * FULL_BLOW_JOULES })
    },
    staged(track, blow, force) {
      let seen = tracks.get(track)
      if (!seen) tracks.set(track, (seen = { local: 0, swung: false, hit: false }))
      const contact = pure.interaction.strikePhasesOf(blow.strike, blow.skill).contact
      if (!seen.swung && blow.local > 0) {
        seen.swung = true
        if (blow.local < contact) sounds.thrown(blow.strike, blow.attacker, contact - blow.local, blow)
      }
      if (!seen.hit && seen.local < contact && blow.local >= contact) {
        seen.hit = true
        // the staged receiver takes it on the face (`duelInteraction`); the shove's palms on its chest
        if (blow.local - contact < STAGED_LATE) sounds.landed(blow.strike, blowIdOf(blow.strike) === 'shove' ? 'body' : 'head', blow.target, force, blow)
      }
      seen.local = blow.local
    },
  }
  return sounds
}
