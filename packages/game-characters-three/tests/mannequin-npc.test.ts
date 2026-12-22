import { skeleton as pure } from '@adatechnology/game-characters'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { RoomAvatar } from '@adatechnology/game-test-room'
import * as THREE from 'three'
import { beforeAll, describe, expect, it } from 'vitest'

import {
  GAZE_SETTLE,
  GUARD_DISTANCE,
  TURN_ANGLES,
  TURN_LEFTOVER,
  VIEW_CONE,
  carriedPoint,
  castingOf,
  counterOf,
  defenceOf,
  hurtPlaceOf,
  lookLimitsOf,
  lookWanted,
  newGaze,
  planOf,
  sees,
  stepGaze,
  turnFor,
} from '../src/test-area/mannequin-npc'
import type { BlowNews, Casting } from '../src/test-area/mannequin-npc'
import { MANNEQUIN_AREA_ID, createMannequinTestModule } from '../src/testing'
import { CHILD_PRESET } from './helpers/mannequin-row'
import { roomPhysics } from './support/room-physics'
import { WARM_PLAY_MS, warmPlay } from './support/warm-play'

const DEG = Math.PI / 180
const average = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30, build: 1, muscularity: 'medium' }))

// the play mode's solves once for the file, outside every test's own time (support/warm-play.ts)
beforeAll(warmPlay, WARM_PLAY_MS)

describe('where a body can look', () => {
  const range = pure.gazeRangeOf(average)
  it('reads the range of the neck, the head and the trunk off the skeleton joints', () => {
    // neck twist 40 and head twist 20 degrees to either side, thoracic 25 and lumbar 5
    expect(range.yaw).toEqual({ left: 60, right: 60 })
    expect(range.trunk).toEqual({ left: 30, right: 30 })
    expect(range.pitch).toEqual({ down: 45, up: 45 })
    // the trunk helps with 40 % of its range: the look ends at 72 degrees
    expect(lookLimitsOf(range)).toEqual({ left: 72, right: 72 })
  })

  it('turns the head and the neck by 60/40 inside their range, the trunk past it, and the eyes with what is left', () => {
    const pose = pure.createPose(average)
    const head = pure.applyGaze(average, pose, { yaw: 30, pitch: 10 })
    const slot = (joint: string, axis: string): number => pose[pure.poseSlot(average, joint, axis)]!
    expect(slot('neck', 'twist')).toBeCloseTo(18, 6)
    expect(slot('head', 'twist')).toBeCloseTo(12, 6)
    expect(slot('thoracic', 'twist')).toBe(0)
    expect(head.yaw).toBeCloseTo(30, 6)
    // past the range of the neck and the head: the trunk takes what the look asks of it, the eyes the rest of 90 degrees
    const wanted = lookWanted(range, 90, 0)
    expect(wanted.yaw).toBe(72)
    expect(wanted.trunk).toBe(12)
    const far = pure.createPose(average)
    const farHead = pure.applyGaze(average, far, wanted)
    // the neck and the head swing in elliptic cones: a little less than the scalar ranges add up to
    expect(farHead.yaw).toBeGreaterThan(64)
    expect(farHead.yaw).toBeLessThanOrEqual(72)
    expect(far[pure.poseSlot(average, 'thoracic', 'twist')]!).toBeGreaterThan(9)
    expect(far[pure.poseSlot(average, 'neck', 'twist')]!).toBeLessThanOrEqual(40)
  })

  it('moves the head like a head: 95 % of a 60 degree turn in 0.3 s, no constant-rate pan, no overshoot', () => {
    const gaze = newGaze()
    let t = 0
    let peak = 0
    let atSettle = 0
    for (; t < 1; t += 1 / 120) {
      stepGaze(gaze, { yaw: 60, pitch: 0 }, 1 / 120)
      peak = Math.max(peak, Math.abs(gaze.yawSpeed))
      if (Math.abs(t + 1 / 120 - GAZE_SETTLE) < 1e-9) atSettle = gaze.yaw
      expect(gaze.yaw).toBeLessThanOrEqual(60 + 1e-9)
    }
    expect(atSettle).toBeGreaterThan(0.93 * 60)
    // the speed rises and falls (a saccade), peaking near 350 degrees a second (head saccades go 200 to 400)
    expect(peak).toBeGreaterThan(250)
    expect(peak).toBeLessThan(450)
    expect(gaze.yaw).toBeCloseTo(60, 3)
  })

  it('turns the body only when the look is past the head, the neck and the trunk, by the turn that brings the head nearest to 30 degrees of the front, and goes on until none does', () => {
    expect(TURN_LEFTOVER).toBe(30)
    for (const yaw of [0, 20, 50, 71.9, -71.9]) expect(turnFor(range, yaw)).toBe(0)
    expect(turnFor(range, 73)).toBe(45)
    expect(turnFor(range, 75)).toBe(45)
    expect(turnFor(range, -80)).toBe(-45)
    expect(turnFor(range, 100)).toBe(90)
    expect(turnFor(range, 170)).toBe(90)
    // after the turn the head is within its leftover of the front, and half the smallest turn (22.5 degrees)
    for (const yaw of [73, 75, 80, 100, 120]) expect(Math.abs(Math.abs(yaw) - Math.abs(turnFor(range, yaw)))).toBeLessThanOrEqual(TURN_LEFTOVER + 22.5 + 1e-9)
    // catching up: after a 90 degree turn the head is at 60 degrees, inside the look's limits: it goes on with a 45 until the head is within 30 + 22.5 degrees
    expect(turnFor(range, 60, true)).toBe(45)
    expect(turnFor(range, 52, true)).toBe(0)
    expect(turnFor(range, 15, true)).toBe(0)
    expect(turnFor(range, -60, true)).toBe(-45)
    expect(TURN_ANGLES).toEqual([45, 90])
  })

  it('sees what is within 60 degrees of where the head points', () => {
    expect(VIEW_CONE).toBeCloseTo(60 * DEG, 12)
    expect(sees(0, 59 * DEG)).toBe(true)
    expect(sees(0, 61 * DEG)).toBe(false)
    expect(sees(3, -3)).toBe(true)
  })
})

describe('the steps of a body that turns and backs away', () => {
  const hip = Math.abs(average.reference[average.index.get('ankleL')! * 3]!)
  const ankleWorld = (plan: pure.Stepping, compiled: pure.CompiledSequence, t: number): [number, number, number][] => {
    const pose = pure.createPose(average)
    const posed = pure.createPosedSkeleton(average)
    pure.samplePose(compiled, Math.min(t, plan.duration - 1e-6), pose)
    pure.poseSkeleton(average, pose, posed)
    const frame = pure.steppingFrameAt(plan, t)
    return ['ankleL', 'ankleR'].map((id) => {
      const i = average.index.get(id)!
      const x = posed.position[i * 3]!
      const z = posed.position[i * 3 + 2]!
      return [frame.x + x * Math.cos(frame.yaw) + z * Math.sin(frame.yaw), posed.position[i * 3 + 1]!, frame.z - x * Math.sin(frame.yaw) + z * Math.cos(frame.yaw)]
    })
  }
  /** The steps into the jab's stance of the pair's staging, as the play mode lays them (`stanceStepsOf`): the left foot ahead and out, the right back, turned out and on its ball. */
  const STANCE: pure.Stepping = {
    duration: 0.8,
    pelvis: { from: 0, to: 0.4, shift: [0, 0], turn: 0, rise: -0.069 },
    moves: [
      { foot: 'L', from: 0, to: 0.4, by: [0.199, 0.15], turn: -0.026, lift: pure.STEP_LIFT },
      { foot: 'R', from: 0.4, to: 0.8, by: [-0.021, -0.299], turn: -0.784, lift: pure.STEP_LIFT, heel: 0.059 },
    ],
  }
  const solved = (plan: pure.Stepping): pure.CompiledSequence => pure.compileSequence(average, { id: 'steps', name: { en: 's', 'pt-BR': 's' }, duration: plan.duration, keys: pure.steppingKeysOf(average, plan), continuous: true, loop: false })

  for (const [name, plan] of [
    ['a 45 degree turn to the left', pure.stepTurnOf(45 * DEG, hip)],
    ['a 90 degree turn to the left', pure.stepTurnOf(90 * DEG, hip)],
    ['a 90 degree turn to the right', pure.stepTurnOf(-90 * DEG, hip)],
    ['one step back', pure.stepBackOf(1, 0.3)],
    ['two steps back', pure.stepBackOf(2, 0.3)],
    ['two steps forward', pure.stepBackOf(2, -0.25)],
    ['the steps of 18 cm ahead', planOf('step:18', average)],
    ['into a fighter\'s stance, the pelvis down and the back foot on its ball', STANCE],
  ] as const) {
    it(`${name}: the feet stand where they were put (no slide above 2 cm) and step to the stance the plan gives`, () => {
      const compiled = solved(plan)
      const rows: { t: number; feet: [number, number, number][] }[] = []
      for (let t = 0; t <= plan.duration + 1e-9; t += 1 / 120) rows.push({ t, feet: ankleWorld(plan, compiled, t) })
      let moved = 0
      let lifted = 0
      for (let foot = 0; foot < 2; foot++) {
        const floor = Math.min(...rows.map((row) => row.feet[foot]![1]))
        let planted: [number, number, number] | null = null
        let worst = 0
        for (const row of rows) {
          const at = row.feet[foot]!
          if (at[1] - floor < 0.012) {
            planted ??= at
            worst = Math.max(worst, Math.hypot(at[0] - planted[0], at[2] - planted[2]))
          } else planted = null
        }
        expect(worst).toBeLessThan(0.02)
        // a swing lifts the foot clear of the floor
        lifted = Math.max(lifted, Math.max(...rows.map((row) => row.feet[foot]![1])) - floor)
        const first = rows[0]!.feet[foot]!
        const last = rows[rows.length - 1]!.feet[foot]!
        moved = Math.max(moved, Math.hypot(last[0] - first[0], last[2] - first[2]))
      }
      expect(lifted).toBeGreaterThan(0.03)
      expect(moved).toBeGreaterThan(0.05)
      // a turn makes two steps, a swing of 0.3 to 0.4 s each (CMU walking turns 0.23 to 0.58 s, median about 0.4; pivoting 0.4 to 0.5 s)
      const swings = plan.moves.filter((move) => move.lift > 0)
      for (const move of swings) expect(move.to - move.from).toBeGreaterThanOrEqual(0.3 - 1e-9)
      for (const move of swings) expect(move.to - move.from).toBeLessThanOrEqual(0.4 + 1e-9)
    })
  }

  it('a turn ends with the feet where the stance turned by the angle puts them, and two steps back with the feet together under the pelvis', () => {
    const turn = pure.stepTurnOf(90 * DEG, hip)
    const compiled = solved(turn)
    const end = ankleWorld(turn, compiled, turn.duration)
    // a 90 degree turn to the left: the left foot goes to the body's new left (-z), the right to its new right (+z)
    expect(end[0]![0]).toBeCloseTo(0, 2)
    expect(end[0]![2]).toBeCloseTo(-hip, 2)
    expect(end[1]![2]).toBeCloseTo(hip, 2)
    const back = pure.stepBackOf(2, 0.3)
    const backEnd = ankleWorld(back, solved(back), back.duration)
    const frame = pure.steppingFrameAt(back, back.duration)
    expect(frame.z).toBeCloseTo(-0.6, 9)
    // the feet end side by side, two steps (0.6 m) behind where they stood, under the pelvis
    expect(backEnd[0]![2]).toBeCloseTo(-0.6, 2)
    expect(backEnd[1]![2]).toBeCloseTo(-0.6, 2)
    expect(backEnd[0]![0]).toBeCloseTo(hip, 2)
    expect(backEnd[1]![0]).toBeCloseTo(-hip, 2)
    // into the stance the pelvis goes down on the bent knees, at least half the way asked for (the legs, flat or on the ball, keep it from all of it)
    const keys = pure.steppingKeysOf(average, STANCE)
    expect(keys.at(-1)!.root![1]).toBeLessThan(-0.069 / 2)
    // forward the same way: the foot that lags closes up, the feet end side by side under the pelvis, ahead
    const ahead = planOf('step:45', average)
    expect(ahead.moves.filter((move) => move.lift > 0)).toHaveLength(3)
    const aheadEnd = ankleWorld(ahead, solved(ahead), ahead.duration)
    expect(pure.steppingFrameAt(ahead, ahead.duration).z).toBeCloseTo(0.45, 9)
    expect(aheadEnd[0]![2]).toBeCloseTo(0.45, 2)
    expect(aheadEnd[1]![2]).toBeCloseTo(0.45, 2)
  })
})

describe('what a body does about a blow', () => {
  const fighter: Casting = { temperament: 'fighter', style: 'dodge' }
  const blow = (over: Partial<BlowNews> = {}): BlowNews => ({ attack: 'jab', toContact: 0.535, armed: true, sees: true, inReach: true, ...over })
  it('casts the bodies of the area, and any other body the same way each time', () => {
    expect(castingOf('average_f').temperament).toBe('fighter')
    expect(castingOf('child').temperament).toBe('untrained')
    expect(castingOf('elder_m').temperament).toBe('defensive')
    expect(castingOf('some_new_body')).toEqual(castingOf('some_new_body'))
    expect(castingOf('some_new_body', 1)).toEqual(castingOf('some_new_body', 1))
    expect(GUARD_DISTANCE.untrained).toBe(0)
  })

  it('a fighter with the guard up dodges any strike in time (0.15 s to react and 0.32 s to dodge fit the 0.47 to 0.56 s of the blows); a style of blocking blocks', () => {
    for (const attack of pure.interaction.DUEL_ATTACKS) {
      const toContact = pure.interaction.strikePhasesOf(attack, 'trained').contact - pure.interaction.strikePhasesOf(attack, 'trained').setup
      expect(defenceOf(fighter, blow({ attack, toContact }))).toBe('dodge')
      expect(defenceOf({ temperament: 'fighter', style: 'block' }, blow({ attack, toContact }))).toBe('block')
    }
  })

  it('a fighter with its hands down blocks the slower blows and is caught by the faster ones: 0.15 + 0.15 + 0.2 s against 0.47 to 0.56 s', () => {
    const fast = pure.interaction.strikePhasesOf('uppercut', 'trained').contact - pure.interaction.strikePhasesOf('uppercut', 'trained').setup
    expect(defenceOf({ temperament: 'fighter', style: 'block' }, blow({ attack: 'uppercut', toContact: fast, armed: false }))).toBe('receive')
    expect(defenceOf({ temperament: 'fighter', style: 'block' }, blow({ toContact: 0.517, armed: false }))).toBe('block')
    // the dodge needs 0.15 + 0.15 + 0.32 s: not in time for a jab, the block is
    expect(defenceOf(fighter, blow({ toContact: 0.517, armed: false }))).toBe('block')
  })

  it('a defensive body blocks with its guard up and takes the blow without; an untrained one takes it', () => {
    const defensive: Casting = { temperament: 'defensive', style: 'block' }
    // 0.22 s to react and 0.2 s to block fit 0.47 s, not with the hands down (0.22 + 0.15 + 0.2 = 0.57)
    expect(defenceOf(defensive, blow({ toContact: 0.48 }))).toBe('block')
    expect(defenceOf(defensive, blow({ toContact: 0.48, armed: false }))).toBe('receive')
    expect(defenceOf({ temperament: 'untrained', style: 'block' }, blow())).toBe('receive')
  })

  it('answers only a blow it sees, that reaches it, and that is slower than its reaction', () => {
    expect(defenceOf(fighter, blow({ sees: false }))).toBe('receive')
    expect(defenceOf(fighter, blow({ inReach: false }))).toBe('receive')
    expect(defenceOf(fighter, blow({ toContact: 0.15 }))).toBe('receive')
    expect(defenceOf(fighter, blow({ toContact: 0.151 }))).toBe('receive')
    expect(counterOf('dodge')).toBe('punch_right')
    expect(counterOf('block')).toBe('jab')
  })

  it('puts the place hurt on the head or the chest of the body, a hand-breadth in front of the skin', () => {
    const face = hurtPlaceOf(average, 'face')
    const jaw = hurtPlaceOf(average, 'jaw')
    const chest = hurtPlaceOf(average, 'chest')
    expect([face.joint, jaw.joint, chest.joint]).toEqual(['head', 'head', 'thoracic'])
    expect(face.at[2]).toBeGreaterThan(0)
    expect(Math.abs(jaw.at[0])).toBeGreaterThan(0.05)
    expect(jaw.side).toBe('L')
    // as the body stands: the face under the eyes, the chest over the breastbone
    const posed = pure.createPosedSkeleton(average)
    pure.poseSkeleton(average, pure.createPose(average), posed)
    const at = new Float64Array(3)
    carriedPoint(posed, average.index.get('head')!, face.at, at)
    const eye = average.measures.eyeHeight
    expect(at[1]).toBeLessThan(eye)
    expect(at[1]).toBeGreaterThan(eye - 0.15)
    carriedPoint(posed, average.index.get('thoracic')!, chest.at, at)
    expect(at[1]).toBeGreaterThan(average.measures.suprasternaleHeight - 0.3)
    expect(at[1]).toBeLessThan(average.measures.suprasternaleHeight)
  })
})

const stubRenderer = (): THREE.WebGLRenderer => {
  const dom = document.createElement('canvas')
  return { domElement: dom, shadowMap: { enabled: false, type: 0 }, setSize: () => undefined, setPixelRatio: () => undefined, render: () => undefined, dispose: () => undefined } as unknown as THREE.WebGLRenderer
}

describe('the bodies standing about, as people', () => {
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
    const frames = (count: number, each?: (frame: number) => void): void => {
      for (let i = 0; i < count; i++) {
        each?.(i)
        room.update(1 / 60)
      }
    }
    const settle = async (): Promise<void> => {
      frames(40)
      const ready = play.ready()
      frames(1)
      await ready
    }
    const bodyOf = (id: string) => play.others.find((other) => other.id === id && !other.pair)!
    /** Puts the player `distance` metres from the body, `bearing` radians to the left of the body's front (its yaw now), looking at it. */
    const standAt = (id: string, distance: number, bearing: number): void => {
      const body = bodyOf(id)
      const a = body.yaw + bearing
      room.look([body.x + Math.sin(a) * distance, 1.6, body.z + Math.cos(a) * distance], [body.x, 1.4, body.z])
    }
    /** The player squares up to the body: a jab thrown in the air out of its reach (the player then holds the guard, `GUARD_HOLD`), then `distance` metres in front of it, a second on. */
    const squareUp = (id: string, distance: number): void => {
      standAt(id, 3.2, 0)
      frames(2)
      expect(play.act('jab')).toBe(true)
      frames(45)
      standAt(id, distance, 0)
      frames(60)
      expect(play.fight.state).not.toBe('off')
    }
    return { room, play, frames, settle, bodyOf, standAt, squareUp }
  }
  /** The world position of the ankles of a body as drawn now: its shown pose posed, then carried to its place and yaw. */
  const anklesOf = (play: ReturnType<typeof open>['play'], id: string): [number, number, number][] => {
    const state = play.npcOf(id)!
    const body = play.others.find((other) => other.id === id && !other.pair)!
    const posed = pure.createPosedSkeleton(state.skeleton)
    pure.poseSkeleton(state.skeleton, play.shownPoseOf(id)!, posed)
    return ['ankleL', 'ankleR'].map((joint) => {
      const i = state.skeleton.index.get(joint)!
      const x = posed.position[i * 3]!
      const z = posed.position[i * 3 + 2]!
      return [body.x + x * Math.cos(body.yaw) + z * Math.sin(body.yaw), posed.position[i * 3 + 1]!, body.z - x * Math.sin(body.yaw) + z * Math.cos(body.yaw)]
    })
  }
  const slotOf = (skeleton: pure.Skeleton, joint: string, axis: string): number => pure.poseSlot(skeleton, joint, axis)

  it('the head follows the player inside its range and the body stays; past the range the body turns by steps, stops when caught up, never spins', async () => {
    const { play, frames, settle, bodyOf, standAt } = open()
    play.enter()
    await settle()
    const id = 'average_f'
    // a body that has just been laid: its head is on the player
    standAt(id, 2.5, 40 * DEG)
    const yaw0 = bodyOf(id).yaw
    frames(90)
    const near = play.npcOf(id)!
    // inside the range (40 degrees of 60): the neck and the head turn, 60/40; nothing else; the body does not move
    expect(near.head.yaw).toBeGreaterThan(36)
    expect(near.head.yaw).toBeLessThan(44)
    expect(bodyOf(id).yaw).toBe(yaw0)
    expect(near.steps).toBe(0)
    expect(near.turning).toBe(false)
    const shown = play.shownPoseOf(id)!
    const neck = shown[slotOf(near.skeleton, 'neck', 'twist')]!
    const head = shown[slotOf(near.skeleton, 'head', 'twist')]!
    expect(neck).toBeGreaterThan(20)
    expect(head).toBeGreaterThan(12)
    expect(neck / (neck + head)).toBeCloseTo(0.6, 1)
    // the pose the track plays (before the body's own look) has none of it
    expect(play.poseOf(id)![slotOf(near.skeleton, 'neck', 'twist')]).toBe(0)
    console.log(`npc: the head at ${near.head.yaw.toFixed(1)} degrees (neck ${neck.toFixed(1)}, head ${head.toFixed(1)}), the body at ${((bodyOf(id).yaw - yaw0) / DEG).toFixed(2)} degrees from where it stood`)

    // the player goes behind her: 150 degrees. The head goes to its limit, the trunk helps, then the body turns by steps until the head is back near the front
    standAt(id, 2.5, 150 * DEG)
    const yawBefore = bodyOf(id).yaw
    const turned: number[] = []
    let last = yawBefore
    let headWorst = 0
    frames(300, () => {
      const now = bodyOf(id).yaw
      turned.push(Math.abs(now - last))
      last = now
      headWorst = Math.max(headWorst, Math.abs(play.npcOf(id)!.head.yaw))
    })
    const after = play.npcOf(id)!
    const bodyTurn = (bodyOf(id).yaw - yawBefore) / DEG
    console.log(`npc: the body turned ${bodyTurn.toFixed(1)} degrees in ${after.steps} steps; the head is at ${after.head.yaw.toFixed(1)} from the front; the largest head yaw seen ${headWorst.toFixed(1)}`)
    expect(after.steps).toBeGreaterThanOrEqual(2)
    expect(Math.abs(bodyTurn)).toBeGreaterThanOrEqual(45)
    // the head never went past the neck, the head and the trunk's help (72 degrees; a frame's tolerance)
    expect(headWorst).toBeLessThanOrEqual(72.5)
    // caught up: the head is back within its leftover of the front (30 degrees, and half the smallest turn)
    expect(Math.abs(after.head.yaw)).toBeLessThanOrEqual(52.5)
    // and the body stopped: no turn over the last second
    expect(turned.slice(-60).every((step) => step < 1e-9)).toBe(true)
    // no step of the body over a frame is a spin: the fastest a turn goes (a 90 degree one in 0.8 s eases to 2.9 rad/s)
    expect(Math.max(...turned) * 60).toBeLessThan(3.5)
  }, 120000)

  it('the player circling it for ten seconds makes it turn a few times by steps, never a continuous spin', async () => {
    const { play, frames, settle, bodyOf, standAt, room } = open()
    play.enter()
    await settle()
    const id = 'tall_m'
    standAt(id, 2.4, 0)
    frames(60)
    const centre = { x: bodyOf(id).x, z: bodyOf(id).z }
    const start = Math.atan2(room.playerPosition[0] - centre.x, room.playerPosition[2] - centre.z)
    // 0.2 rad/s (11.5 degrees a second): 115 degrees in ten seconds
    const yaws: number[] = []
    const heads: number[] = []
    frames(600, (frame) => {
      const a = start + 0.2 * (frame / 60)
      room.look([centre.x + Math.sin(a) * 2.4, 1.6, centre.z + Math.cos(a) * 2.4], [centre.x, 1.4, centre.z])
      yaws.push(bodyOf(id).yaw)
      heads.push(play.npcOf(id)!.head.yaw)
    })
    const state = play.npcOf(id)!
    const steps = yaws.slice(1).map((yaw, i) => Math.abs(yaw - yaws[i]!))
    const turning = steps.filter((step) => step > 1e-9).length
    const turns = state.steps / 2
    console.log(`npc: circling for 10 s: ${turns} turns (${state.steps} steps), the body moved in ${turning} of 599 frames, fastest ${(Math.max(...steps) * 60).toFixed(2)} rad/s, the head up to ${Math.max(...heads.map(Math.abs)).toFixed(1)} degrees`)
    expect(turns).toBeGreaterThanOrEqual(1)
    expect(turns).toBeLessThanOrEqual(3)
    // still for most of the time, and never faster than a step-turn goes
    expect(turning).toBeLessThan(0.3 * 599)
    expect(Math.max(...steps) * 60).toBeLessThan(3.5)
    expect(Math.max(...heads.map(Math.abs))).toBeLessThanOrEqual(72.5)
  }, 120000)

  it('turning moves the feet: the ankles change places and no planted foot slides more than 2 cm', async () => {
    const { play, frames, settle, standAt } = open()
    play.enter()
    await settle()
    const id = 'average_f'
    standAt(id, 2.5, 0)
    frames(60)
    // behind her: she turns by one or two steps; the ankles are read every frame from the pose as it is drawn
    standAt(id, 2.5, 120 * DEG)
    const rows: [number, number, number][][] = []
    frames(150, () => rows.push(anklesOf(play, id)))
    const first = rows[0]!
    const last = rows[rows.length - 1]!
    let worst = 0
    let lifted = 0
    for (let foot = 0; foot < 2; foot++) {
      const floor = Math.min(...rows.map((row) => row[foot]![1]))
      let planted: [number, number, number] | null = null
      for (const row of rows) {
        const at = row[foot]!
        if (at[1] - floor < 0.012) {
          planted ??= at
          worst = Math.max(worst, Math.hypot(at[0] - planted[0], at[2] - planted[2]))
        } else planted = null
      }
      lifted = Math.max(lifted, Math.max(...rows.map((row) => row[foot]![1])) - floor)
    }
    const moved = Math.max(...[0, 1].map((foot) => Math.hypot(last[foot]![0] - first[foot]![0], last[foot]![2] - first[foot]![2])))
    console.log(`npc: turning: the ankles moved ${(moved * 100).toFixed(1)} cm, the highest foot lifted ${(lifted * 100).toFixed(1)} cm, the worst slide of a planted foot ${(worst * 100).toFixed(2)} cm`)
    expect(play.npcOf(id)!.steps).toBeGreaterThanOrEqual(2)
    expect(moved).toBeGreaterThan(0.05)
    expect(lifted).toBeGreaterThan(0.03)
    expect(worst).toBeLessThan(0.02)
  }, 120000)

  it('a fighter in reach and facing the player answers the blow and counters it; a body facing away is hit; none walks toward the player', async () => {
    const { play, frames, settle, bodyOf, standAt, squareUp, room } = open()
    play.enter()
    await settle()
    const id = 'average_f'
    expect(play.npcOf(id)!.temperament).toBe('fighter')
    const reach = play.strikeReach('jab')
    const distance = reach - 0.1
    standAt(id, distance, 0)
    frames(60)
    // the stagings were asked for while the mode was laid (the prewarm), so even the first blow finds them: she answers it
    expect(play.act('jab')).toBe(true)
    frames(90)
    await play.ready()
    frames(200)
    expect(play.fight.hits).toBe(1)
    // only walking up to it and facing it, no blow thrown for a while: its hands stay down (a body near the player is not a blow coming)
    standAt(id, distance, 0)
    frames(300)
    expect(play.fight.state).toBe('off')
    expect(play.npcOf(id)!.armed).toBeLessThan(0.1)
    // the player throws a jab in the air out of its reach and comes up in guard: it sees the player and has its hands up
    squareUp(id, distance)
    expect(play.npcOf(id)!.armed).toBeGreaterThan(0.85)
    const at = { x: bodyOf(id).x, z: bodyOf(id).z, yaw: bodyOf(id).yaw }
    const before = { landed: play.fight.landed, hits: play.fight.hits, counters: play.fight.counters, dodged: play.fight.dodged }
    const player = { x: room.playerPosition[0], z: room.playerPosition[2] }
    const distances: number[] = []
    const places: { x: number; z: number; yaw: number }[] = []
    expect(play.act('jab')).toBe(true)
    frames(240, () => {
      distances.push(Math.hypot(bodyOf(id).x - player.x, bodyOf(id).z - player.z))
      places.push({ x: bodyOf(id).x, z: bodyOf(id).z, yaw: bodyOf(id).yaw })
    })
    const dodged = play.npcOf(id)!
    console.log(`npc: fighter: outcome ${dodged.outcome}, hits ${play.fight.hits - before.hits}, landed ${play.fight.landed - before.landed}, dodged ${play.fight.dodged}, counters ${play.fight.counters - before.counters}, counters within reach ${play.fight.counterHits}`)
    expect(dodged.outcome).toBe('dodge')
    expect(play.fight.hits - before.hits).toBe(1)
    expect(play.fight.landed).toBe(before.landed)
    expect(play.fight.dodged - before.dodged).toBe(1)
    expect(play.fight.counters - before.counters).toBe(1)
    // it never moved: not toward the player, not at all
    for (const place of places) {
      expect(place.x).toBeCloseTo(at.x, 9)
      expect(place.z).toBeCloseTo(at.z, 9)
      expect(place.yaw).toBeCloseTo(at.yaw, 9)
    }
    expect(Math.min(...distances)).toBeGreaterThanOrEqual(distances[0]! - 1e-5)
    expect(play.status).not.toBe('')

    // as a blocker, against a hook
    expect(play.cast(id, 'fighter', 'block')).toBe(true)
    frames(240)
    squareUp(id, distance)
    expect(play.act('hook')).toBe(true)
    frames(5)
    await play.ready()
    frames(200)
    squareUp(id, distance)
    const counters = play.fight.counters
    const blocked = play.fight.blocked
    expect(play.act('hook')).toBe(true)
    frames(240)
    expect(play.npcOf(id)!.outcome).toBe('block')
    expect(play.fight.blocked).toBe(blocked + 1)
    expect(play.fight.counters).toBe(counters + 1)

    // a body facing away is hit: the player appears behind it, its head is not on the player, it sees nothing coming
    const landed = play.fight.landed
    const counted = play.fight.counters
    standAt(id, distance, 180 * DEG)
    frames(2)
    expect(play.act('jab')).toBe(true)
    frames(120)
    expect(play.npcOf(id)!.outcome).toBe('receive')
    expect(play.fight.landed).toBe(landed + 1)
    expect(play.fight.counters).toBe(counted)
  }, 240000)

  it('an untrained body is hit, puts a hand on the place hit, backs away by steps and stays wary; it never moves toward the player', async () => {
    const { play, frames, settle, bodyOf, standAt, room } = open()
    play.enter()
    await settle()
    const id = 'elder_m'
    expect(play.cast(id, 'untrained')).toBe(true)
    const reach = play.strikeReach('jab')
    const distance = reach - 0.1
    standAt(id, distance, 0)
    frames(60)
    expect(play.act('jab')).toBe(true)
    frames(90)
    await play.ready()
    frames(300)
    standAt(id, distance, 0)
    frames(90)
    const player = { x: room.playerPosition[0], z: room.playerPosition[2] }
    const start = { x: bodyOf(id).x, z: bodyOf(id).z, yaw: bodyOf(id).yaw }
    const landed = play.fight.landed
    expect(play.act('jab')).toBe(true)
    const distances: number[] = []
    const handFrom: number[] = []
    const moved: boolean[] = []
    let last = { ...start }
    let hurtSeen = false
    let backedSeen = false
    let wary = false
    // where the head points (degrees to the left of the front) while the body steps back, and after
    const looks: number[] = []
    const afterLooks: number[] = []
    // the shown pose, ankles and the hand against the place hurt, as the body is drawn
    const posed = pure.createPosedSkeleton(play.npcOf(id)!.skeleton)
    const point = new Float64Array(3)
    const palm = new Float64Array(3)
    const rows: [number, number, number][][] = []
    frames(60 * 9, () => {
      const state = play.npcOf(id)!
      const body = bodyOf(id)
      distances.push(Math.hypot(body.x - player.x, body.z - player.z))
      moved.push(Math.hypot(body.x - last.x, body.z - last.z) > 1e-9)
      last = { x: body.x, z: body.z, yaw: body.yaw }
      if (state.state === 'hurt') hurtSeen = true
      if (state.backing) {
        backedSeen = true
        looks.push(state.head.yaw)
      } else if (backedSeen) afterLooks.push(state.head.yaw)
      if (state.state === 'wary') wary = true
      if (state.hurt) {
        pure.poseSkeleton(state.skeleton, play.shownPoseOf(id)!, posed)
        carriedPoint(posed, state.skeleton.index.get(state.hurt.joint)!, state.hurt.at, point)
        const wrist = state.skeleton.index.get(`wrist${state.hurt.side}`)!
        const mcp = state.skeleton.index.get(`middleMCP${state.hurt.side}`)!
        carriedPoint(posed, wrist, [state.skeleton.reference[mcp * 3]! - state.skeleton.reference[wrist * 3]!, state.skeleton.reference[mcp * 3 + 1]! - state.skeleton.reference[wrist * 3 + 1]!, state.skeleton.reference[mcp * 3 + 2]! - state.skeleton.reference[wrist * 3 + 2]!], palm)
        handFrom.push(Math.hypot(point[0]! - palm[0]!, point[1]! - palm[1]!, point[2]! - palm[2]!))
      }
      rows.push(anklesOf(play, id))
    })
    const end = bodyOf(id)
    const state = play.npcOf(id)!
    const gone = Math.hypot(end.x - start.x, end.z - start.z)
    console.log(`npc: untrained: landed ${play.fight.landed - landed}, the hand came to ${(Math.min(...handFrom) * 100).toFixed(1)} cm of the place hit, backed ${(gone * 100).toFixed(0)} cm in ${state.steps} steps, ended ${state.state}`)
    expect(play.fight.landed - landed).toBe(1)
    expect(hurtSeen).toBe(true)
    // the hand reaches the place hit (within 10 cm) and holds it a while
    expect(Math.min(...handFrom)).toBeLessThan(0.1)
    expect(handFrom.filter((error) => error < 0.1).length).toBeGreaterThan(40)
    // it backs away: steps, away from the player, only while stepping; the yaw is the same
    expect(backedSeen).toBe(true)
    expect(state.steps).toBeGreaterThanOrEqual(2)
    expect(gone).toBeGreaterThan(0.25)
    expect(gone).toBeLessThan(0.6)
    expect(end.yaw).toBeCloseTo(start.yaw, 9)
    for (let i = 1; i < distances.length; i++) expect(distances[i]!).toBeGreaterThanOrEqual(distances[i - 1]! - 1e-5)
    expect(Math.min(...distances)).toBeGreaterThanOrEqual(distances[0]! - 1e-5)
    // and the feet do not slide while it does: no planted foot drifts more than 3 cm over a frame run
    let worst = 0
    for (let foot = 0; foot < 2; foot++) {
      const floor = Math.min(...rows.map((row) => row[foot]![1]))
      let planted: [number, number, number] | null = null
      for (const row of rows) {
        const at = row[foot]![1] - floor < 0.012 ? row[foot]! : null
        if (at) {
          planted ??= at
          worst = Math.max(worst, Math.hypot(at[0] - planted[0], at[2] - planted[2]))
        } else planted = null
      }
    }
    console.log(`npc: untrained backing away: the worst slide of a planted foot ${(worst * 100).toFixed(2)} cm`)
    expect(worst).toBeLessThan(0.03)
    // it looks back over the shoulder while it steps back, a part of the time (the 100STYLE Dataset's Neutral backward walk: more than 30 degrees from the trunk 0.69 of the time, median 44.6 degrees),
    // always over the same shoulder (the one away from the player: the player is dead ahead, so the right), and returns to the player once the steps are done
    const glanced = looks.filter((yaw) => Math.abs(yaw) > 30)
    console.log(`npc: untrained backing away: ${looks.length} frames backing, ${glanced.length} of them looking over the shoulder (${((glanced.length / looks.length) * 100).toFixed(0)} %), the head furthest at ${Math.max(...looks.map(Math.abs)).toFixed(1)} degrees`)
    expect(glanced.length / looks.length).toBeGreaterThan(0.45)
    expect(glanced.length / looks.length).toBeLessThan(0.9)
    expect(Math.max(...looks.map(Math.abs))).toBeGreaterThan(35)
    expect(Math.max(...looks.map(Math.abs))).toBeLessThan(60)
    expect(new Set(glanced.map(Math.sign)).size).toBe(1)
    expect(Math.min(...looks.map(Math.abs))).toBeLessThan(30)
    expect(afterLooks.length).toBeGreaterThan(60)
    expect(Math.abs(afterLooks.at(-1)!)).toBeLessThan(10)
    // wary afterwards, still looking at the player
    expect(wary).toBe(true)
    expect(Math.abs(state.head.yaw)).toBeLessThan(75)
  }, 240000)
})
