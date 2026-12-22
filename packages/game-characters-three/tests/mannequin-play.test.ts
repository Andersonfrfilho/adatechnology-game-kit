import { skeleton as pure } from '@adatechnology/game-characters'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { RoomAvatar } from '@adatechnology/game-test-room'
import * as THREE from 'three'
import { beforeAll, describe, expect, it } from 'vitest'

import { ASSISTED_BLEND_IN, ASSISTED_BLEND_OUT } from '../src/test-area/assisted'
import { FIGHT_BLEND_CHAIN, FIGHT_BLEND_OUT, FIGHT_STRIKES, GUARD_HOLD, createFight } from '../src/test-area/mannequin-fight'
import { MAX_RATE, MIN_RATE, locomotionOf, naturalSpeedOf, walkedBackwards } from '../src/test-area/mannequin-avatar'
import type { GaitSpeeds } from '../src/test-area/mannequin-avatar'
import { CANCEL_DISTANCE, cancelTimeline, facingIndexOf, newTimeline, otherPlaceOf, playPhaseOf, stepToward } from '../src/test-area/mannequin-play-logic'
import { MANNEQUIN_AREA_ID, PLAY_TOGGLE, createMannequinTestModule } from '../src/testing'
import { CHILD_PRESET } from './helpers/mannequin-row'
import { roomPhysics } from './support/room-physics'
import { WARM_PLAY_MS, warmPlay } from './support/warm-play'

const SPEEDS: GaitSpeeds = { walk: 1, run: 2.4, crouch_walk: 0.6, crouch_run: 1.3 }
const still = { speed: 0, running: false, crouch: false, down: false }

// the play mode's solves once for the file, outside every test's own time (support/warm-play.ts)
beforeAll(warmPlay, WARM_PLAY_MS)

describe('the clip the player body walks with', () => {
  it('stands still breathing, walks, runs on Shift or by speed, and keeps the feet on the floor by the rate', () => {
    expect(locomotionOf(still, SPEEDS)).toEqual({ id: 'idle', rate: 1 })
    expect(locomotionOf({ ...still, speed: 1.2 }, SPEEDS)).toEqual({ id: 'walk', rate: 1.2 })
    expect(locomotionOf({ ...still, speed: 1.2, running: true }, SPEEDS)).toEqual({ id: 'run', rate: 0.5 })
    // the room's walk (3.4 m/s) is faster than the walk clip can go: the run, at its own pace
    expect(locomotionOf({ ...still, speed: 3.4 }, SPEEDS).id).toBe('run')
    expect(locomotionOf({ ...still, speed: 3.4 }, SPEEDS).rate).toBeCloseTo(3.4 / 2.4, 9)
  })
  it('by the key, a walk fast enough to pass for a run stays the walk until Shift', () => {
    expect(locomotionOf({ ...still, speed: 3.4 }, SPEEDS, 'walk', true).id).toBe('walk')
    expect(locomotionOf({ ...still, speed: 1.3, running: true }, SPEEDS, 'walk', true).id).toBe('run')
    expect(locomotionOf({ ...still, speed: 1.3, crouch: true }, SPEEDS, 'crouch_walk', true).id).toBe('crouch_walk')
  })

  it('crouches still or moving, and lies prone when down', () => {
    expect(locomotionOf({ ...still, crouch: true }, SPEEDS).id).toBe('crouch_idle')
    expect(locomotionOf({ ...still, crouch: true, speed: 0.6 }, SPEEDS)).toEqual({ id: 'crouch_walk', rate: 1 })
    // the room's crouched walk (1.7 m/s): the crouched run, not the crouched walk at three times its pace
    expect(locomotionOf({ ...still, crouch: true, speed: 1.7 }, SPEEDS).id).toBe('crouch_run')
    expect(locomotionOf({ ...still, down: true, speed: 2 }, SPEEDS).id).toBe('prone')
  })
  it('does not flicker between the rest and the walk, nor between the walk and the run, around their thresholds', () => {
    expect(locomotionOf({ ...still, speed: 0.1 }, SPEEDS, 'idle').id).toBe('idle')
    expect(locomotionOf({ ...still, speed: 0.1 }, SPEEDS, 'walk').id).toBe('walk')
    const between = Math.sqrt(SPEEDS.walk * SPEEDS.run)
    expect(locomotionOf({ ...still, speed: between * 1.05 }, SPEEDS, 'walk').id).toBe('walk')
    expect(locomotionOf({ ...still, speed: between * 1.05 }, SPEEDS, 'run').id).toBe('run')
  })
  it('plays the gait backwards when the body steps back (the room turns it to the view, not to its way)', () => {
    // facing +z (yaw 0): a step to -z is backwards, to +z or sideways is not
    expect(walkedBackwards({ x: 0, z: -0.02 }, 0, false)).toBe(true)
    expect(walkedBackwards({ x: 0, z: 0.02 }, 0, true)).toBe(false)
    expect(walkedBackwards({ x: 0.02, z: 0 }, 0, false)).toBe(false)
    // facing -z (yaw pi, the room's view at yaw 0): a step to +z is backwards
    expect(walkedBackwards({ x: 0, z: 0.02 }, Math.PI, false)).toBe(true)
    // a step diagonally back keeps what it was between the two thresholds, and no step keeps it
    expect(walkedBackwards({ x: 0.02, z: -0.01 }, 0, true)).toBe(true)
    expect(walkedBackwards({ x: 0, z: 0 }, 0, true)).toBe(true)
  })
  it('holds the rate between its bounds', () => {
    expect(locomotionOf({ ...still, speed: 0.2 }, SPEEDS, 'walk').rate).toBe(MIN_RATE)
    expect(locomotionOf({ ...still, speed: 9, running: true }, SPEEDS).rate).toBe(MAX_RATE)
  })
  it('reads the ground speed of each gait clip from the posed body: the run covers more ground than the walk, the crouched walk less', () => {
    const skeleton = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30, build: 1, muscularity: 'medium' }))
    const speedOf = (id: string): number => naturalSpeedOf(skeleton, pure.compileSequence(skeleton, pure.bodyAnimationsOf(skeleton, pure.DEFAULT_SKILL).find((animation) => animation.id === id)!))
    const walk = speedOf('walk')
    // a walk cycle of 1.1 s: about a metre a second (Perry & Burnfield's 1.37 m/s is a brisker one)
    expect(walk).toBeGreaterThan(0.7)
    expect(walk).toBeLessThan(1.5)
    expect(speedOf('run')).toBeGreaterThan(walk * 1.5)
    expect(speedOf('crouch_walk')).toBeLessThan(walk)
  })
})

describe('the rules of the play mode', () => {
  it('faces the nearest body ahead within 2 m and 45 degrees', () => {
    // yaw 0 looks down -z
    const player = { x: 0, z: 0, yaw: 0 }
    expect(facingIndexOf(player, [{ x: 0, z: -1.5 }])).toBe(0)
    expect(facingIndexOf(player, [{ x: 0, z: 1 }])).toBe(-1)
    expect(facingIndexOf(player, [{ x: 0, z: -2.5 }])).toBe(-1)
    expect(facingIndexOf(player, [{ x: 1.2, z: -1 }])).toBe(-1)
    expect(facingIndexOf(player, [{ x: 0.5, z: -1.6 }, { x: -0.2, z: -1 }])).toBe(1)
    expect(facingIndexOf({ x: 0, z: 0, yaw: Math.PI / 2 }, [{ x: -1, z: 0 }])).toBe(0)
  })
  it('puts the other body where the staging puts it beside the player, whatever way the player faces', () => {
    const own = { x: 0, z: -0.37, yaw: 0 }
    const other = { x: 0, z: 0.37, yaw: Math.PI }
    // the player's body faces -z (yaw 0 of the view is the body's pi): the other stands 0.74 m in front, facing back
    const placed = otherPlaceOf({ x: 2, z: 3, yaw: Math.PI }, own, other)
    expect(placed.x).toBeCloseTo(2, 9)
    expect(placed.z).toBeCloseTo(3 - 0.74, 9)
    expect(Math.cos(placed.yaw)).toBeCloseTo(1, 9)
    for (const yaw of [0, 0.7, 2, -2.5]) {
      const at = otherPlaceOf({ x: 0, z: 0, yaw }, own, other)
      expect(Math.hypot(at.x, at.z)).toBeCloseTo(0.74, 9)
      // in front of the player's body (its front is +z turned by its yaw) and turned to face it
      expect(at.x * Math.sin(yaw) + at.z * Math.cos(yaw)).toBeCloseTo(0.74, 9)
      expect(Math.cos(at.yaw - yaw)).toBeCloseTo(-1, 9)
    }
  })
  it('steps a body to its place at a walking pace and turns it', () => {
    let place = { x: 0, z: 0, yaw: 0 }
    let frames = 0
    for (; frames < 600; frames++) {
      const step = stepToward(place, { x: 0.9, z: 0, yaw: 1 }, 1 / 60)
      expect(Math.hypot(step.place.x - place.x, step.place.z - place.z)).toBeLessThanOrEqual(0.9 / 60 + 1e-9)
      place = step.place
      if (step.arrived) break
    }
    expect(frames).toBeGreaterThan(55)
    expect(frames).toBeLessThan(65)
    expect(place.yaw).toBeCloseTo(1, 9)
  })
  it('steps to the place, settles in, plays, settles back, and is done', () => {
    const timeline = newTimeline()
    expect(playPhaseOf(timeline, 3, 2).phase).toBe('approach')
    timeline.arrivedAt = 3
    expect(playPhaseOf(timeline, 3 + ASSISTED_BLEND_IN / 2, 2).phase).toBe('in')
    expect(playPhaseOf(timeline, 3 + ASSISTED_BLEND_IN + 1, 2)).toMatchObject({ phase: 'play', weight: 1 })
    expect(playPhaseOf(timeline, 3 + ASSISTED_BLEND_IN + 1, 2).local).toBeCloseTo(1, 9)
    expect(playPhaseOf(timeline, 3 + ASSISTED_BLEND_IN + 2 + ASSISTED_BLEND_OUT / 2, 2).phase).toBe('out')
    expect(playPhaseOf(timeline, 3 + ASSISTED_BLEND_IN + 2 + ASSISTED_BLEND_OUT, 2).phase).toBe('done')
  })
  it('cut short, settles back from the pose it had, its clock held, without a jump', () => {
    const timeline = newTimeline()
    timeline.arrivedAt = 0
    const at = ASSISTED_BLEND_IN + 0.8
    cancelTimeline(timeline, at, 2)
    expect(playPhaseOf(timeline, at, 2)).toEqual({ phase: 'out', weight: 1, local: 0.8 })
    let before = 1
    for (let t = at; t < at + ASSISTED_BLEND_OUT; t += 0.005) {
      const now = playPhaseOf(timeline, t, 2)
      expect(now.local).toBe(0.8)
      expect(before - now.weight).toBeLessThan(0.05)
      before = now.weight
    }
    expect(playPhaseOf(timeline, at + ASSISTED_BLEND_OUT, 2).phase).toBe('done')
    // a second cut changes nothing
    cancelTimeline(timeline, at + 0.1, 2)
    expect(timeline.cancelledAt).toBe(at)
  })
})

const stubRenderer = (): THREE.WebGLRenderer => {
  const dom = document.createElement('canvas')
  return { domElement: dom, shadowMap: { enabled: false, type: 0 }, setSize: () => undefined, setPixelRatio: () => undefined, render: () => undefined, dispose: () => undefined } as unknown as THREE.WebGLRenderer
}

describe('the fighting layer', () => {
  const skeleton = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30, build: 1, muscularity: 'medium' }))
  const animations = pure.bodyAnimationsOf(skeleton, pure.DEFAULT_SKILL)
  const make = (onContact?: (id: string) => void) => createFight({ skeleton, animationOf: (id) => animations.find((animation) => animation.id === id), onContact })
  /** The largest change of any pose slot of the layer's effect (its pose over the rest, by its weight and mask) between two frames, over `frames` frames. */
  const worstStep = (fight: ReturnType<typeof make>, frames: number, onFrame?: (frame: number) => void): number => {
    let before = fight.pose.map((value, k) => value * fight.weight * fight.mask[k]!)
    let worst = 0
    for (let f = 0; f < frames; f++) {
      onFrame?.(f)
      fight.step(1 / 60, false)
      const now = fight.pose.map((value, k) => value * fight.weight * fight.mask[k]!)
      for (let k = 0; k < now.length; k++) worst = Math.max(worst, Math.abs(now[k]! - before[k]!))
      before = now
    }
    return worst
  }

  it('throws a strike at once, holds the guard after it, then eases back to the rest', () => {
    const fight = make()
    expect(fight.state).toBe('off')
    expect(fight.press('jab')).toBeCloseTo(0.535, 2)
    expect(fight.state).toBe('strike')
    let seconds = 0
    const step = (): void => {
      fight.step(1 / 60, false)
      seconds += 1 / 60
    }
    while (fight.state === 'strike') step()
    // the strike's clip: set-up, drive, throw, contact, retraction, in under a second
    expect(seconds).toBeLessThan(1)
    expect(fight.state).toBe('guard')
    expect(fight.weight).toBe(1)
    for (let i = 0; i < (GUARD_HOLD - 0.1) * 60; i++) step()
    expect(fight.state).toBe('guard')
    expect(fight.weight).toBe(1)
    for (let i = 0; i < (FIGHT_BLEND_OUT + 0.3) * 60; i++) step()
    expect(fight.state).toBe('off')
    expect(fight.weight).toBe(0)
  })

  /** A fight already in the guard (the first strike thrown and over), the way the strikes after the first start. */
  const inGuard = (): ReturnType<typeof make> => {
    const fight = make()
    fight.press('jab')
    while (fight.state !== 'guard') fight.step(1 / 60, false)
    return fight
  }

  it('blends into the first strike in 0.08 s and keeps every step of the pose through a mashed combo within a strike\'s own (bound: 1.25 times the worst step of the fastest strike from the guard)', () => {
    // from the rest the arms go to the guard in 0.08 s (elbow 0 to 133 degrees: the owner asked for at most 0.08 s): the one big step of the layer, measured and bounded apart
    const entry = make()
    entry.press('jab')
    const entering = worstStep(entry, 6)
    expect(entry.weight).toBe(1)
    console.log(`fight: worst step entering the guard from the rest ${entering.toFixed(1)} degrees a frame`)
    expect(entering).toBeLessThan(50)
    // a strike thrown from the guard: the worst step of the strike's own movement
    const singles = FIGHT_STRIKES.map((id) => {
      const one = inGuard()
      one.press(id)
      return worstStep(one, 60)
    })
    const single = Math.max(...singles)
    console.log(`fight: worst step of each strike from the guard, degrees a frame: ${FIGHT_STRIKES.map((id, i) => `${id} ${singles[i]!.toFixed(1)}`).join(', ')}`)
    expect(single).toBeGreaterThan(5)
    // three presses 0.33 s apart (each before the contact of the strike playing, 0.5 s in): all three play, none steps more than a strike's own movement
    const combo = inGuard()
    const kinds = ['jab', 'punch_right', 'hook']
    const worst = worstStep(combo, 150, (frame) => {
      if (frame % 20 === 0 && frame / 20 < 3) combo.press(kinds[frame / 20]!)
    })
    console.log(`fight: worst step of a mashed combo (jab, punch, hook) ${worst.toFixed(2)} degrees a frame`)
    expect(combo.started).toBe(4)
    expect(combo.contacts).toBe(4)
    expect(worst).toBeLessThan(single * 1.25)
  })

  it('chains a combo in the window of each blow (`opensAtOf` of game-player, the rule of the room\'s clicks: its contact), each from its drive: a punch every 0.2 to 0.35 s, the free hand back in its guard by the next contact, no step past a strike thrown alone', () => {
    const singles = FIGHT_STRIKES.map((id) => {
      const one = inGuard()
      one.press(id)
      return worstStep(one, 60)
    })
    const single = Math.max(...singles)
    // the hand that does not strike, at a blow's contact: how far its wrist is from the head (the guard covers the chin), the blow thrown alone from the guard and in the chain
    const posed = pure.createPosedSkeleton(skeleton)
    const freeHandOf = (layer: ReturnType<typeof make>): number => {
      const free = layer.fistOf(layer.strike!)!.hand === 'L' ? 'R' : 'L'
      pure.poseSkeleton(skeleton, layer.pose, posed, true)
      const w = skeleton.index.get(`wrist${free}`)! * 3
      const h = skeleton.index.get('head')! * 3
      return Math.hypot(posed.end[w]! - posed.position[h]!, posed.end[w + 1]! - posed.position[h + 1]!, posed.end[w + 2]! - posed.position[h + 2]!)
    }
    /** The blow playing reaches its contact in the next frame. */
    const nearContact = (layer: ReturnType<typeof make>): boolean => {
      const line = layer.timeline
      if (!line) return false
      const left = line.times.contact - line.times.start - line.time
      return left > 0 && left <= 1 / 60 + 1e-9
    }
    const alone = new Map<string, number>()
    for (const id of FIGHT_STRIKES.slice(0, 4)) {
      const one = inGuard()
      one.press(id)
      while (!nearContact(one)) one.step(1 / 60, false)
      alone.set(id, freeHandOf(one))
    }
    const chain = ['jab', 'punch_right', 'hook', 'uppercut']
    const fight = inGuard()
    const effect = (): Float64Array => fight.pose.map((value, k) => value * fight.weight * fight.mask[k]!)
    const begun = fight.started
    // each next press right after the one before starts: kept, thrown in its window
    fight.press(chain[0]!)
    const starts: number[] = [0]
    const freeHand: number[] = []
    let worst = 0
    let seam = 0
    let fromSeam = Infinity
    let before = effect()
    for (let frame = 1; frame <= 150; frame++) {
      const n = fight.started - begun - 1
      if (n === starts.length - 1 && n < chain.length - 1 && fight.press(chain[n + 1]!) === null) throw new Error('not thrown')
      fight.step(1 / 60, false)
      if (fight.started - begun - 1 > n) {
        starts.push(frame)
        fromSeam = 0
      }
      // the hand that does not strike, the frame before this blow's contact (at the contact the next one starts): as close to the head as when the blow is thrown alone
      if (nearContact(fight) && freeHand.length < fight.started - begun) freeHand.push(freeHandOf(fight) - alone.get(fight.strike!)!)
      const now = effect()
      let step = 0
      for (let k = 0; k < now.length; k++) step = Math.max(step, Math.abs(now[k]! - before[k]!))
      worst = Math.max(worst, step)
      // the blend into the next one (`FIGHT_BLEND_CHAIN`)
      if (fromSeam < Math.round(FIGHT_BLEND_CHAIN * 60)) seam = Math.max(seam, step)
      fromSeam++
      before = now
    }
    // the first is thrown from the guard (its set-up too); the ones chained after it from their drive
    const gaps = starts.slice(2).map((at, k) => (at - starts[k + 1]!) / 60)
    console.log(`fight: combo chained at the contact: ${chain.join(', ')}, the chained ones ${gaps.map((gap) => gap.toFixed(3)).join(' s, ')} s apart; worst step ${worst.toFixed(2)}, at the seams ${seam.toFixed(2)}, strike alone ${single.toFixed(2)} degrees a frame; the free hand at each contact farther from the head than in the blow alone by ${freeHand.map((d) => (d * 100).toFixed(1)).join(', ')} cm (alone: ${[...alone].map(([id, d]) => `${id} ${(d * 100).toFixed(1)}`).join(', ')} cm)`)
    expect(fight.started - begun).toBe(chain.length)
    expect(fight.contacts - begun).toBe(chain.length)
    // a punch every 0.2 to 0.35 s, as a boxer's combination: chained from the contact, the gap is the next blow's `drive` + `throw` of the source (cross 0.252 s, hook 0.222 s,
    // uppercut 0.233 s); the retraction of one, 0.12 to 0.21 s, overlaps the drive of the next
    for (const gap of gaps) {
      expect(gap).toBeGreaterThanOrEqual(0.2)
      expect(gap).toBeLessThanOrEqual(0.35)
    }
    expect(freeHand).toHaveLength(chain.length)
    for (const d of freeHand) expect(d).toBeLessThan(0.03)
    expect(seam).toBeLessThanOrEqual(single)
    // equal on purpose (28.14 both): the worst frame of the whole combo is that same blow's own frame, thrown alone, not a seam; keep the rule (a seam never past a strike
    // alone) and add no slack: a value over it means the chain made a frame worse than any clip
    expect(worst).toBeLessThanOrEqual(single)
  })

  it('starts the buffered strike at the contact of the one playing, and one at once after the contact', () => {
    const contacts: number[] = []
    const starts: number[] = []
    let frame = 0
    const fight = make(() => contacts.push(frame))
    const run = (count: number): void => {
      for (let i = 0; i < count; i++) {
        const before = fight.started
        fight.step(1 / 60, false)
        if (fight.started > before) starts.push(frame)
        frame++
      }
    }
    fight.press('jab')
    starts.push(frame)
    run(10)
    // before the contact: buffered, the second press replaces the first
    fight.press('hook')
    fight.press('uppercut')
    expect(fight.strike).toBe('jab')
    run(60)
    expect(fight.strike).toBe('uppercut')
    expect(fight.started).toBe(2)
    expect(starts[1]).toBeLessThanOrEqual(contacts[0]! + 1)
    // after the contact: at once
    run(Math.ceil(0.55 * 60))
    const before = frame
    fight.press('jab')
    expect(fight.strike).toBe('jab')
    expect(fight.started).toBe(3)
    expect(frame).toBe(before)
  })

  it('refuses what is not a strike and takes the legs off the layer while the body walks', () => {
    const fight = make()
    expect(fight.press('handshake')).toBeNull()
    expect(fight.press('wave')).toBeNull()
    fight.press('jab')
    for (let i = 0; i < 30; i++) fight.step(1 / 60, true)
    const legs = skeleton.slot[skeleton.index.get('kneeL')!]!
    const arm = skeleton.slot[skeleton.index.get('shoulderR')!]!
    expect(fight.mask[legs]).toBe(0)
    expect(fight.mask[0]).toBe(0)
    expect(fight.mask[arm]).toBe(1)
    for (let i = 0; i < 30; i++) fight.step(1 / 60, false)
    expect(fight.mask[legs]).toBe(1)
  })
})

describe('the play mode on the mannequin area', () => {
  const open = () => {
    const room = createTestRoom({ physics: roomPhysics(), THREE, container: document.body.appendChild(document.createElement('div')), locale: 'pt-BR', catalog: [], renderer: stubRenderer(), ui: false })
    let before: RoomAvatar | null = null
    const module = createMannequinTestModule({
      child: CHILD_PRESET,
      playerAvatar: {
        set: (avatar) => {
          before ??= room.avatar
          room.setAvatar(avatar as unknown as RoomAvatar)
        },
        clear: () => room.setAvatar(before),
      },
    })
    expect(room.loadModule(module as never).problems).toEqual([])
    room.openArea(MANNEQUIN_AREA_ID)
    const play = module.play!
    const frames = (count: number): void => {
      for (let i = 0; i < count; i++) room.update(1 / 60)
    }
    const settle = async (): Promise<void> => {
      frames(40)
      const ready = play.ready()
      frames(1)
      await ready
    }
    return { module, room, play, frames, settle }
  }

  it('enters from the bench: the room walks the mannequin, the row is put away, bodies stand about and a pair plays; leaving gives everything back', async () => {
    const { module, room, play, settle } = open()
    const shown = module.row.filter((mannequin) => mannequin.root.visible).length
    expect(shown).toBeGreaterThan(0)
    room.bench(MANNEQUIN_AREA_ID)!.act(PLAY_TOGGLE)
    expect(play.active).toBe(true)
    await settle()
    expect(room.avatar).toBe(play.avatar)
    expect(module.row.every((mannequin) => !mannequin.root.visible)).toBe(true)
    expect(play.others.filter((other) => !other.pair)).toHaveLength(4)
    expect(play.others.filter((other) => other.pair)).toHaveLength(2)
    // the player's clips are compiled before the first step
    expect(play.avatar!.prepare()).toBe(false)
    room.bench(MANNEQUIN_AREA_ID)!.act(PLAY_TOGGLE)
    expect(play.active).toBe(false)
    expect(room.avatar).toBeNull()
    expect(module.row.filter((mannequin) => mannequin.root.visible)).toHaveLength(shown)
  })

  it('is playable once the bodies are laid and its first steps compiled: the rest of the player clips come after, and ready() waits for them', async () => {
    const { room, play, frames, settle } = open()
    room.bench(MANNEQUIN_AREA_ID)!.act(PLAY_TOGGLE)
    const building = (): boolean => /montando|laying/.test(play.status)
    frames(1)
    expect(building()).toBe(true)
    let laid = 0
    while (building() && laid < 200) {
      frames(1)
      laid++
    }
    expect(building()).toBe(false)
    expect(play.others.filter((other) => !other.pair)).toHaveLength(4)
    expect(play.others.filter((other) => other.pair)).toHaveLength(2)
    // the walk and the run are there for the first press of W
    expect(play.avatar!.prepare(['walk', 'run'])).toBe(false)
    // playable while the rest of its clips still come: W walks (out of the way of the bodies about, which stand ahead), and a strike is thrown at once
    const at = room.playerPosition
    room.look([at[0], 1.6, at[2]], [at[0], 1.6, at[2] + 5])
    const press = (type: 'keydown' | 'keyup', code: string) => window.dispatchEvent(new KeyboardEvent(type, { code }))
    press('keydown', 'KeyW')
    frames(4)
    expect(play.avatar!.locomotion.id).toBe('walk')
    press('keyup', 'KeyW')
    expect(play.act('jab')).toBe(true)
    frames(1)
    expect(play.avatar!.fight.state).toBe('strike')
    // and all of it inside the window: the last of the player's clips is not compiled yet (a frame each, after the bodies)
    expect(play.avatar!.prepare(['side_run_right'])).toBe(true)
    await settle()
    expect(play.avatar!.prepare()).toBe(false)
  })

  it('W walks at the speed of the body own walk and plays the walk; Shift runs', async () => {
    const { room, play, frames, settle } = open()
    play.enter()
    await settle()
    // out of the way of the bodies about (they stand ahead): face the other way
    const at = room.playerPosition
    room.look([at[0], 1.6, at[2]], [at[0], 1.6, at[2] + 5])
    frames(2)
    const gaits = play.avatar!.gaits()
    // a person's walk and run, not the room's 3.4 m/s jog
    expect(gaits.walk).toBeGreaterThan(1)
    expect(gaits.walk).toBeLessThan(1.6)
    expect(gaits.run).toBeGreaterThan(gaits.walk * 2)
    const press = (type: 'keydown' | 'keyup', code: string) => window.dispatchEvent(new KeyboardEvent(type, { code }))
    const speedOver = (count: number): number => {
      const [x0, , z0] = room.playerPosition
      frames(count)
      const [x1, , z1] = room.playerPosition
      return Math.hypot(x1 - x0, z1 - z0) / (count / 60)
    }
    press('keydown', 'KeyW')
    frames(30)
    expect(speedOver(30)).toBeCloseTo(gaits.walk, 1)
    expect(play.avatar!.locomotion.id).toBe('walk')
    press('keydown', 'ShiftLeft')
    frames(30)
    expect(speedOver(30)).toBeGreaterThan(gaits.walk * 1.4)
    expect(play.avatar!.locomotion.id).toBe('run')
    press('keyup', 'ShiftLeft')
    press('keyup', 'KeyW')
    frames(2)
  })

  it('a press with a body in front steps that body to its place, plays both roles and gives the player back; a second press is instant', async () => {
    const { room, play, frames, settle } = open()
    play.enter()
    await settle()
    const woman = play.others.find((other) => other.id === 'average_f')!
    // stand 1.5 m from her, looking at her
    room.look([woman.x, 1.6, woman.z + 1.5], [woman.x, 1.4, woman.z])
    frames(2)
    expect(play.nearest()).toMatchObject({ id: 'average_f' })
    expect(play.act('handshake')).toBe(true)
    room.update(1 / 60)
    await play.ready()
    frames(1)
    expect(play.action).toMatchObject({ id: 'handshake', other: 'average_f', theyAct: false })
    const seen = new Set<string>()
    for (let i = 0; i < 60 * 6 && play.action; i++) {
      frames(1)
      if (play.action) seen.add(play.action.phase)
    }
    expect([...seen]).toEqual(expect.arrayContaining(['approach', 'in', 'play', 'out']))
    expect(play.action).toBeNull()
    // she stands where the jab placed her: in front of the player, at the jab's distance
    const placed = play.others.find((other) => other.id === 'average_f')!
    const feet = room.avatar!.root.position
    expect(Math.hypot(placed.x - feet.x, placed.z - feet.z)).toBeGreaterThan(0.5)
    expect(Math.hypot(placed.x - feet.x, placed.z - feet.z)).toBeLessThan(1)
    // the same action again is staged already: it begins at once
    expect(play.act('handshake')).toBe(true)
    frames(1)
    expect(play.action).toMatchObject({ id: 'handshake' })
  })

  it('"they act on me" gives the other body the first role, and moving cuts the action short', async () => {
    const { room, play, frames, settle } = open()
    play.enter()
    await settle()
    const woman = play.others.find((other) => other.id === 'average_f')!
    room.look([woman.x, 1.6, woman.z + 1.2], [woman.x, 1.4, woman.z])
    frames(2)
    play.toggleTheyAct()
    expect(play.act('handshake')).toBe(true)
    room.update(1 / 60)
    await play.ready()
    frames(1)
    expect(play.action).toMatchObject({ id: 'handshake', theyAct: true })
    for (let i = 0; i < 120 && play.action?.phase !== 'play'; i++) frames(1)
    expect(play.action?.phase).toBe('play')
    const at = room.avatar!.root.position.clone()
    room.look([at.x + CANCEL_DISTANCE * 3, 1.6, at.z], [woman.x, 1.4, woman.z])
    frames(1)
    expect(play.action?.phase).toBe('out')
    frames(Math.ceil(ASSISTED_BLEND_OUT * 60) + 2)
    expect(play.action).toBeNull()
  })

  /** Faces away from every body (they stand ahead), so a strike is in the air. */
  const faceAway = (room: ReturnType<typeof open>['room'], frames: (count: number) => void): void => {
    const at = room.playerPosition
    room.look([at[0], 1.6, at[2]], [at[0], 1.6, at[2] + 5])
    frames(2)
  }

  it('a strike with nobody near starts the same frame, leaves the body in the guard, and eases back to the rest after the hold', async () => {
    const { room, play, frames, settle } = open()
    play.enter()
    await settle()
    faceAway(room, frames)
    expect(play.fight.state).toBe('off')
    expect(play.act('uppercut')).toBe(true)
    // the same frame: before any step
    expect(play.fight).toMatchObject({ state: 'strike', strike: 'uppercut', started: 1 })
    expect(play.action).toBeNull()
    frames(Math.ceil(1.0 * 60))
    expect(play.fight).toMatchObject({ state: 'guard', contacts: 1, hits: 0 })
    frames(Math.floor((GUARD_HOLD - 0.3) * 60))
    expect(play.fight.state).toBe('guard')
    // a strike pressed in the guard starts at once, from the guard
    expect(play.act('jab')).toBe(true)
    expect(play.fight).toMatchObject({ state: 'strike', strike: 'jab', started: 2 })
    frames(Math.ceil((1 + GUARD_HOLD + FIGHT_BLEND_OUT + 0.3) * 60))
    expect(play.fight.state).toBe('off')
    expect(play.status).toContain('1-5')
  })

  it('three strikes mashed all play, each starting by the contact of the one before plus a frame', async () => {
    const { room, play, frames, settle } = open()
    play.enter()
    await settle()
    faceAway(room, frames)
    const starts: number[] = []
    const contacts: number[] = []
    let startedBefore = 0
    let contactsBefore = 0
    const kinds = ['jab', 'punch_right', 'hook']
    for (let frame = 0; frame < 150; frame++) {
      if (frame % 20 === 0 && frame / 20 < 3) play.act(kinds[frame / 20]!)
      if (play.fight.started > startedBefore) starts.push(frame)
      if (play.fight.contacts > contactsBefore) contacts.push(frame)
      startedBefore = play.fight.started
      contactsBefore = play.fight.contacts
      frames(1)
    }
    expect(play.fight.started).toBe(3)
    expect(play.fight.contacts).toBe(3)
    expect(starts[0]).toBe(0)
    expect(starts[1]).toBeLessThanOrEqual(contacts[0]! + 1)
    expect(starts[2]).toBeLessThanOrEqual(contacts[1]! + 1)
  })

  it('walking in the guard: the legs follow the gait while the arms hold the guard', async () => {
    const { room, play, frames, settle } = open()
    play.enter()
    await settle()
    faceAway(room, frames)
    const avatar = play.avatar!
    const ankle = avatar.mannequin.nodes.get('ankleL')!
    const wrist = avatar.mannequin.nodes.get('wristR')!
    const THREE_V = new THREE.Vector3()
    /** Where the node is from the body's feet, in the body's frame (the walk moves the body, not what it does to itself). */
    const local = (node: THREE.Object3D): THREE.Vector3 => {
      avatar.root.updateWorldMatrix(true, true)
      return avatar.root.worldToLocal(node.getWorldPosition(THREE_V.set(0, 0, 0)).clone())
    }
    const rangeOver = (count: number): { ankle: number; wrist: number } => {
      const low = { ankle: Infinity, wrist: Infinity }
      const high = { ankle: -Infinity, wrist: -Infinity }
      for (let i = 0; i < count; i++) {
        frames(1)
        const a = local(ankle).z
        const w = local(wrist).z
        low.ankle = Math.min(low.ankle, a)
        high.ankle = Math.max(high.ankle, a)
        low.wrist = Math.min(low.wrist, w)
        high.wrist = Math.max(high.wrist, w)
      }
      return { ankle: high.ankle - low.ankle, wrist: high.wrist - low.wrist }
    }
    const press = (type: 'keydown' | 'keyup', code: string) => window.dispatchEvent(new KeyboardEvent(type, { code }))
    // walking with the arms free: the gait swings both
    press('keydown', 'KeyW')
    frames(30)
    const free = rangeOver(70)
    press('keyup', 'KeyW')
    frames(30)
    // the guard, standing still, then walking in it
    play.act('jab')
    frames(70)
    expect(play.fight.state).toBe('guard')
    const standing = rangeOver(60)
    press('keydown', 'KeyW')
    frames(30)
    expect(play.fight.state).toBe('guard')
    const walking = rangeOver(70)
    press('keyup', 'KeyW')
    console.log(`fight: ankle swing along z, metres: walking free ${free.ankle.toFixed(3)}, guard standing ${standing.ankle.toFixed(3)}, guard walking ${walking.ankle.toFixed(3)}; wrist: walking free ${free.wrist.toFixed(3)}, guard walking ${walking.wrist.toFixed(3)}`)
    // the legs step as in the free walk (at least 70% of its swing), the arms hold the guard (much less than the free swing)
    expect(walking.ankle).toBeGreaterThan(free.ankle * 0.7)
    expect(standing.ankle).toBeLessThan(0.05)
    expect(walking.wrist).toBeLessThan(free.wrist * 0.5)
  })

  it('a strike within reach makes that body react where it stands; one out of reach misses and does not move it', async () => {
    const { room, play, frames, settle } = open()
    play.enter()
    await settle()
    const woman = () => play.others.find((other) => other.id === 'average_f' && !other.pair)!
    const reach = play.strikeReach('jab')
    // measured, not guessed: the fist goes about an arm's length from the feet
    console.log(`fight: reach of the jab from the feet ${reach.toFixed(3)} m (hit within ${(reach + 0.3).toFixed(3)} m)`)
    expect(reach).toBeGreaterThan(0.5)
    expect(reach).toBeLessThan(1.3)
    const standAt = (distance: number): void => {
      const w = woman()
      room.look([w.x, 1.6, w.z + distance], [w.x, 1.4, w.z])
      frames(2)
    }
    const swing = (pose: Float64Array | null): number => (pose ? Math.max(...pose.map(Math.abs)) : 0)
    // out of reach: the blow misses, she does not react, the staging is not even asked for
    standAt(reach + 0.3 + 0.5)
    // she turns to the player (she is within 4 m) before the places are noted
    frames(120)
    let worstOut = 0
    expect(play.act('jab')).toBe(true)
    for (let i = 0; i < 90; i++) {
      frames(1)
      worstOut = Math.max(worstOut, swing(play.poseOf('average_f')))
    }
    expect(worstOut).toBeLessThan(1e-9)
    expect(play.fight.hits).toBe(0)
    // in reach, the first blow asks for the staging (off the frame) and she does not react yet; the next one does
    standAt(reach - 0.1)
    frames(120)
    expect(play.act('jab')).toBe(true)
    frames(90)
    expect(play.fight.hits).toBe(1)
    await play.ready()
    frames(60)
    const before = { ...woman() }
    let worstIn = 0
    expect(play.act('jab')).toBe(true)
    const places: { x: number; z: number; yaw: number }[] = []
    for (let i = 0; i < 180; i++) {
      frames(1)
      worstIn = Math.max(worstIn, swing(play.poseOf('average_f')))
      const { x, z, yaw } = woman()
      places.push({ x, z, yaw })
    }
    console.log(`fight: largest angle of her pose in the reaction ${worstIn.toFixed(1)} degrees`)
    expect(play.fight.hits).toBe(2)
    expect(worstIn).toBeGreaterThan(2)
    // she never walks to the player nor to a placement: her feet and yaw stay where they were the whole time
    for (const place of places) {
      expect(place.x).toBeCloseTo(before.x, 9)
      expect(place.z).toBeCloseTo(before.z, 9)
      expect(place.yaw).toBeCloseTo(before.yaw, 9)
    }
    expect(play.action).toBeNull()
  })

  it('a strike pressed while a staged action plays settles that action back and throws the strike', async () => {
    const { room, play, frames, settle } = open()
    play.enter()
    await settle()
    const woman = play.others.find((other) => other.id === 'average_f')!
    room.look([woman.x, 1.6, woman.z + 1.2], [woman.x, 1.4, woman.z])
    frames(2)
    expect(play.act('wave')).toBe(true)
    room.update(1 / 60)
    await play.ready()
    frames(1)
    expect(play.action).toMatchObject({ id: 'wave' })
    expect(play.act('hook')).toBe(true)
    expect(play.fight.state).toBe('strike')
    frames(Math.ceil((ASSISTED_BLEND_OUT + 0.2) * 60))
    expect(play.action).toBeNull()
  })

  it('the pair plays its script where it stands: nobody crosses to the other side, a change of distance is taken by steps, no planted foot slides, and each staging plays as staged', async () => {
    const { play, frames, settle } = open()
    play.enter()
    await settle()
    type Row = { entry: number; action: string | null; phase: string; steps: number; places: { x: number; z: number; yaw: number }[]; feet: [number, number, number][][]; fist: number }
    const ankles = (body: NonNullable<typeof play.pair>['bodies'][number]): [number, number, number][] => {
      const posed = pure.createPosedSkeleton(body.skeleton)
      pure.poseSkeleton(body.skeleton, body.pose, posed)
      const { x: px, z: pz, yaw } = body.place
      return ['ankleL', 'ankleR'].map((joint) => {
        const i = body.skeleton.index.get(joint)!
        const x = posed.position[i * 3]!
        const z = posed.position[i * 3 + 2]!
        return [px + x * Math.cos(yaw) + z * Math.sin(yaw), posed.position[i * 3 + 1]!, pz - x * Math.sin(yaw) + z * Math.cos(yaw)]
      })
    }
    /** The nearest of either fist of body `a` to the head of body `b`, metres (world). */
    const worldOf = (body: NonNullable<typeof play.pair>['bodies'][number], joint: string): [number, number, number] => {
      const posed = pure.createPosedSkeleton(body.skeleton)
      pure.poseSkeleton(body.skeleton, body.pose, posed)
      const i = body.skeleton.index.get(joint)!
      const x = posed.position[i * 3]!
      const z = posed.position[i * 3 + 2]!
      const { x: px, z: pz, yaw } = body.place
      return [px + x * Math.cos(yaw) + z * Math.sin(yaw), posed.position[i * 3 + 1]!, pz - x * Math.sin(yaw) + z * Math.cos(yaw)]
    }
    const fistToHead = (a: NonNullable<typeof play.pair>['bodies'][number], b: NonNullable<typeof play.pair>['bodies'][number]): number => {
      const head = worldOf(b, 'head')
      return Math.min(...['middleMCPL', 'middleMCPR'].map((joint) => Math.hypot(...(worldOf(a, joint).map((v, k) => v - head[k]!) as [number, number, number]))))
    }
    const rows: Row[] = []
    // a whole round of the script (from its first entry to the first of the next round) read every frame, then two more rounds
    for (let chunk = 0; chunk < 1200 && (play.pair?.entry ?? 0) < 10; chunk++) {
      for (let i = 0; i < 15; i++) {
        frames(1)
        const pair = play.pair!
        if (pair.entry < 1 || pair.entry > 3) continue
        const [a, b] = pair.bodies
        rows.push({ entry: pair.entry, action: pair.action, phase: pair.phase, steps: pair.steps, places: pair.bodies.map((body) => ({ ...body.place })), feet: pair.bodies.map(ankles), fist: pair.entry === 2 ? fistToHead(a!, b!) : pair.entry === 3 ? fistToHead(b!, a!) : Infinity })
      }
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
    expect(play.pair!.entry).toBeGreaterThanOrEqual(10)
    // the pair stays where it was laid over the rounds: the steps that close in and back off even out
    const middle = (places: readonly { x: number; z: number }[]): { x: number; z: number } => ({ x: (places[0]!.x + places[1]!.x) / 2, z: (places[0]!.z + places[1]!.z) / 2 })
    const laid = middle(rows[0]!.places)
    const now = middle(play.pair!.bodies.map((body) => body.place))
    expect(Math.hypot(now.x - laid.x, now.z - laid.z)).toBeLessThan(0.15)
    // nobody crosses: the second body stays on its side of the first along the axis they stood on at the start
    const first = rows[0]!.places
    const axis = { x: first[1]!.x - first[0]!.x, z: first[1]!.z - first[0]!.z }
    for (const row of rows) expect((row.places[1]!.x - row.places[0]!.x) * axis.x + (row.places[1]!.z - row.places[0]!.z) * axis.z).toBeGreaterThan(0)
    // no planted foot slides more than 2 cm, over the whole round (steps, settling in and out, the stagings)
    let worst = 0
    let lifted = 0
    for (let body = 0; body < 2; body++) {
      for (let foot = 0; foot < 2; foot++) {
        const floor = Math.min(...rows.map((row) => row.feet[body]![foot]![1]))
        let planted: [number, number, number] | null = null
        for (const row of rows) {
          const at = row.feet[body]![foot]!
          if (at[1] - floor < 0.012) {
            planted ??= at
            worst = Math.max(worst, Math.hypot(at[0] - planted[0], at[2] - planted[2]))
          } else planted = null
        }
        lifted = Math.max(lifted, Math.max(...rows.map((row) => row.feet[body]![foot]![1])) - floor)
      }
    }
    // every change of the distance between the two over 5 cm, from one staging to the next, is taken by steps
    const distance = (row: Row): number => Math.hypot(row.places[1]!.x - row.places[0]!.x, row.places[1]!.z - row.places[0]!.z)
    const changes: string[] = []
    for (let entry = 1; entry <= 3; entry++) {
      const of = rows.filter((row) => row.entry === entry)
      const playing = of.filter((row) => row.phase === 'play')
      expect(playing.length, `entry ${entry}`).toBeGreaterThan(0)
      const before = of[0]!
      const change = Math.abs(distance(playing[0]!) - distance(before))
      const steps = playing[0]!.steps - before.steps
      changes.push(`${before.action}: ${(change * 100).toFixed(1)} cm, ${steps} steps`)
      if (change > 0.05) expect(steps, `entry ${entry}`).toBeGreaterThan(0)
      // the staging plays at its own distance, the two facing each other (the contacts it solved are where it solved them)
      for (const row of playing) {
        const [a, b] = row.places
        const toB = Math.atan2(b!.x - a!.x, b!.z - a!.z)
        expect(Math.abs(Math.sin((a!.yaw - toB) / 2) * 2), `entry ${entry} faces`).toBeLessThan(0.35)
        expect(Math.abs(Math.sin((b!.yaw - toB - Math.PI) / 2) * 2), `entry ${entry} faces`).toBeLessThan(0.35)
      }
    }
    const jabs = [2, 3].map((entry) => Math.min(...rows.filter((row) => row.entry === entry && row.phase === 'play').map((row) => row.fist)))
    console.log(`pair: the worst slide of a planted foot ${(worst * 100).toFixed(2)} cm, highest foot lifted ${(lifted * 100).toFixed(1)} cm, ${play.pair!.steps} steps; ${changes.join('; ')}; the jab's fist nearest the head ${jabs.map((d) => (d * 100).toFixed(1)).join(' / ')} cm`)
    expect(worst).toBeLessThan(0.02)
    // the jab reaches the face both ways (the head joint is within the skull: a fist on the face is within 15 cm of it)
    for (const d of jabs) expect(d).toBeLessThan(0.15)
  }, 240000)

  it('offers nothing with nobody in front', async () => {
    const { room, play, frames, settle } = open()
    play.enter()
    await settle()
    const woman = play.others.find((other) => other.id === 'average_f')!
    // facing away from her
    room.look([woman.x, 1.6, woman.z + 1.2], [woman.x, 1.4, woman.z + 5])
    frames(2)
    expect(play.nearest()).toBeNull()
    // a staged action needs a body in front; a strike is thrown in the air
    expect(play.act('handshake')).toBe(false)
    expect(play.act('jab')).toBe(true)
  })
})
