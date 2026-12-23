import { skeleton as pure } from '@adatechnology/game-characters'
import { beforeAll, describe, expect, it } from 'vitest'

import { openKickBench } from './helpers/kick-bench'
import { openPunchBench } from './helpers/punch-bench'
import type { Vec } from './helpers/punch-bench'

/** The player's shove puts both palms on the place under the aim (the shoulders, the chest, the belly, or the same of the back): measured on the bodies as drawn at the contact. */

/** The most a palm may be from the skin, and how deep a joint of the hand may be in the body (metres). */
const ON_SKIN = 0.03
const INSIDE = 0.012
/** The most the way of a palm bends from frame to frame (metres a frame squared): the clip alone bends it by 0.22, thrown from the guard with the body turning to its aim by 0.35. */
const JUMP = 0.4
const HAND = ['wrist', 'indexMCP', 'middleMCP', 'middlePIP', 'middleDIP'] as const
const REGION: Readonly<Record<pure.PushPlace, pure.AimRegion>> = { shoulders: 'upperArmL', chest: 'chest', belly: 'stomach' }

let bench: Awaited<ReturnType<typeof openPunchBench>>
let kicks: ReturnType<typeof openKickBench>
beforeAll(async () => {
  bench = await openPunchBench()
  kicks = openKickBench(bench)
}, 600000)

/** Shoves `id` from `at` metres, `round` degrees round it from its front, at `place`; lists what is wrong. */
const check = (id: string, at: number, place: pure.PushPlace, view: 'first' | 'third' = 'first', round = 0): string[] => {
  const { room, play, frames, avatar, bodyOf, posedOf, placeOf, standAt, rested, drawnGap } = bench
  expect(play.cast(id, 'untrained')).toBe(true)
  rested(id)
  // from behind: it has done with the last shove and turned back to where it stood
  if (round !== 0) frames(900)
  room.setCameraMode(view)
  // from behind, the same place of the back (its chest a little higher: the line of the eye comes down on it)
  const front = placeOf(id, REGION[place])
  const { x: bx, z: bz } = bodyOf(id)
  const to: Vec = round === 180 ? [2 * bx - front[0], front[1] + (place === 'chest' ? 0.05 : 0), 2 * bz - front[2]] : front
  const aim = (): void => (view === 'third' ? kicks.crosshairAt(id, at, to) : standAt(id, at, to, round))
  aim()
  frames(20)
  aim()
  frames(1)
  const { contacts } = play.fight
  const { landed } = play.shoves
  expect(play.shove({ impulse: 1 })).toBe(true)
  const palms = pure.createPalmPush(avatar().skeleton)
  /** The other body as drawn after the frame, and as it was before it: it answers in the very frame of the contact. */
  const skin = pure.createBodySkin()
  const stood = pure.createBodySkin()
  const readBody = (into: pure.BodySkin): void => {
    const { x, z, yaw } = bodyOf(id)
    into.read({ skeleton: play.npcOf(id)!.skeleton, posed: posedOf(id), frame: { x, y: 0, z, yaw } })
  }
  const out = new Float64Array(3)
  const world = (p: ArrayLike<number>): Vec => {
    const { position, rotation } = avatar().root
    const c = Math.cos(rotation.y), s = Math.sin(rotation.y)
    return [position.x + p[0]! * c + p[2]! * s, position.y + p[1]!, position.z - p[0]! * s + p[2]! * c]
  }
  const palmsNow = (): Vec[] => (['L', 'R'] as const).map((side) => {
    palms.palmAt(avatar().drawn, side, out)
    return world(out)
  })
  let gap = Infinity
  let inside = 0
  let jump = 0
  let track: Vec[][] = []
  for (let i = 0; i < 120 && avatar().fight.state === 'strike'; i++) {
    readBody(stood)
    frames(1)
    readBody(skin)
    const now = palmsNow()
    track = [...track, now].slice(-3)
    if (track.length === 3) now.forEach((p, k) => {
      const b = Math.hypot(...([0, 1, 2] as const).map((c) => p[c] - 2 * track[1]![k]![c] + track[0]![k]![c]))
      jump = Math.max(jump, b)
    })
    if (gap === Infinity) {
      const { skeleton, drawn } = avatar()
      for (const side of ['L', 'R']) for (const joint of HAND) {
        const j = skeleton.index.get(`${joint}${side}`)! * 3
        const at = world(drawn.position.subarray(j, j + 3))
        const touched = play.fight.contacts > contacts ? stood.distance(...at) : -Infinity
        inside = Math.max(inside, -Math.max(skin.distance(...at), touched))
      }
    }
    // the body answers in the very frame of the contact: as it stood just before counts too (as the kicks' bench does)
    if (play.fight.contacts > contacts && gap === Infinity) gap = Math.max(...now.map((p) => Math.min(drawnGap(p), Math.abs(stood.distance(...p)))))
  }
  const got = play.fight.shove
  room.setCameraMode('first')
  const row = `shove ${id} ${at} m ${view} ${round}: ${place} -> ${got?.place}${play.shoves.landed > landed ? '' : ' missed'}, palms ${(gap * 100).toFixed(1)}, inside ${(inside * 100).toFixed(1)}, jump ${(jump * 100).toFixed(1)} cm`
  console.log(row)
  return play.shoves.landed > landed && got?.body === id && got.place === place && gap <= ON_SKIN && inside <= INSIDE && jump <= JUMP ? [] : [row]
}

const PLACES: readonly pure.PushPlace[] = ['shoulders', 'chest', 'belly']

describe('the shove goes to the place under the aim', () => {
  it('both palms arrive flat on the shoulders, the chest or the belly, on a tall, an elderly and an average body', () => {
    const wrong: string[] = []
    for (const id of ['tall_m', 'elder_m', 'average_f']) for (const at of [0.6, 0.8]) for (const place of PLACES) wrong.push(...check(id, at, place))
    expect(wrong).toEqual([])
  }, 600000)
  it('in the third person, and from behind', () => {
    const wrong: string[] = []
    for (const place of PLACES) wrong.push(...check('tall_m', 0.8, place, 'third'), ...check('average_f', 0.7, place, 'first', 180))
    expect(wrong).toEqual([])
  }, 600000)
})
