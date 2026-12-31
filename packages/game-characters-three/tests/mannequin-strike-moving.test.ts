import { beforeAll, describe, expect, it } from 'vitest'

import type { MannequinAvatar } from '../src/avatar/mannequin-avatar'
import { openPunchBench } from './helpers/punch-bench'

/**
 * A fist lands on the skin though one of the two moves as it does: the body struck, posed after the player in the same frame, or the player, whose trunk its walking legs turn. The bench is this file's own and
 * nothing here waits on the clock of the machine: the phase of each body's movement is the same in every run.
 */
/** How far the closed fist may be from the skin drawn (`fistGap`), and its knuckle from the height of the region marked, metres, as in `mannequin-strike-step.test.ts`. */
const FIST_ON_SKIN = 0.02
const ON_REGION = 0.06
const ON_HEAD = 0.13
/** How deep the fist may be in the body's shell, metres: a thin arm is struck on its outer part, the fingers round it (3.5 cm in with neither of the two moving); the head and the trunk on their skin. */
const IN_ARM = 0.036
const IN_BODY = 0.01
/** What going on with the skin may cost a fist already on it, metres. */
const NO_WORSE = 0.002

let bench: Awaited<ReturnType<typeof openPunchBench>>
beforeAll(async () => {
  bench = await openPunchBench()
}, 600000)

type Moment = {
  readonly away: number
  readonly degrees: number
  /** Frames the body stood rested before the player came to it, and from the turn of the view to the press. */
  readonly wait: number
  readonly early: number
  /** Keys held from before the press to the contact. */
  readonly keys?: readonly string[]
  /** Let go of the keys this many frames before the press. */
  readonly letGo?: number
  readonly strike?: 'punch_right' | 'shove'
}

const press = (type: 'keydown' | 'keyup', keys: readonly string[]): void => {
  for (const code of keys) window.dispatchEvent(new KeyboardEvent(type, { code }))
}

/** The strike of a player at `away` metres, the view turned `degrees` off the body, at its contact; `left`: the fist as it was before it went on with the skin (`followStruck`), on the same bodies. */
const landingOf = ({ away, degrees, wait, early, keys = [], letGo, strike = 'punch_right' }: Moment) => {
  const { play, room, frames, standAt, placeOf, rested, avatar, posedOf, bodyOf, fistGap, fistOn, knuckleOf } = bench
  const region = strike === 'shove' ? 'chest' : 'head'
  // felled by the shove of the moment before, it gets up first: its head leans out past where the player is put, who would be turned with its back to it
  if (play.npcOf('elder_m')!.kick.down) frames(1800, () => play.npcOf('elder_m')!.kick.down === null)
  expect(play.npcOf('elder_m')!.kick.down).toBeNull()
  rested('elder_m')
  frames(wait)
  standAt('elder_m', away, placeOf('elder_m', region))
  frames(20)
  standAt('elder_m', away, placeOf('elder_m', region))
  // (the body goes down on its knees first)
  press('keydown', keys)
  frames(keys.includes('KeyC') ? 40 : 2)
  room.viewControl.turnBy(0, (degrees * Math.PI) / 180)
  frames(early)
  if (letGo !== undefined) {
    press('keyup', keys)
    frames(letGo)
  }
  const me: { -readonly [K in keyof MannequinAvatar]: MannequinAvatar[K] } = avatar()
  const { followStruck, mannequin } = me
  const { apply } = mannequin
  const { contacts, hits } = play.fight
  const { landed } = play.shoves
  const seconds: (number | null | undefined)[] = []
  let left: { readonly skin: number; readonly depth: number } | null = null
  /** How far over the floor the middle of the upper arm struck (or the head) is from the player. */
  const farNow = (): number => {
    const posed = posedOf('elder_m')
    const { x, z, yaw } = bodyOf('elder_m')
    const joints = (play.fight.punch?.region === 'upperArmL' ? ['shoulderL', 'elbowL'] : ['eyeL', 'eyeR']).map((id) => play.npcOf('elder_m')!.skeleton.index.get(id)! * 3)
    const [px, pz] = [0, 2].map((c) => joints.reduce((sum, j) => sum + posed.position[j + c]! / joints.length, 0)) as [number, number]
    return Math.hypot(x + px * Math.cos(yaw) + pz * Math.sin(yaw) - me.root.position.x, z - px * Math.sin(yaw) + pz * Math.cos(yaw) - me.root.position.z)
  }
  let was = 0
  let came = 0
  try {
    me.followStruck = () => {
      const { hand } = me.fight.fistOf(me.fight.strike!)!
      left = { skin: fistGap(hand), depth: fistOn('elder_m', hand).depth }
      came = was - farNow()
      mannequin.apply = (...args) => {
        seconds.push(args[4])
        apply(...args)
      }
      followStruck()
      mannequin.apply = apply
    }
    expect(strike === 'shove' ? play.shove() : play.act(strike)).toBe(true)
    frames(240, () => {
      if (play.fight.contacts > contacts) return true
      was = farNow()
      return false
    })
  } finally {
    me.followStruck = followStruck
    mannequin.apply = apply
    press('keyup', keys)
  }
  const fist = me.fight.fistOf(me.fight.strike!)!
  const { hand } = fist
  const { part, depth } = fistOn('elder_m', hand)
  const marked = play.fight.punch?.region ?? region
  const along = Math.abs(knuckleOf(hand)[1] - placeOf('elder_m', marked)[1])
  return {
    hit: strike === 'shove' ? play.shoves.landed > landed : play.fight.hits > hits,
    skin: fistGap(hand), other: fist.other ? fistGap(hand === 'L' ? 'R' : 'L') : 0, part, depth, along, region: marked, gait: me.locomotion.id, left: left as { readonly skin: number; readonly depth: number } | null, came, seconds,
    onMark: marked === 'head' ? part === 'head' && along < ON_HEAD : part !== 'head' && along < ON_REGION,
  }
}

const cm = (metres: number): string => `${(metres * 100).toFixed(1)} cm`

describe('a punch with one of the two moving at the contact', () => {
  const run = (moments: readonly Moment[], gait: string, most = FIST_ON_SKIN, mostOther = most, aimed = true) => {
    const { play, room } = bench
    const wrong: string[] = []
    try {
      room.setCameraMode('third')
      expect(play.cast('elder_m', 'untrained')).toBe(true)
      const landings = moments.map((moment) => {
        const landing = landingOf(moment)
        const { hit, skin, other, part, depth, along, region, gait: played, left, came, seconds, onMark } = landing
        const row = `${JSON.stringify(moment)}: ${hit ? 'hit' : 'missed'}, mark on the ${region}, fist ${cm(skin)} off the skin (${left ? `${cm(left.skin)}, ${cm(left.depth)} deep` : 'not asked'} before it went on), the other ${cm(other)}, on the ${part}, ${cm(depth)} deep, ${cm(along)} off the height, the body came ${cm(came)}, drawn again ${seconds.length}`
        console.log(`strike moving: ${row}`)
        expect(played).toBe(gait)
        // the frame of the contact drawn again: the soft parts are not stepped, nor forgotten
        expect(seconds.every((each) => each === null)).toBe(true)
        const deep = depth > (part === 'arms' ? IN_ARM : IN_BODY)
        if (!hit || skin > most || other > mostOther || deep || (aimed && !onMark) || (left && skin > left.skin + NO_WORSE)) wrong.push(row)
        return landing
      })
      expect(wrong).toEqual([])
      return landings
    } finally {
      room.setCameraMode('first')
    }
  }

  // the second: the body goes back from the player and brings its guard up, its arm 2.1 cm on in the frame of the contact
  it('the body moves back and raises its guard in the frame of the contact', () => {
    const landings = run([{ away: 0.5, degrees: -45, wait: 0, early: 3 }, { away: 0.5, degrees: -45, wait: 7, early: 1 }], 'idle')
    // the same bodies in the same frame, the fist left where it was aimed
    expect(Math.max(...landings.map(({ left, skin }) => left!.skin - skin))).toBeGreaterThan(0.01)
  }, 300000)

  it('the body comes into the punch in the frame of the contact: the fist goes no deeper than it lands on one that stands', () => {
    const landings = run([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((wait) => ({ away: 0.5, degrees: -45, wait, early: 1 })), 'idle')
    expect(Math.max(...landings.map(({ came }) => came))).toBeGreaterThan(0.01)
  }, 300000)

  it('the player walks round the body as it strikes: the trunk turned by the gait does not take the fist off its goal', () => {
    run([{ away: 0.6, degrees: 0, wait: 0, early: 3, keys: ['KeyA'] }, { away: 0.8, degrees: 0, wait: 0, early: 3, keys: ['KeyA'] }, { away: 0.6, degrees: -45, wait: 0, early: 3, keys: ['KeyW'] }], 'walk')
  }, 300000)

  // KNOWN LIMIT: D held at 0.6 m, 2.2 cm off the head (6.5 to 11 before the fist was read off the walking legs): it may not get worse
  it('the player walks round to its right', () => {
    run([{ away: 0.6, degrees: 0, wait: 0, early: 3, keys: ['KeyD'] }], 'walk', 0.025)
  }, 300000)

  // KNOWN LIMIT: the second palm up to 10.7 cm off the chest (19 to 26 before the first was read off the walking legs, 1.2 to 4.3 at most moments); it may not get worse
  it('a walking shove from half a metre: read off the walking legs too, the first palm at the chest', () => {
    run([0, 1].map((wait) => ({ away: 0.45, degrees: 0, wait, early: 3, keys: ['KeyA'], strike: 'shove' as const })), 'walk', 0.035, 0.11)
  }, 300000)

  // KNOWN LIMIT: aimed at the head it lands on the chest, up to 6.6 cm off, as before: read off the crouched legs it stopped 22 to 26 cm short, so it is not (`mannequin-avatar.ts`)
  it('a crouched punch is not read off its legs', () => {
    run([{ away: 0.6, degrees: 0, wait: 0, early: 3, keys: ['KeyC'] }, { away: 0.8, degrees: 0, wait: 0, early: 3, keys: ['KeyC'] }], 'crouch_idle', 0.07, 0.07, false)
  }, 300000)

  it('nor one thrown as the player comes up from the crouch', () => {
    run([2, 5].map((letGo) => ({ away: 0.6, degrees: 0, wait: 0, early: 3, keys: ['KeyC'], letGo })), 'idle', 0.07, 0.07, false)
  }, 300000)
})
