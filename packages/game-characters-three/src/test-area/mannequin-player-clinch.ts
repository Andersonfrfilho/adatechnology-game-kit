import { skeleton as pure } from '@adatechnology/game-characters'

import type { AvatarClinchSource } from '../avatar/mannequin-avatar'
import { yawDelta } from '../avatar/mannequin-play-logic'
import type { FloorPlace } from '../avatar/mannequin-play-logic'
import type { RoomLets } from './mannequin-back-hop'
import { createFighterClinch, overOf } from './mannequin-clinch'
import type { ClinchBody } from './mannequin-clinch'

/**
 * A body about has the player in its arms (`mannequin-clinch.ts`, the two of a bout). The clinch goes on with the player's own body (`AvatarClinchSource`), so the two are drawn of the same moment, and the
 * body about takes its half after. The player is never stuck: a blow asked for is the knee or the shove that ends it, walking back pulls free, and it ends by itself in any case.
 */

/** The player and the body about, as `createFighterClinch` counts them. */
const NPC = 0
const PLAYER = 1
/** The view goes round with the pair no faster than this, radians a second: the pair's own turn, never a jolt. */
const VIEW_TURN = 0.9
/** The body goes back to the way the room has it facing this fast once it is let go, radians a second. */
const BACK_TURN = 3
/** One taken out of it standing (a shove, a stumble) goes from the pose it had into its own in this long, seconds. */
const TAKEN = 0.18
/** The one held is grabbed from its front: it faces the other within this, radians. */
export const HELD_FRONT = (50 * Math.PI) / 180

export type ClinchView = { readonly thirdPerson: boolean; turnBy(pitch: number, yaw: number): void; moveBy?(dx: number, dz: number): void }

export type PlayerClinch<Other extends object> = {
  /** Who has the player, until both stand apart again; or null. */
  readonly other: Other | null
  readonly move: pure.ClinchMove | null
  /** Whether the player is still in its arms: false once something else took the player out of them, or it is over. */
  readonly holds: boolean
  /** How far the player is still turned from the way the room has it facing, radians (`yaw` of the body less the room's). */
  readonly turned: number
  /** Whether `other` may grab the player now: both grown and the posture solved. */
  ready(other: ClinchBody, player: ClinchBody): boolean
  /** Solves a part of that posture. */
  solve(other: ClinchBody, player: ClinchBody): void
  begin(params: {
    readonly other: Other
    readonly bodies: readonly [ClinchBody, ClinchBody]
    /** The poses the two are drawn in, the body about first. */
    readonly shown: readonly [Float64Array, Float64Array]
    readonly tiredness: readonly [number, number]
    readonly rolls: readonly [number, number, number, number]
  }): void
  /** The player asks for a knee or a shove (true while it is held: the key does nothing else). */
  press(how: 'knee' | 'shove'): boolean
  /** The player walks back, once a press. */
  pull(tiredness: number): boolean
  /** One of the two was taken by something else. */
  lose(who: 'other' | 'player'): void
  /** Both let go now and part. */
  letGo(): void
  /** What the player's body draws; null once it is its own again and faces the way the room has it. */
  readonly source: AvatarClinchSource | null
  /** Ends the frame the player's body did or did not draw (`dt`): what happened in it (1 the knee of the player, 0 the other's). */
  settle(dt: number): { readonly knees: readonly (0 | 1)[]; readonly over: boolean }
  /** Where the body about stands. */
  place(): FloorPlace
  /** Lays its half on the pose it would be in. */
  lay(shown: Float64Array): void
  /** Over at once. */
  cancel(): void
}

export const createPlayerClinch = <Other extends object>(options: {
  readonly view: () => ClinchView | null
  /** The bodies about the two, and the ways the room allows. */
  readonly around: () => readonly FloorPlace[]
  readonly lets: RoomLets
}): PlayerClinch<Other> => {
  const clinch = createFighterClinch()
  let other: Other | null = null
  let source: AvatarClinchSource | null = null
  /** What each would be drawn in without it (the body about's of the frame before), and what they are drawn in. */
  let bases: [Float64Array, Float64Array] | null = null
  let drawn: [Float64Array, Float64Array] | null = null
  const lost = [false, false]
  /** How long ago each was taken out of it, seconds. */
  const lostFor = [0, 0]
  /** The pose `i` had in it going out of `pose`. */
  const leave = (i: number, pose: Float64Array): void => {
    const u = Math.min(1, lostFor[i]! / TAKEN)
    const left = 1 - u * u * (3 - 2 * u)
    const had = drawn![i]!
    for (let k = 3; k < pose.length; k++) pose[k] = pose[k]! + (had[k]! - pose[k]!) * left
  }
  let stepped = false
  let knees: (0 | 1)[] = []
  /** How far the body still is from the way the room has it facing, once let go. */
  let turned = 0
  const holds = (): boolean => clinch.move !== null && !lost[PLAYER]
  const roleOf = (i: number): pure.ClinchRole => (i === clinch.holder ? 0 : 1)
  const step = (dt: number): void => {
    stepped = true
    for (const event of clinch.step(dt, options.around(), options.lets)) if (event === 'knee') knees.push(clinch.move!.clinch.by === roleOf(PLAYER) ? 1 : 0)
    if (!bases || !drawn) return
    // (one taken out of it keeps the pose it had: it goes out of it by itself)
    const poses = drawn.map((pose, i) => (lost[i] ? Float64Array.from(pose) : pose)) as [Float64Array, Float64Array]
    for (const i of [NPC, PLAYER]) {
      if (lost[i]) lostFor[i] = lostFor[i]! + dt
      poses[i]!.set(bases[i]!)
    }
    clinch.lay(poses)
  }
  const release = (): void => {
    other = null
    bases = drawn = null
    clinch.cancel()
  }
  const made: AvatarClinchSource = {
    get holds() {
      return holds()
    },
    turn(dt, isDown) {
      if (holds() && !isDown) return 0
      turned = Math.sign(turned) * Math.max(0, Math.abs(turned) - BACK_TURN * dt)
      return turned
    },
    lay(pose, at, dt) {
      if (!clinch.move || !bases || !drawn) return null
      if (lost[PLAYER]) {
        leave(PLAYER, pose)
        return null
      }
      const before = clinch.placeOf(PLAYER)
      bases[PLAYER].set(pose)
      step(dt)
      const place = clinch.placeOf(PLAYER)
      const view = options.view()
      const turn = yawDelta(before.yaw, place.yaw)
      const { phase } = clinch.move.clinch
      if (view && !view.thirdPerson && turn !== 0 && (phase === 'hold' || phase === 'knee')) view.turnBy(0, Math.sign(turn) * Math.min(Math.abs(turn), VIEW_TURN * dt))
      view?.moveBy?.(place.x - at.x, place.z - at.z)
      pose.set(drawn[PLAYER])
      turned = yawDelta(at.yaw, place.yaw)
      return place
    },
    strike(id) {
      if (clinch.move) clinch.move.clinch.breakBy(pure.isKickClip(id) ? 'knee' : 'shove', roleOf(PLAYER))
    },
  }
  return {
    get other() {
      return other
    },
    get move() {
      return clinch.move
    },
    get holds() {
      return holds()
    },
    get turned() {
      return turned
    },
    get source() {
      return source
    },
    ready: (body, player) => clinch.ready([body, player], overOf([body, player], NPC)),
    solve: (body, player) => clinch.solve([body, player], overOf([body, player], NPC)),
    begin({ other: by, bodies, shown, tiredness, rolls }) {
      other = by
      lost.fill(false)
      lostFor.fill(0)
      knees = []
      bases = [Float64Array.from(shown[NPC]), Float64Array.from(shown[PLAYER])]
      drawn = [Float64Array.from(shown[NPC]), Float64Array.from(shown[PLAYER])]
      clinch.begin({ bodies, holder: overOf(bodies, NPC), by: NPC, breaks: false, shown, tiredness, rolls })
      stepped = true
      source = made
    },
    press(how) {
      if (!clinch.move || !holds()) return false
      clinch.move.clinch.breakBy(how, roleOf(PLAYER))
      return true
    },
    pull(tiredness) {
      if (!clinch.move || !holds()) return false
      clinch.move.clinch.pull(tiredness, roleOf(PLAYER))
      return true
    },
    lose(who) {
      const i = who === 'other' ? NPC : PLAYER
      if (!clinch.move || lost[i]) return
      lost[i] = true
      clinch.lose(i)
    },
    letGo: () => clinch.move?.clinch.letGo(),
    settle(dt) {
      // the player down or gone from the room draws nothing: the other still lets go
      if (clinch.move && !stepped) step(dt)
      stepped = false
      const out = { knees, over: clinch.move !== null && (clinch.move.over || (lost[NPC]! && lost[PLAYER]!)) }
      knees = []
      if (out.over) release()
      // the body its own again, the source stays until it faces the room's way and its pose is all its own
      if (!holds() && turned === 0 && (!bases || lostFor[PLAYER]! >= TAKEN)) source = null
      return out
    },
    place: () => clinch.placeOf(NPC),
    lay(shown) {
      if (!bases || !drawn) return
      if (lost[NPC]) {
        leave(NPC, shown)
        return
      }
      bases[NPC].set(shown)
      shown.set(drawn[NPC])
    },
    cancel() {
      release()
      source = null
      turned = 0
    },
  }
}
