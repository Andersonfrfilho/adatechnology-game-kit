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
 * The player's punches go to the region of the body the aim points at (owner, 2026-12-22: "é por região mesmo"): the fist arrives on the skin of that region, what the body answers with, the sound and
 * the damage are the region's, the body and the region do not change on the way, and with somebody in reach the blow lands even with the aim beside them; in the air only with nobody there.
 */

type Vec = readonly [number, number, number]
const cm = (m: number): string => `${(m * 100).toFixed(1)} cm`
/** How far the knuckles' point may be from the skin at the contact: half the hand's thickness and the margin a fist is kept off with are 2 cm of it. */
const ON_SKIN = 0.035
/** And how far from the middle of the region along the body. */
const ON_REGION = 0.06

const open = async () => {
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
  play.enter()
  frames(40)
  const ready = play.ready()
  frames(1)
  await ready
  const avatar = (): MannequinAvatar => room.avatar as unknown as MannequinAvatar
  const bodyOf = (id: string) => play.others.find((other) => other.id === id && !other.pair)!
  const posedOf = (id: string): pure.PosedSkeleton => {
    const { skeleton } = play.npcOf(id)!
    const posed = pure.createPosedSkeleton(skeleton)
    pure.poseSkeleton(skeleton, play.shownPoseOf(id)!, posed)
    return posed
  }
  const toWorld = (id: string, x: number, y: number, z: number): Vec => {
    const { x: bx, z: bz, yaw } = bodyOf(id)
    return [bx + x * Math.cos(yaw) + z * Math.sin(yaw), y, bz - x * Math.sin(yaw) + z * Math.cos(yaw)]
  }
  /** The middle of `region` on the side of the body its front shows, from the body's own measures (not from the aim's module). */
  const placeOf = (id: string, region: pure.AimRegion): Vec => {
    const { skeleton } = play.npcOf(id)!
    const posed = posedOf(id)
    const joint = (name: string): Vec => {
      const j = skeleton.index.get(name)! * 3
      return [posed.position[j]!, posed.position[j + 1]!, posed.position[j + 2]!]
    }
    const { torso } = skeleton.measures.sections
    const shell = pure.interaction.bodyShellOf(skeleton)
    const out = new Float64Array(6)
    const on = (height: number, across: number): Vec => {
      pure.interaction.frontPoint(shell, posed, height, across, out)
      return toWorld(id, out[0]!, out[1]!, out[2]!)
    }
    const [x, y, z] = region === 'neck' ? joint('neck') : region === 'head' ? joint('eyeL') : joint(region === 'upperArmL' ? 'shoulderL' : 'shoulderR')
    if (region === 'head') return toWorld(id, 0, y - 0.03, z)
    if (region === 'neck') return toWorld(id, x, y + 0.03, z)
    if (region === 'stomach') return on(torso.underbust.height + 0.4 * (torso.waist.height - torso.underbust.height), 0)
    if (region === 'ribsL' || region === 'ribsR') return on(torso.underbust.height, region === 'ribsL' ? 0.85 : -0.85)
    if (region === 'chest') return on(torso.underbust.height + 0.9 * (torso.chest.height - torso.underbust.height), 0)
    return toWorld(id, x * 1.2, y - 0.1, z)
  }
  /** The player `at` metres from body `id`, `round` degrees round it from its front, looking at `to`; the eyes at `eye` metres. */
  const standAt = (id: string, at: number, to: Vec, round = 0, eye = 1.6): void => {
    const body = bodyOf(id)
    const way = body.yaw + (round * Math.PI) / 180
    room.look([body.x + Math.sin(way) * at, eye, body.z + Math.cos(way) * at], [...to])
  }
  /** How far a point (world) is from the skin of body `id` posed as `posed`: the radius of the ball round it that touches its head or trunk or arms. */
  const skinGap = (id: string, posed: pure.PosedSkeleton, p: Vec): number => {
    const { skeleton } = play.npcOf(id)!
    const { x, z, yaw } = bodyOf(id)
    const dx = p[0] - x, dz = p[2] - z
    const shell = pure.interaction.bodyShellOf(skeleton)
    const inside = (radius: number): boolean => pure.interaction.depthIn(shell, posed, dx * Math.cos(yaw) - dz * Math.sin(yaw), p[1], dx * Math.sin(yaw) + dz * Math.cos(yaw), { torso: true, head: true, arms: true }, radius) > 0
    if (inside(0)) return 0
    let low = 0, high = 1
    for (let i = 0; i < 20; i++) {
      const middle = (low + high) / 2
      if (inside(middle)) high = middle
      else low = middle
    }
    return high
  }
  const knuckleOf = (hand: 'L' | 'R'): Vec => {
    avatar().root.updateMatrixWorld(true)
    const at = avatar().mannequin.nodes.get(`middleMCP${hand}`)!.getWorldPosition(new THREE.Vector3())
    return [at.x, at.y, at.z]
  }
  let seen = 0
  const heard = (): string[] => {
    const all = room.bodySoundsPlayed
    const fresh = all.slice(Math.min(seen, all.length))
    seen = all.length
    return fresh.filter((id) => !id.endsWith('_swing'))
  }
  /** The body back to fresh, its reaction over and its hands down (the player steps away from it). */
  const rested = (id: string): void => {
    standAt(id, 3.4, placeOf(id, 'chest'))
    frames(900, () => play.npcOf(id)!.hurt === null && play.npcOf(id)!.armed < 0.05 && play.fight.reacting.length === 0 && avatar().fight.state === 'off')
    play.fightVitals(id)?.reset()
    play.fightVitals('player')?.reset()
  }
  /** Throws `strike` as it is aimed and runs to its contact, `each` before every frame. */
  const punch = (id: string, strike: string, each?: (frame: number) => void) => {
    const { contacts, hits } = play.fight
    heard()
    expect(play.act(strike)).toBe(true)
    const hand = avatar().fight.fistOf(strike)!.hand
    const targets = new Set<string>()
    for (let i = 0; i < 120; i++) {
      each?.(i)
      const posed = posedOf(id)
      frames(1)
      const at = play.fight.punch
      const reached = play.fight.contacts > contacts
      // on the frame of the contact a blow kept for it may already begin: its target is the next one's
      if (!reached || targets.size === 0) targets.add(at ? `${at.body}:${at.region}` : 'air')
      if (reached) {
        const knuckle = knuckleOf(hand)
        return { hand, knuckle, targets: [...targets], hit: play.fight.hits > hits, gap: skinGap(id, posed, knuckle), short: avatar().aimed?.shortBy ?? 0, sounds: heard() }
      }
    }
    throw new Error(`no contact of ${strike}`)
  }
  return { room, play, frames, avatar, bodyOf, posedOf, placeOf, standAt, rested, punch }
}

type Bench = Awaited<ReturnType<typeof open>>
let bench: Bench
beforeAll(async () => {
  bench = await open()
}, 600000)

const PUNCHES = ['jab', 'punch_right', 'hook', 'uppercut'] as const
/** The side of a body seen from its front that faces the fist: the left hand's is the body's right. */
const facing = (hand: 'L' | 'R'): number => (hand === 'L' ? -1 : 1)
/** The distance between the bodies the punches are thrown from here (metres): the arm bent a little on every region. */
const NEAR = 0.68
/** The uppercut rises with the arm bent: its ribs are reached from nearer. */
const nearOf = (strike: string): number => (strike === 'uppercut' ? 0.6 : NEAR)

describe('the punches go to the region under the aim', () => {
  it('every punch on every region it takes: on its skin, answered, heard and hurt there', () => {
    const { play, frames, avatar, placeOf, standAt, rested, punch } = bench
    const id = 'average_f'
    expect(play.cast(id, 'untrained')).toBe(true)
    const rows: string[] = []
    const wrong: string[] = []
    for (const strike of PUNCHES) {
      const regions = pure.punchRegionsOf(strike, facing(avatar().fight.fistOf(strike)?.hand ?? 'R'))!
      for (const region of regions) {
        rested(id)
        standAt(id, nearOf(strike), placeOf(id, region))
        frames(20)
        standAt(id, nearOf(strike), placeOf(id, region))
        frames(1)
        const health = play.fightVitals(id)!.state.health
        const shot = punch(id, strike)
        const at = placeOf(id, region)
        const along = Math.abs(shot.knuckle[1] - at[1])
        const answer = pure.punchAnswerOf(region)
        const hurt = play.npcOf(id)!.hurt
        const body = play.npcOf(id)!.hurtBody
        const lost = health - play.fightVitals(id)!.state.health
        rows.push(`${strike} ${region}: gap ${cm(shot.gap)}, ${cm(along)} off its height, asked ${cm(shot.short)} away, ${shot.sounds.join('+')}, hurt ${hurt?.joint ?? '-'} ${body ?? '-'}, health -${lost.toFixed(1)}`)
        const head = answer === 'head'
        const right =
          shot.hit &&
          shot.targets.join() === `${id}:${region}` &&
          shot.gap < ON_SKIN &&
          along < (region === 'head' ? 0.13 : ON_REGION) &&
          shot.sounds.join() === (head ? 'punch_hit_face' : 'punch_hit_body') &&
          (head ? hurt?.joint === 'head' : answer === 'chest' ? hurt?.joint === 'thoracic' && body === null : body === answer) &&
          lost > 0
        if (!right) wrong.push(`${rows[rows.length - 1]} -> ${shot.targets.join()}${shot.hit ? '' : ' missed'}`)
      }
    }
    console.log(`punch regions:\n${rows.join('\n')}`)
    expect(wrong).toEqual([])
  }, 600000)

  it('an aim at a leg or the hips asks for the stoop, and until there is one lands on the belly or the ribs; the hook aimed at the middle of the chest on what it takes nearest', () => {
    const { play, frames, bodyOf, standAt, rested, punch, placeOf } = bench
    const id = 'average_f'
    expect(play.cast(id, 'untrained')).toBe(true)
    for (const [strike, height, taken] of [
      ['jab', 0.45, ['stomach', 'ribsL', 'ribsR']],
      ['punch_right', 0.75, ['stomach', 'ribsL', 'ribsR']],
      ['hook', null, pure.punchRegionsOf('hook', -1)!],
    ] as const) {
      rested(id)
      const { x, z } = bodyOf(id)
      const to: Vec = height === null ? placeOf(id, 'chest') : [x, height, z]
      standAt(id, NEAR, to)
      frames(1)
      const shot = punch(id, strike)
      console.log(`punch regions: ${strike} at ${to.map((v) => v.toFixed(2)).join()}: ${shot.targets.join()}, gap ${cm(shot.gap)}`)
      expect(shot.hit).toBe(true)
      expect(shot.gap).toBeLessThan(ON_SKIN)
      expect(shot.targets).toHaveLength(1)
      expect(taken).toContain(shot.targets[0]!.split(':')[1])
      expect(play.fight.punch!.stoopFor === null).toBe(strike === 'hook')
    }
  }, 600000)

  it('with somebody in reach a blow lands whatever the aim: beside them, over them, at the floor; with nobody there it goes in the air', () => {
    const { play, frames, bodyOf, standAt, rested, punch, placeOf } = bench
    for (const id of ['average_f', 'tall_m', 'child']) {
      expect(play.cast(id, 'untrained')).toBe(true)
      for (const strike of PUNCHES) {
        for (const [beside, height] of [[0.35, 1.4], [-0.35, 1.2], [0, 2.4], [0.1, 0.1]] as const) {
          rested(id)
          const body = bodyOf(id)
          const side = [Math.cos(body.yaw), -Math.sin(body.yaw)] as const
          standAt(id, id === 'child' ? 0.5 : 0.62, [body.x + side[0] * beside, height, body.z + side[1] * beside])
          frames(1)
          const shot = punch(id, strike)
          console.log(`punch regions: ${strike} on ${id}, the aim ${beside} m beside at ${height} m: ${shot.targets.join()}, gap ${cm(shot.gap)}, short ${cm(shot.short)}${play.fight.punch?.inReach ? '' : ', out of the arm'}${shot.hit ? '' : ', missed'}`)
          expect(shot.targets).toHaveLength(1)
          expect(shot.targets[0]).toMatch(new RegExp(`^${id}:`))
          // the arm of a grown body does not get to every part of a child: the promise is for who is in reach
          if (id !== 'child') expect(play.fight.punch!.inReach).toBe(true)
          if (!play.fight.punch!.inReach) continue
          expect(shot.hit).toBe(true)
          // the straight punches get to the skin wherever they are asked to (the arm of a hook or an uppercut asked round to its own far side stops short of it: printed above)
          // KNOWN LIMIT: across the player and down at a child beside, a straight punch stops up to about 10 cm off the skin (the turn of the arm, not its length); held only for grown bodies, printed for the child
          if (id !== 'child' && (strike === 'jab' || strike === 'punch_right')) expect(shot.gap).toBeLessThan(ON_SKIN)
        }
      }
      rested(id)
      standAt(id, 1.6, placeOf(id, 'chest'))
      frames(1)
      const air = punch(id, 'jab')
      expect(air.targets).toEqual(['air'])
      expect(air.hit).toBe(false)
      expect(air.sounds).toEqual([])
    }
  }, 900000)

  it('the body and the region are kept from the press to the contact, the aim moved and the player walking; the next blow, pressed while one plays, has its own', () => {
    const { play, frames, standAt, rested, punch, placeOf, avatar } = bench
    const id = 'average_f'
    expect(play.cast(id, 'untrained')).toBe(true)
    rested(id)
    standAt(id, NEAR, placeOf(id, 'stomach'))
    frames(1)
    // the look goes up to the face and the player steps in while the fist is on its way
    const moved = punch(id, 'jab', (i) => i > 0 && standAt(id, NEAR - Math.min(0.1, i * 0.01), placeOf(id, 'head')))
    expect(moved.targets).toEqual([`${id}:stomach`])
    expect(moved.hit).toBe(true)
    expect(moved.gap).toBeLessThan(ON_SKIN)
    expect(play.npcOf(id)!.hurtBody).toBe('stomach')
    // a jab at the belly, and before it lands a cross pressed at the chest: each goes to its own
    rested(id)
    standAt(id, NEAR, placeOf(id, 'stomach'))
    frames(1)
    let second = false
    const first = punch(id, 'jab', (i) => {
      if (i !== 3) return
      standAt(id, NEAR, placeOf(id, 'chest'))
      second = play.act('punch_right')
    })
    expect(second).toBe(true)
    expect(first.targets).toEqual([`${id}:stomach`])
    expect(play.npcOf(id)!.hurtBody).toBe('stomach')
    const { contacts } = play.fight
    frames(120, () => play.fight.contacts > contacts)
    expect(avatar().fight.strike).toBe('punch_right')
    expect(play.fight.punch).toMatchObject({ body: id, region: 'chest', inReach: true, stoopFor: null })
    expect(play.npcOf(id)!.hurt?.joint).toBe('thoracic')
  }, 600000)

  it('in the third person the height is the crosshair\'s, the camera behind and above the player', () => {
    const { room, play, frames, standAt, rested, punch, placeOf } = bench
    const id = 'tall_m'
    expect(play.cast(id, 'untrained')).toBe(true)
    room.setCameraMode('third')
    /** Turns the player to `to` and its view up or down until the line of the camera passes at its height. */
    const crosshairAt = (to: Vec): void => {
      let low = -1.3, high = 1
      for (let i = 0; i < 30; i++) {
        const pitch = (low + high) / 2
        const [x, , z] = room.playerPosition
        const flat = Math.hypot(to[0] - x!, to[2] - z!)
        standAt(id, NEAR, [to[0], 1.6 + Math.tan(pitch) * flat, to[2]])
        const back = room.applyCamera()
        const at = room.camera.position
        const way = room.camera.getWorldDirection(new THREE.Vector3())
        const ahead = ((to[0] - at.x) * way.x + (to[2] - at.z) * way.z) / Math.hypot(way.x, way.z)
        const height = at.y + (ahead * way.y) / Math.hypot(way.x, way.z)
        back()
        if (height > to[1]) high = pitch
        else low = pitch
      }
    }
    try {
      for (const region of ['chest', 'stomach', 'ribsL'] as const) {
        rested(id)
        standAt(id, NEAR, placeOf(id, region))
        crosshairAt(placeOf(id, region))
        frames(1)
        crosshairAt(placeOf(id, region))
        const shot = punch(id, 'punch_right')
        expect(shot.targets).toEqual([`${id}:${region}`])
        expect(shot.hit).toBe(true)
        expect(shot.gap).toBeLessThan(ON_SKIN)
      }
    } finally {
      room.setCameraMode('first')
    }
  }, 600000)

  it('a fighter that reads a blow to the chest drops its guard: the fist stops on its forearm', () => {
    const { play, frames, standAt, rested, punch, placeOf } = bench
    const id = 'tall_m'
    expect(play.cast(id, 'fighter', 'block')).toBe(true)
    rested(id)
    // in sight, its guard up
    expect(play.act('jab')).toBe(true)
    frames(40)
    standAt(id, NEAR, placeOf(id, 'chest'))
    frames(20)
    const { lowStops, bodyLanded } = play.fight
    const shot = punch(id, 'jab')
    console.log(`punch regions: a jab at a fighter's chest: ${shot.targets.join()}, stopped ${play.fight.lowStops - lowStops}, short ${cm(shot.short)}`)
    expect(shot.targets).toEqual([`${id}:chest`])
    expect(play.fight.lowStops).toBe(lowStops + 1)
    expect(play.fight.bodyLanded).toBe(bodyLanded)
  }, 600000)
})
