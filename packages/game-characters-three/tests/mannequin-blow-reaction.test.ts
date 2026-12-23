import { skeleton as pure } from '@adatechnology/game-characters'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { RoomAvatar } from '@adatechnology/game-test-room'
import * as THREE from 'three'
import { beforeAll, describe, expect, it } from 'vitest'

import type { MannequinAvatar } from '../src/test-area/mannequin-avatar'
import { MANNEQUIN_AREA_ID, createMannequinTestModule } from '../src/testing'
import { CHILD_PRESET } from './helpers/mannequin-row'
import { suiteRoomPhysics } from './support/room-physics'

/**
 * Every blow that touches a body is seen on it, from the frame of the contact (owner, 2026-12-22: "os golpes sempre têm ação e reação, mesmo em defesa e esquiva"; the elder who blocked stood still):
 * landed, stopped by the high or the low guard, slipped, from the front, the side and the back, one after another. Measured on the bodies as they are drawn, in the first 0.3 s.
 */

/** The owner's least to be seen: degrees of the head and the trunk, metres of the guard's hand against the chest. */
const LIGHT_HEAD = 12
const STRONG_HEAD = 20
const BODY_TRUNK = 8
const GUARD_TRUNK = 6
const GUARD_GIVE = 0.04
const SEEN = 18
/** The most a joint of the trunk or the head turns from one frame to the next (degrees; a head hit hard turns at some 700 degrees a second), and the most a planted foot moves (metres). */
const NO_JUMP = 16
const FOOT_STILL = 0.03
/** The most a hand moves against the chest from one frame to the next (metres; 9 m/s, a hand thrown up). */
const HAND_JUMP = 0.15

type Bench = ReturnType<typeof openNow>
type Shot = { readonly head: number; readonly trunk: number; readonly give: number; readonly jump: number; readonly foot: number; readonly first: number; readonly slip: number; readonly how: string; readonly path: 'raised' | 'low' | 'staged' | '' }

/** The room with the mode just entered: nothing waited for, no answer staged yet. */
const openNow = () => {
  const dom = document.createElement('canvas')
  const renderer = { domElement: dom, shadowMap: { enabled: false, type: 0 }, setSize: () => undefined, setPixelRatio: () => undefined, render: () => undefined, dispose: () => undefined } as unknown as THREE.WebGLRenderer
  const room = createTestRoom({ physics: suiteRoomPhysics(), THREE, container: document.body.appendChild(document.createElement('div')), locale: 'pt-BR', catalog: [], renderer, ui: false })
  let before: RoomAvatar | null = null
  const module = createMannequinTestModule({
    child: CHILD_PRESET,
    playerAvatar: {
      set: (avatar) => {
        before ??= room.avatar
        room.setAvatar(avatar as unknown as RoomAvatar)
      },
      clear: () => room.setAvatar(before),
      struck: (hit) => room.strikePlayer(hit),
    },
  })
  expect(room.loadModule(module as never).problems).toEqual([])
  room.openArea(MANNEQUIN_AREA_ID)
  const play = module.play!
  const frames = (count: number, until?: () => boolean): void => {
    for (let i = 0; i < count; i++) {
      room.update(1 / 60)
      if (until?.()) return
    }
  }
  // the tall man is the player: the elder, the adult woman and the strong man stand about
  play.enter('tall_m')
  frames(40)
  const avatar = (): MannequinAvatar => room.avatar as unknown as MannequinAvatar
  const bodyOf = (id: string) => play.others.find((other) => other.id === id && !other.pair)!
  const standAt = (id: string, at: number, height: number, round = 0): void => {
    const body = bodyOf(id)
    const way = body.yaw + (round * Math.PI) / 180
    room.look([body.x + Math.sin(way) * at, 1.6, body.z + Math.cos(way) * at], [body.x, height, body.z])
  }
  const heightOf = (id: string, region: 'head' | 'body'): number => {
    const { measures } = play.npcOf(id)!.skeleton
    const { underbust, waist } = measures.sections.torso
    return region === 'head' ? measures.eyeHeight - 0.03 : underbust.height + 0.4 * (waist.height - underbust.height)
  }
  const rested = (id: string): void => {
    standAt(id, 3.4, 1.4)
    // nothing is measured while it rests: longer frames
    for (let i = 0; i < 300; i++) {
      room.update(1 / 20)
      if (play.npcOf(id)!.hurt === null && play.npcOf(id)!.armed < 0.05 && play.fight.reacting.length === 0 && avatar().fight.state === 'off') break
    }
    for (let i = 0; i < 16; i++) room.update(1 / 20)
    play.fightVitals(id)?.reset()
    play.fightVitals('player')?.reset()
  }
  const posedOf = (id: string): pure.PosedSkeleton => {
    const { skeleton } = play.npcOf(id)!
    const posed = pure.createPosedSkeleton(skeleton)
    pure.poseSkeleton(skeleton, play.shownPoseOf(id)!, posed)
    return posed
  }
  const answered = (): number => play.fight.hits + play.fight.blocked + play.fight.dodged
  /** Throws `strike` and runs to the frame it touches the body; false when it never does. */
  const strikeTo = (id: string, strike: string): pure.PosedSkeleton | null => {
    const was = answered()
    if (!play.act(strike)) return null
    for (let i = 0; i < 120; i++) {
      const posed = posedOf(id)
      frames(1)
      if (answered() > was) return posed
      if (i > 10 && avatar().fight.state !== 'strike') return null
    }
    return null
  }
  return { play, frames, avatar, bodyOf, standAt, heightOf, rested, posedOf, strikeTo }
}

const open = async (): Promise<Bench> => {
  const made = openNow()
  const solved = made.play.ready()
  made.frames(1)
  await solved
  return made
}

/** The angle between two turns of joint `j` (degrees). */
const turned = (a: pure.PosedSkeleton, b: pure.PosedSkeleton, j: number): number => {
  let dot = 0
  for (let c = 0; c < 4; c++) dot += a.orientation[j * 4 + c]! * b.orientation[j * 4 + c]!
  return (2 * Math.acos(Math.min(1, Math.abs(dot))) * 180) / Math.PI
}
/** The place of joint `j` in the frame of joint `of`. */
const placeIn = (posed: pure.PosedSkeleton, j: number, of: number): THREE.Vector3 => {
  const at = (k: number): THREE.Vector3 => new THREE.Vector3().fromArray(posed.position, k * 3)
  return at(j).sub(at(of)).applyQuaternion(new THREE.Quaternion().fromArray(posed.orientation, of * 4).invert())
}

let bench: Bench
beforeAll(async () => {
  bench = await open()
}, 600000)

const PUNCHES = ['jab', 'punch_right', 'hook', 'uppercut'] as const
const BODIES = ['elder_m', 'average_f', 'strong_m'] as const
const NEARS = [0.5, 0.7, 1] as const

/** What shows on `id` in the 0.3 s after `strike` touches it, thrown from `at` metres, `round` degrees round it. */
const shotOf = (id: string, strike: string, at: number, height: number, round = 0): Shot | null => {
  const { play, frames, bodyOf, standAt, posedOf, strikeTo } = bench
  const { skeleton } = play.npcOf(id)!
  const joint = (name: string): number => skeleton.index.get(name)!
  // the view takes the new place the frame after
  standAt(id, at, height, round)
  frames(2)
  standAt(id, at, height, round)
  frames(1)
  const stops = { raised: play.fight.guardStops, low: play.fight.lowStops }
  const count = { landed: play.fight.landed, blocked: play.fight.blocked, dodged: play.fight.dodged }
  const thrown = posedOf(id)
  const start = strikeTo(id, strike)
  if (!start) return null
  const how = play.fight.dodged > count.dodged ? 'dodged' : play.fight.blocked > count.blocked ? 'blocked' : play.fight.landed > count.landed ? 'landed' : 'touched'
  // the three ways a guard stops a blow: raised in time without a staged block, the low guard, the staged block
  const path = how !== 'blocked' ? '' : play.fight.guardStops > stops.raised ? 'raised' : play.fight.lowStops > stops.low ? 'low' : 'staged'
  const [head, chest] = [joint('head'), joint('thoracic')]
  const spine = ['lumbar', 'thoracic', 'neck', 'head'].map(joint)
  const wrists = ['wristL', 'wristR'].map(joint)
  const ankles = ['ankleL', 'ankleR'].map(joint)
  const place = bodyOf(id)
  let shot = { head: 0, trunk: 0, give: 0, jump: 0, foot: 0, first: 0 }
  let last = start
  for (let i = 0; i < SEEN; i++) {
    const now = posedOf(id)
    const here = bodyOf(id)
    const stood = Math.hypot(here.x - place.x, here.z - place.z) < 1e-6 && here.yaw === place.yaw && play.npcOf(id)!.state !== 'turning' && play.npcOf(id)!.state !== 'backing'
    shot = {
      head: Math.max(shot.head, turned(start, now, head)),
      trunk: Math.max(shot.trunk, turned(start, now, chest)),
      give: Math.max(shot.give, ...wrists.map((wrist) => placeIn(now, wrist, chest).distanceTo(placeIn(start, wrist, chest)))),
      jump: Math.max(shot.jump, ...spine.map((j) => turned(last, now, j))),
      foot: stood ? Math.max(shot.foot, ...ankles.map((j) => Math.hypot(now.position[j * 3]! - start.position[j * 3]!, now.position[j * 3 + 2]! - start.position[j * 3 + 2]!))) : shot.foot,
      first: i === 2 ? Math.max(turned(start, now, head), turned(start, now, chest)) : shot.first,
    }
    last = now
    frames(1)
  }
  // a slip is over by the contact: what the trunk turned from the blow's set-up to it
  return { ...shot, slip: turned(thrown, start, chest), how, path }
}
const told = (name: string, shot: Shot): void =>
  console.log(`reaction | ${name} | ${shot.how} ${shot.path} | head ${shot.head.toFixed(1)} | trunk ${shot.trunk.toFixed(1)} | hand ${(shot.give * 100).toFixed(1)} cm | 3rd frame ${shot.first.toFixed(1)} | jump ${shot.jump.toFixed(1)} | foot ${(shot.foot * 100).toFixed(1)} cm${shot.how === 'dodged' ? ` | slipped ${shot.slip.toFixed(1)}` : ''}`)

/** What `shot` fails of the owner's least for a blow of `strike` to `region`. */
const failsOf = (name: string, strike: string, region: 'head' | 'body', shot: Shot): string[] => {
  const out: string[] = []
  const least = (what: string, value: number, wanted: number): void => {
    if (value < wanted) out.push(`${name} (${shot.how}): ${what} ${value.toFixed(3)} under ${wanted}`)
  }
  if (shot.how === 'blocked') {
    least('trunk', shot.trunk, GUARD_TRUNK)
    least('hand', shot.give, GUARD_GIVE)
  } else if (region === 'body') least('trunk', shot.trunk, BODY_TRUNK)
  else if (shot.how !== 'dodged') least('head', shot.head, strike === 'jab' || strike === 'uppercut' ? LIGHT_HEAD : STRONG_HEAD)
  if (shot.how !== 'dodged') least('third frame', shot.first, 1)
  if (shot.jump > NO_JUMP) out.push(`${name} (${shot.how}): jumps ${shot.jump.toFixed(1)} degrees in a frame`)
  // (pivoting, pushing or slipping the feet are its own steps)
  if (shot.how !== 'dodged' && !/round|0\.5 m/.test(name) && shot.foot > FOOT_STILL) out.push(`${name} (${shot.how}): a foot slides ${(shot.foot * 100).toFixed(1)} cm`)
  return out
}

describe('a blow that touches a body is seen on it', () => {
  for (const id of BODIES) {
    it(`${id}, its guard up or its hands down, from the front`, () => {
      const { play, rested, heightOf } = bench
      const fails: string[] = []
      const seen = { blocked: 0, landed: 0 }
      const cases = [
        ['defensive', 'head', NEARS],
        ['untrained', 'head', NEARS],
        ['defensive', 'body', [0.5, 0.7]],
      ] as const
      for (const [temperament, region, nears] of cases) {
        expect(play.cast(id, temperament, 'block')).toBe(true)
        for (const strike of PUNCHES)
          for (const at of nears) {
            rested(id)
            const name = `${id} ${temperament} ${region} ${strike} ${at} m`
            const shot = shotOf(id, strike, at, heightOf(id, region))
            if (!shot) {
              console.log(`reaction | ${name} | no contact`)
              continue
            }
            if (shot.how === 'blocked' || shot.how === 'landed') seen[shot.how]++
            told(name, shot)
            fails.push(...failsOf(name, strike, region, shot))
          }
      }
      expect(fails).toEqual([])
      expect(seen.blocked, 'blows its guard stopped').toBeGreaterThanOrEqual(8)
      expect(seen.landed, 'blows that landed').toBeGreaterThanOrEqual(12)
    }, 600000)
    it(`${id}, from the side and from behind`, () => {
      const { play, rested, heightOf } = bench
      const fails: string[] = []
      let touched = 0
      expect(play.cast(id, 'defensive', 'block')).toBe(true)
      for (const round of [90, 180])
        for (const strike of PUNCHES)
          for (const region of ['head', 'body'] as const) {
            rested(id)
            const shot = shotOf(id, strike, 0.6, heightOf(id, region), round)
            if (!shot) continue
            touched++
            const name = `${id} ${round} round ${region} ${strike}`
            told(name, shot)
            fails.push(...failsOf(name, strike, region, shot))
          }
      expect(fails).toEqual([])
      expect(touched).toBeGreaterThanOrEqual(12)
    }, 600000)
  }
  it('a fighter with its guard up slips a blow or stops it, high and low, and moves', async () => {
    const { play, frames, rested, heightOf, standAt } = bench
    const fails: string[] = []
    const seen = { dodged: 0, low: 0, staged: 0, raised: 0 }
    for (const id of BODIES)
      for (const [style, region] of [['dodge', 'head'], ['block', 'head'], ['block', 'body']] as const) {
        expect(play.cast(id, 'fighter', style)).toBe(true)
        frames(2)
        // the answers of its new style, solved
        await play.ready()
        for (const strike of ['jab', 'punch_right']) {
          rested(id)
          // a blow in the air first: it sees the player fight and puts its guard up; the player's hands go down again, so its blow comes from its whole set-up
          standAt(id, 1.6, 1.4)
          frames(2)
          play.act('jab')
          frames(100)
          const shot = shotOf(id, strike, 0.7, heightOf(id, region))
          if (!shot) continue
          if (shot.how === 'dodged') seen.dodged++
          else if (shot.path) seen[shot.path]++
          const name = `${id} fighter ${style} ${region} ${strike}`
          told(name, shot)
          if (shot.how === 'dodged' && shot.slip < BODY_TRUNK) fails.push(`${name}: slips with ${shot.slip.toFixed(1)} degrees of the trunk`)
          fails.push(...failsOf(name, strike, region, shot))
        }
      }
    expect(fails).toEqual([])
    expect(seen.dodged, 'blows slipped').toBeGreaterThan(0)
    expect(seen.staged, 'blows stopped by a staged block').toBeGreaterThan(0)
    expect(seen.low, 'blows stopped by the low guard').toBeGreaterThan(0)
  }, 600000)
  it('in a room just opened, before any answer is staged, a blow is taken and shows', () => {
    const fresh = openNow()
    const was = bench
    bench = fresh
    try {
      const id = 'elder_m'
      expect(fresh.play.cast(id, 'untrained')).toBe(true)
      const { landed } = fresh.play.fight
      const health = fresh.play.fightVitals(id)!.state.health
      const shot = shotOf(id, 'jab', 0.7, fresh.heightOf(id, 'head'))!
      told('elder_m not staged yet jab', shot)
      expect(fresh.play.fight.reacting, 'no staged answer').toEqual([])
      expect(failsOf('not staged', 'jab', 'head', shot)).toEqual([])
      expect(fresh.play.fight.landed).toBe(landed + 1)
      expect(fresh.play.fightVitals(id)!.state.health).toBeLessThan(health)
    } finally {
      bench = was
    }
  }, 600000)
  it('blows one after another each show, with no jump, and the body goes back to its pose', () => {
    const { play, frames, rested, heightOf, standAt, posedOf } = bench
    for (const [id, temperament] of [['elder_m', 'defensive'], ['average_f', 'untrained']] as const) {
      expect(play.cast(id, temperament, 'block')).toBe(true)
      rested(id)
      const { skeleton } = play.npcOf(id)!
      const spine = ['lumbar', 'thoracic', 'neck', 'head'].map((name) => skeleton.index.get(name)!)
      const hands = ['wristL', 'wristR'].map((name) => skeleton.index.get(name)!)
      const chest = skeleton.index.get('thoracic')!
      const calm = posedOf(id)
      standAt(id, 0.7, heightOf(id, 'head'))
      frames(2)
      let last = posedOf(id)
      let was = play.fight.hits + play.fight.blocked
      let touches = 0
      let turn = 0
      let hand = 0
      for (let i = 0; i < 520; i++) {
        if (i < 110) {
          standAt(id, 0.7, heightOf(id, 'head'))
          // it stays on its feet however many it takes
          play.fightVitals(id)!.reset()
          if (i % 12 === 0) play.act(PUNCHES[Math.floor(i / 12) % 4]!)
        } else if (i === 111) standAt(id, 3.4, 1.4)
        frames(1)
        const now = posedOf(id)
        turn = Math.max(turn, ...spine.map((j) => turned(last, now, j)))
        // (before the first blow touches it, its hands go up to the guard)
        if (touches > 0) hand = Math.max(hand, ...hands.map((j) => placeIn(now, j, chest).distanceTo(placeIn(last, j, chest))))
        const count = play.fight.hits + play.fight.blocked
        if (count > was) touches++
        was = count
        last = now
      }
      rested(id)
      const back = Math.max(...spine.map((j) => turned(calm, posedOf(id), j)))
      console.log(`reaction | ${id} ${temperament}: ${touches} blows in a row, the most a joint turns in a frame ${turn.toFixed(1)}, a hand moves ${(hand * 100).toFixed(1)} cm, ${back.toFixed(1)} degrees from its pose after`)
      expect(touches).toBeGreaterThanOrEqual(3)
      expect(turn).toBeLessThan(NO_JUMP)
      expect(hand).toBeLessThan(HAND_JUMP)
      expect(back).toBeLessThan(6)
    }
  }, 600000)
})
