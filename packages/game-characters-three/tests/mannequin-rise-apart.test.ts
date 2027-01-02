/** Every way a body has of getting up, forced one by one (what a fall draws depends on which clips were ready): the player where the hips come fastest keeps off them where they are drawn. */
import { skeleton as pure } from '@adatechnology/game-characters'
import { expect, it } from 'vitest'
import { roomToRiseOf } from '../src/test-area/mannequin-fall-rise'
import type { MannequinPlay } from '../src/test-area/mannequin-play'
import { openPunchBench } from './helpers/punch-bench'

/** The bodies' separation (`SEPARATION` of `mannequin-play.ts`), metres, and the player's walk, m/s. */
const SEPARATION = 0.5
const WALK = 1.3
const key = (type: string, code: string): boolean => window.dispatchEvent(new KeyboardEvent(type, { code }))
/** One bench for the file: each case fells a rested body its own way. */
let opened: ReturnType<typeof openPunchBench> | null = null

/** Every rise a body falls into (`TIRED_RISE_BASES`): the fall that ends in it. */
const RISES = [
  ['knockout_get_up_back', { cause: 'sweep', direction: [0, -1] }],
  ['knockout_get_up_left', { cause: 'sweep', direction: [1, 0] }],
  ['knockout_get_up_right', { cause: 'sweep', direction: [-1, 0] }],
  ['shove_get_up_back', { cause: 'shove', direction: [0, -1], energy: 0.5 }],
  ['shove_get_up_left', { cause: 'shove', direction: [1, 0], energy: 0.5 }],
  ['shove_get_up_right', { cause: 'shove', direction: [-1, 0], energy: 0.5 }],
  ['shove_get_up_forward', { cause: 'shove', direction: [0, 1], energy: 0.5, outcome: 'partial' }],
  ['get_up', { cause: 'shove', direction: [0, 1], energy: 0.5, outcome: 'complete' }],
] as const satisfies readonly (readonly [(typeof pure.ground.TIRED_RISE_BASES)[number], Parameters<MannequinPlay['fallNpc']>[1]])[]
/** The frames a second it is seen at (a page's slow ones too), the form asked, and the clip it gets up with. */
const FORMS = [
  [30, { rise: 'firm' }, /^(?!.*_tired_)/],
  [30, { rise: 'one-leg' }, /_tired_[lr]/],
  [10, { rise: 'one-leg', wobble: true }, /_tired_[lr]_wobble$/],
] as const

/** The way (the body's frame, unit) the hips go fastest in the rise `up`, that speed, and the second they get going to it (over a slow walk). */
const fastestOf = (skeleton: pure.Skeleton, up: string): { readonly way: readonly [number, number]; readonly speed: number; readonly from: number } => {
  const animation = pure.ground.groundAnimationsOf(skeleton).find((entry) => entry.id === up)!
  const motion = pure.createRiseMotion(skeleton, pure.compileSequence(skeleton, animation), animation)
  const { volume } = pure.ground.groundOf(skeleton)
  const pose = pure.createPose(skeleton)
  const posed = pure.createPosedSkeleton(skeleton)
  const pelvis = skeleton.index.get('pelvis')! * 3
  let last: readonly [number, number] | null = null
  let best = { way: [0, 1] as readonly [number, number], speed: 0, from: 0 }
  let going = 0
  for (let t = 0; t < animation.duration; t += 1 / 60) {
    const at = motion.sample(t, pose)
    pure.poseSkeleton(skeleton, pose, posed, false)
    pure.ground.placeGroundFrame(volume, animation, at, posed)
    const now = [posed.position[pelvis]!, posed.position[pelvis + 2]!] as const
    const [dx, dz] = last ? [now[0] - last[0], now[1] - last[1]] : [0, 0]
    const speed = Math.hypot(dx, dz) * 60
    if (speed < 0.5) going = t
    if (speed > best.speed) best = { way: [(dx * 60) / speed, (dz * 60) / speed], speed, from: going }
    last = now
  }
  return best
}

it('one standing by a body whose hips come at it gives way without a jolt, and ends a frame of them from the separation', () => {
  let distance = SEPARATION + 0.2
  let was = 0
  const closing = 1.65 / 60
  for (let i = 0; i < 30; i++) {
    distance -= closing
    const step = roomToRiseOf({ distance, separation: SEPARATION, closing, dt: 1 / 60 })
    distance += step
    expect(distance).toBeGreaterThan(SEPARATION - 1e-9)
    expect(Math.abs(step - was) * 60).toBeLessThan(0.5)
    was = step
  }
  expect(distance).toBeLessThan(SEPARATION + closing + 0.001)
  // over it already, the hips still: a slow walk back; clear of it, nothing
  expect(roomToRiseOf({ distance: 0.3, separation: SEPARATION, closing: 0, dt: 0.1 })).toBeCloseTo(0.08, 9)
  expect(roomToRiseOf({ distance: 0.55, separation: SEPARATION, closing: -0.1, dt: 0.1 })).toBe(0)
})

it('the falls of the cases below end in every rise there is', () => {
  expect(RISES.map(([up]) => up).sort()).toEqual([...pure.ground.TIRED_RISE_BASES].sort())
})

it.each(RISES)('%s, firm, on one leg and wobbling: the player held on W where the hips come fastest keeps off them, whatever the frame rate', async (base, fall) => {
  const { play, room, frames, bodyOf, rested, pelvisDrawn } = await (opened ??= openPunchBench())
  // everybody back where they begin: a body that got up a few times stands by another, and one of them behind the player leaves it nowhere to step back to
  play.exit()
  play.enter()
  frames(40)
  // the quickest to get up of the bodies about (the elder takes half as long again)
  const id = 'average_f'
  expect(play.cast(id, 'untrained')).toBe(true)
  const said: string[] = []
  for (const [fps, asked, clip] of FORMS) {
    rested(id)
    const up = play.fallNpc(id, { ...fall, ...asked })
    expect(up).toMatch(clip)
    expect(up!.startsWith(base), up!).toBe(true)
    const { way, speed, from } = fastestOf(play.npcOf(id)!.skeleton, up!)
    for (let i = 0; i < 400 && play.npcOf(id)!.kick.down !== 'rise'; i++) room.update(1 / 20)
    for (let i = 0; i < Math.floor(from * 20) - 1; i++) room.update(1 / 20)
    const { yaw } = bodyOf(id)
    const [hx, hz] = pelvisDrawn(id)
    const eye = room.playerPosition[1]
    room.look([hx + (way[0] * Math.cos(yaw) + way[1] * Math.sin(yaw)) * SEPARATION, eye, hz + (-way[0] * Math.sin(yaw) + way[1] * Math.cos(yaw)) * SEPARATION], [hx, eye - 0.3, hz])
    key('keydown', 'KeyW')
    let least = Infinity
    let fastest = 0
    let slid = 0
    let after = 0
    for (let i = 0; i < fps * 12 && after < fps / 2; i++) {
      const [px, py, pz] = room.playerPosition
      const [bx, bz] = pelvisDrawn(id)
      if (i % 6 === 0) room.look([px, py, pz], [bx, py - 0.3, bz])
      const rising = play.npcOf(id)!.kick.down !== null
      room.update(1 / fps)
      if (play.npcOf(id)!.kick.down === null) after++
      const [x, , z] = room.playerPosition
      const [nx, nz] = pelvisDrawn(id)
      least = Math.min(least, Math.hypot(nx - x, nz - z))
      fastest = Math.max(fastest, Math.hypot(x - px, z - pz) * fps)
      // on its feet: it stands where the getting up left it, not pushed off the player
      if (rising && after === 1) slid = Math.hypot(nx - bx, nz - bz)
    }
    key('keyup', 'KeyW')
    said.push(`${up} ${fps} fps: a bacia vem a ${speed.toFixed(2)} m/s, menor ${least.toFixed(3)} m, jogador ate ${fastest.toFixed(2)} m/s, de pe andou ${slid.toFixed(3)} m`)
    expect.soft(after, said.at(-1)).toBeGreaterThan(0)
    expect.soft(least, said.at(-1)).toBeGreaterThan(SEPARATION - 0.03)
    // it steps back as fast as the hips come, never thrown off
    expect.soft(fastest, said.at(-1)).toBeLessThan(Math.max(speed, WALK) + 0.05)
    expect.soft(slid, said.at(-1)).toBeLessThan(0.03)
  }
  console.log(said.join('\n'))
}, 400000)
