// How the player throws one of the dead back: with both hands, or with the sole of the foot when they are on a gun, which stays aimed.
import { skeleton } from '@adatechnology/game-characters'

/** @typedef {import('@adatechnology/game-test-room').TestRoom} TestRoom */
/** @typedef {import('@adatechnology/game-characters-three').MannequinHorde} MannequinHorde */
/** @typedef {import('@adatechnology/game-characters-three/testing').MannequinAvatar} MannequinAvatar */
/** @typedef {TestRoom & { readonly avatar: MannequinAvatar | null }} BenchRoom the room with the mannequin of the player in it */

const HANDS = 'shove_two_hands'
const CONTACT = 0.2
/** The kicks it may ask for, to be solved for the body that throws them before it does. */
export const PUSH_KICKS = /** @type {const} */ (['L', 'R']).map((lead) => skeleton.kickClipId('front', skeleton.kickLegOf('rear', lead), lead))

/** The belly of the body in that row of the horde, where the sole goes, and how thick it is there: `[x, y, z, radius]`; null once it is gone. */
/**
 * @param {Pick<MannequinHorde, 'bodyVolumes'>} horde
 * @param {number} row
 * @returns {number[] | null}
 */
export const bellyOf = (horde, row) => {
  // the trunk comes from the neck down
  const trunk = row < 0 ? undefined : [...(horde.bodyVolumes(row) ?? [])].filter(({ region }) => region === 1).at(-1)
  return trunk ? [...[0, 1, 2].map((k) => (trunk.start[k] + trunk.end[k]) / 2), trunk.radius] : null
}

/**
 * Seconds till it touches. `belly()`: the point of the one it is thrown at, which the foot stops on however near it is.
 * @param {TestRoom} room
 * @param {() => number[] | null} [belly]
 * @returns {number}
 */
export function pushOff(room, belly = () => null) {
  const { avatar, tool } = /** @type {BenchRoom} */ (room)
  if (tool?.def.action?.kind === 'firearm' && avatar?.skeleton) {
    const lead = avatar.lead?.() ?? 'L'
    const kick = skeleton.kickClipId('front', skeleton.kickLegOf('rear', lead), lead)
    const contact = skeleton.kickKeysReady(avatar.skeleton, kick) ? avatar.strike?.(kick) : null
    if (contact !== null && contact !== undefined) {
      avatar.aimNext?.((out) => {
        const at = belly()
        if (!at) return false
        const [x, , z] = room.playerPosition
        const far = Math.hypot(at[0] - x, at[2] - z) || 1
        out[0] = at[0] - ((at[0] - x) / far) * at[3]
        out[1] = at[1]
        out[2] = at[2] - ((at[2] - z) / far) * at[3]
        return true
      })
      return contact
    }
  }
  return avatar?.strike?.(HANDS) ?? CONTACT
}
