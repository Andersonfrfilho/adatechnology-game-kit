import { STRIKE_IDS } from './animation-catalogue'
import type { BodyAnimation } from './animation-catalogue'
import { mirrorAngles } from './demo-sequences'
import type { SequenceKey } from './demo-sequences'
import type { Side } from './joints'

/**
 * Right-handed and left-handed fighters (owner, 2026-12-20: "lutadores destros e canhotos de verdade"). A body has a handedness; the right-handed fights orthodox (the left fist and the left foot
 * ahead, the strong right hand behind) and the left-handed fights southpaw: the guard, the strikes, the kicks and the steps in the mirror, the right fist and the right foot ahead. The clips are
 * made once, for the orthodox guard; a southpaw's are their mirror (`mirrorKeysOf`: left and right swap, the turns about the long axis and the bends to a side change sign), made once for the body,
 * under the same ids, so everything that reads a clip (which hand throws, where the fist lands, the cone of the aim, the defence that meets it) reads the southpaw's own arm.
 */
export type Handedness = 'right' | 'left'

/**
 * The share of people who are left-handed (declared, from a pooled estimate of the literature: about one in nine, 10.6 %; Papadatou-Pastou et al. 2020, Psychological Bulletin 146(6)). A body that is
 * cast, not chosen, is left-handed with this chance, the same each time for the same seed; a game passes its own.
 */
export const LEFT_HANDED_SHARE = 0.11

/** The side of the lead fist and foot in the guard of a body of `handedness`: the right-handed leads with its left (orthodox), the left-handed with its right (southpaw). */
export const leadOfHandedness = (handedness: Handedness): Side => (handedness === 'left' ? 'R' : 'L')
/** The handedness of the body that leads with `lead`. */
export const handednessOfLead = (lead: Side): Handedness => (lead === 'R' ? 'left' : 'right')

/** A 32-bit FNV-1a hash of `text`, 0 to 1 (the roll of a body cast by its id). */
const rollOf = (text: string): number => {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193)
  h ^= h >>> 15
  h = Math.imul(h, 0x2c1b3c6d)
  h ^= h >>> 12
  return (h >>> 0) / 4294967296
}

/** The handedness of the body cast from `seed` (a body's id, with the world's seed): left-handed when the roll falls under `leftShare`; the same seed always gives the same hand. */
export const handednessOfSeed = (seed: string | number, leftShare: number = LEFT_HANDED_SHARE): Handedness => (rollOf(`hand:${seed}`) < leftShare ? 'left' : 'right')

/** The clips of the catalogue that depend on which side leads: the guard, the punches, the shove and the front kick (a kick clip of `kicks.ts` names its own leg and guard). */
const HANDED_CLIPS: ReadonlySet<string> = new Set(['fight_guard', 'front_kick', 'shove_two_hands', ...STRIKE_IDS])
/** Whether clip `id` is played in the mirror by a body that leads with its right (`handedAnimationOf`). */
export const isHandedClip = (id: string): boolean => HANDED_CLIPS.has(id)

/** A key as seen in a mirror: left and right swapped, the turns and the bends of the central joints reversed, the root's sideways shift reversed. Involutive. */
export const mirrorKeyOf = (key: SequenceKey): SequenceKey => ({
  ...key,
  angles: mirrorAngles(key.angles),
  ...(key.root ? { root: [-key.root[0], key.root[1], key.root[2]] as const } : {}),
})
/** The keys of a clip as seen in a mirror. The mirror of the mirror is the clip itself. */
export const mirrorKeysOf = (keys: readonly SequenceKey[]): SequenceKey[] => keys.map(mirrorKeyOf)

/**
 * The clip `animation` for a body that leads with `lead`: itself for the orthodox (`L`); for the southpaw (`R`) its mirror, under the same id, name and events (a clip that is not handed
 * is returned as it is). The mirror is made once per clip and body: the caller keeps it.
 */
export const handedAnimationOf = <T extends BodyAnimation>(animation: T, lead: Side): T =>
  lead === 'L' || !isHandedClip(animation.id) ? animation : { ...animation, keys: mirrorKeysOf(animation.keys) }

/**
 * The fighting guard (`fight_guard`) with the lead on `lead`'s side: the clip is the orthodox guard (the left fist and the left foot ahead); a southpaw (`R`) stands in its mirror (`handedAnimationOf`,
 * the one mirror of the clips: left and right swap, the spine's twist turns the other way, the root's sideways shift too). The strikes are mirrored the same way (`handedness.ts`). Its id is `<id>_southpaw`.
 */
export const fightGuardOf = (guard: BodyAnimation, lead: Side): BodyAnimation => (lead === 'L' ? guard : { ...handedAnimationOf(guard, lead), id: `${guard.id}_southpaw` })
