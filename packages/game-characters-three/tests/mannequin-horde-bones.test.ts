import { skeleton as pure } from '@adatechnology/game-characters'
import type { skinning } from '@adatechnology/game-characters'
import { UNDEAD_MANNEQUIN_LOOKS } from '@adatechnology/game-characters-undead'
import { BALANCE, STATE, createStore, fallSideOf, hitSecondsOf, identityOf } from '@adatechnology/game-crowd'
import type { Corpse } from '@adatechnology/game-crowd'
import * as THREE from 'three'
import { beforeAll, describe, expect, it } from 'vitest'

import { createMannequinHorde, hordeKindOf, playerSkeletonOf } from '../src'
import type { HordeCrowd, HordeLook, MannequinHorde } from '../src'
import { CROSS_FADE } from '../src/avatar/mannequin-avatar'

/**
 * A change of clip keeps a body a body (revisão de anatomia da batalha, 2026-12-22): in every change the horde can make, at several moments of the clip it leaves, each bone keeps its length,
 * each joint stays in its range (`joints.json`) and nothing goes under the floor. Read from the bones written, with no GPU.
 */

const DT = 1 / 60
// the longest change: into a knockout the limp arms take longer to fall than the cross-fade
const FADE_FRAMES = Math.ceil(Math.max(CROSS_FADE, pure.LIMP_ARMS_DROP) / DT) + 1
/** Agents of each kind of body (each with its own identity: phase, cadence, strike, side of the fall). */
const AGENTS = 6
const LOOKS: readonly HordeLook[] = UNDEAD_MANNEQUIN_LOOKS

type Scene = { readonly store: ReturnType<typeof createStore>; readonly entries: { id: number; age: number; sink: number; data: Corpse }[]; readonly horde: MannequinHorde; readonly skeletons: readonly pure.Skeleton[] }

const PLAYS = ['idle', 'walk', 'run', 'strike', 'fall', 'rise'] as const
type Play = (typeof PLAYS)[number]
/** The seconds into the clip left at which the change comes: during its own fade, early, and late in it. */
const LEFT_AT: Readonly<Record<Play, readonly number[]>> = { idle: [0.3], walk: [0.05, 0.6], run: [0.05, 0.6], strike: [0.6, 2], fall: [0.1, 0.45, 1.5], rise: [0.2, 1.5, 3, 5] }

const AGENT_HEIGHT = (kind: number): number => {
  for (let h = 0.9; h < 1.1; h += 0.0001) if (hordeKindOf(h, LOOKS.length) === kind) return Math.fround(h)
  throw new Error(`no height for kind ${kind}`)
}

let scene: Scene

beforeAll(async () => {
  const count = LOOKS.length * AGENTS
  const store = createStore(count)
  const entries: Scene['entries'] = []
  const crowd: HordeCrowd = { store, corpses: { entries } }
  const horde = createMannequinHorde({ THREE, scene: new THREE.Group(), crowd, looks: LOOKS, drawDistance: 500, nearAll: 500, fullRate: 500 })
  await horde.warm()
  scene = { store, entries, horde, skeletons: LOOKS.map((look) => playerSkeletonOf({ sex: look.sex, ...(look.stature === undefined ? {} : { stature: look.stature }), ...(look.build === undefined ? {} : { build: look.build }) })) }
}, 600_000)

const FRAME = { camera: { x: 0, z: -10 }, viewYaw: Math.PI, target: null }

const populate = (): void => {
  const { store } = scene
  store.n = LOOKS.length * AGENTS
  for (let i = 0; i < store.n; i++) {
    store.identity[i] = identityOf(11, i)
    store.fallSide[i] = fallSideOf(0, 0, 0, store.identity[i]!)
    store.height[i] = AGENT_HEIGHT(Math.floor(i / AGENTS))
    // each on its own floor, whatever side it falls to: one that fell on another would be bent over it
    store.x[i] = i * 4
    store.z[i] = 0
  }
}

/** Puts every agent in the state that plays `play`; the strike's target is at each agent's fist. */
const set = (play: Play): void => {
  const { store } = scene
  for (let i = 0; i < store.n; i++) {
    store.balance[i] = play === 'fall' ? BALANCE.FALLEN : play === 'rise' ? BALANCE.GETTING_UP : BALANCE.STANDING
    store.state[i] = play === 'strike' ? STATE.SWING : STATE.CHASE
    store.renderSpeed[i] = play === 'walk' ? 1.1 : play === 'run' ? 4.6 : 0
  }
}

const conjugateTimes = (q: Float64Array, a: number, b: number): [number, number, number, number] => {
  const ax = -q[a]!, ay = -q[a + 1]!, az = -q[a + 2]!, aw = q[a + 3]!
  const bx = q[b]!, by = q[b + 1]!, bz = q[b + 2]!, bw = q[b + 3]!
  return [aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz]
}

const DEGREES = 180 / Math.PI
/** Degrees a joint is past its range: its rotation from its parent split back into swing and twist (the inverse of `poseSkeleton`), the swing against the elliptic cone, the rest against its ends. */
const outOfRange = (skeleton: pure.Skeleton, i: number, local: [number, number, number, number]): number => {
  const def = skeleton.defs[i]!
  const axisAt = (k: number): [number, number, number] => [skeleton.axis[i * 9 + k * 3]!, skeleton.axis[i * 9 + k * 3 + 1]!, skeleton.axis[i * 9 + k * 3 + 2]!]
  const along = (v: readonly number[], axis: readonly number[]): number => v[0]! * axis[0]! + v[1]! * axis[1]! + v[2]! * axis[2]!
  let [x, y, z, w] = local
  if (w < 0) [x, y, z, w] = [-x, -y, -z, -w]
  const past = (value: number, k: number): number => Math.max(0, value - skeleton.max[i * 3 + k]!, skeleton.min[i * 3 + k]! - value)
  if (def.kind !== 'swingTwist' && def.kind !== 'swing') {
    const axis = axisAt(0)
    const s = along([x, y, z], axis)
    const off = 2 * Math.asin(Math.min(1, Math.hypot(x - s * axis[0], y - s * axis[1], z - s * axis[2]))) * DEGREES
    return Math.max(off, past(2 * Math.atan2(s, w) * DEGREES, 0))
  }
  let twist = 0
  let worst = 0
  if (skeleton.slotCount[i] === 3) {
    const axis = axisAt(2)
    const s = along([x, y, z], axis)
    const n = Math.hypot(s, w)
    const t = [(axis[0] * s) / n, (axis[1] * s) / n, (axis[2] * s) / n, w / n]
    twist = 2 * Math.atan2(s, w) * DEGREES
    worst = past(twist, 2)
    // swing = local * conj(twist)
    const [bx, by, bz, bw] = [-t[0]!, -t[1]!, -t[2]!, t[3]!]
    ;[x, y, z, w] = [w * bx + x * bw + y * bz - z * by, w * by - x * bz + y * bw + z * bx, w * bz + x * by - y * bx + z * bw, w * bw - x * bx - y * by - z * bz]
  }
  const sine = Math.hypot(x, y, z)
  if (sine < 1e-12) return worst
  const angle = 2 * Math.atan2(sine, w) * DEGREES
  const vector = [(x / sine) * angle, (y / sine) * angle, (z / sine) * angle]
  const a = along(vector, axisAt(0))
  const b = along(vector, axisAt(1))
  const la = a >= 0 ? skeleton.max[i * 3]! : -skeleton.min[i * 3]!
  const lb = b >= 0 ? skeleton.max[i * 3 + 1]! : -skeleton.min[i * 3 + 1]!
  const s = Math.hypot(la > 0 ? a / la : 0, lb > 0 ? b / lb : 0)
  return s > 1 ? Math.max(worst, Math.hypot(a, b) * (1 - 1 / s)) : worst
}

const posed = new Map<pure.Skeleton, pure.PosedSkeleton>()

type Worst = { bone: number; boneAt: string; joint: number; jointAt: string; floor: number; floorAt: string }
const fresh = (): Worst => ({ bone: 0, boneAt: '', joint: 0, jointAt: '', floor: 0, floorAt: '' })

const measure = (skeleton: pure.Skeleton, pose: skinning.BonePose, at: string, worst: Worst): void => {
  const { position, orientation } = pose
  for (let i = 1; i < skeleton.count; i++) {
    const p = skeleton.parent[i]!
    const length = Math.hypot(skeleton.offset[i * 3]!, skeleton.offset[i * 3 + 1]!, skeleton.offset[i * 3 + 2]!)
    // the jaw glides along its condyle: it is not a rigid bone
    const id = skeleton.defs[i]!.id
    if (id !== 'jaw') {
      const error = Math.abs(Math.hypot(position[i * 3]! - position[p * 3]!, position[i * 3 + 1]! - position[p * 3 + 1]!, position[i * 3 + 2]! - position[p * 3 + 2]!) - length)
      if (error > worst.bone) Object.assign(worst, { bone: error, boneAt: `${at} ${id}` })
    }
    const over = outOfRange(skeleton, i, conjugateTimes(orientation, p * 4, i * 4))
    if (over > worst.joint) Object.assign(worst, { joint: over, jointAt: `${at} ${id}` })
  }
  let body = posed.get(skeleton)
  if (!body) posed.set(skeleton, (body = pure.createPosedSkeleton(skeleton)))
  body.position.set(position)
  body.orientation.set(orientation)
  const under = -pure.ground.lowestOf(pure.ground.groundOf(skeleton).volume, body)
  if (under > worst.floor) Object.assign(worst, { floor: under, floorAt: at })
}

/** Runs `seconds` of the scene as it is; with `worst`, every body drawn is measured every frame. */
const run = (seconds: number, at: string, worst?: Worst): void => {
  const { store, horde, skeletons } = scene
  for (let f = 0; f < Math.round(seconds / DT); f++) {
    horde.update(DT, FRAME)
    if (!worst) continue
    for (let i = 0; i < store.n; i++) measure(skeletons[Math.floor(i / AGENTS)]!, horde.poseOf(i)!, `${at} frame ${f} agent ${i}`, worst)
  }
}

/** A rise comes after a fall: the body lies before it gets up. */
const lieBefore = (from: Play): void => {
  if (from !== 'rise') return
  set('fall')
  run(1.5, 'before')
}

/** Every body gone, then every agent back, new to the drawing. */
const restart = (): void => {
  scene.store.n = 0
  scene.entries.length = 0
  scene.horde.update(DT, FRAME)
  populate()
}

const judge = (worst: Worst): void => {
  // the bones are rigid and the joints in range to the rounding of the arithmetic; the floor to the tenth of a millimetre the clips themselves are placed within
  expect.soft(worst.bone, `bone length off (m) at ${worst.boneAt}`).toBeLessThan(1e-6)
  expect.soft(worst.joint, `joint out of range (degrees) at ${worst.jointAt}`).toBeLessThan(0.01)
  expect.soft(worst.floor, `under the floor (m) at ${worst.floorAt}`).toBeLessThan(1e-4)
}

describe('the horde: a change of clip keeps a body a body', () => {
  for (const from of PLAYS)
    for (const to of PLAYS) {
      if (from === to) continue
      it(`${from} > ${to}`, () => {
        const worst = fresh()
        for (const seconds of LEFT_AT[from]) {
          restart()
          // a rise comes after a fall
          lieBefore(from)
          set(from)
          run(seconds, 'before')
          expect(scene.horde.clipOf(0)).toBe(from)
          set(to)
          scene.horde.update(DT, FRAME)
          expect(scene.horde.clipOf(0)).toBe(to)
          run(FADE_FRAMES * DT, `${from} > ${to} after ${seconds} s`, worst)
        }
        judge(worst)
      })
    }

  for (const from of PLAYS)
    it(`${from} > dead`, () => {
      const worst = fresh()
      const { store, entries, horde, skeletons } = scene
      for (const seconds of LEFT_AT[from]) {
        restart()
        lieBefore(from)
        set(from)
        run(seconds, 'before')
        const count = store.n
        for (let i = 0; i < count; i++) entries.push({ id: i + 1, age: 0, sink: 0, data: { x: store.x[i]!, z: store.z[i]!, yaw: 0, height: store.height[i]!, build: 1, missing: 0, color: 0, variant: 0, skin: 0, seed: i + 1, named: 0, identity: store.identity[i]!, side: store.fallSide[i]!, balance: store.balance[i]!, balanceSeconds: store.balance[i] === BALANCE.STANDING ? 0 : seconds } })
        store.n = 0
        for (let f = 0; f < FADE_FRAMES; f++) {
          horde.update(DT, FRAME)
          for (let i = 0; i < count; i++) {
            measure(skeletons[Math.floor(i / AGENTS)]!, horde.corpsePoseOf(i + 1)!, `${from} > dead after ${seconds} s frame ${f} body ${i}`, worst)
            entries[i]!.age += DT
          }
        }
      }
      judge(worst)
    })

  // rounds of a rifle on every part, from every side, one after the other: the jerk at its limit, over every clip
  for (const play of PLAYS)
    it(`${play}, under automatic fire`, () => {
      const worst = fresh()
      const { store, horde, skeletons } = scene
      restart()
      lieBefore(play)
      set(play)
      run(0.6, 'before')
      const size = pure.FLINCH_SIZE
      for (let f = 0; f < 90; f++) {
        for (let i = 0; i < store.n; i++) {
          // one part at a time, the same way four times: a burst
          const burst = Math.floor(f / 24) + i
          const way = (burst * 137.5) / DEGREES
          if (f % 6 === 0) {
            pure.settleFlinch(store.flinch, i * size, hitSecondsOf(store, i), store.flinch, i * size)
            pure.hitFlinch(store.flinch, i * size, { region: (burst % 6) as 0 | 1 | 2 | 3 | 4 | 5, x: Math.sin(way), z: Math.cos(way), twist: burst % 2 ? 1 : -1, side: burst % 2 ? 1 : -1, share: 1 })
            store.hitLeft[i] = pure.FLINCH_SECONDS
          } else store.hitLeft[i]! -= DT
        }
        horde.update(DT, FRAME)
        for (let i = 0; i < store.n; i++) measure(skeletons[Math.floor(i / AGENTS)]!, horde.poseOf(i)!, `${play} under fire frame ${f} agent ${i}`, worst)
      }
      for (let i = 0; i < store.n; i++) store.hitLeft[i] = 0
      store.flinch.fill(0)
      judge(worst)
    })
})
