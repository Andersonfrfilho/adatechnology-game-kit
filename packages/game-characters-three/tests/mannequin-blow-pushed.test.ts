import { beforeAll, describe, expect, it } from 'vitest'

import { fellerOf } from './helpers/felled'
import { openKickBench } from './helpers/kick-bench'
import { openPunchBench } from './helpers/punch-bench'

/**
 * Who sweeps a body is drawn off its place while that body comes down on its legs (`MannequinAvatar.pushed`). Whatever comes next, a punch or a fall of its own, it goes back to its place little by little: kept for the
 * next kick, the hips went there and back in a frame each time.
 */
const ID = 'elder_m'
/** Off its place by at least this, metres, it is a case to look at. */
const OFF = 0.01
/** Back within this long, frames, to within this of it, metres. */
const BACK = 40
const NEAR = 0.001
/** The most the hips may go over the player's place in the frame the punch begins, metres (the place itself steps aside of the body coming down). */
const STEP = 0.004
/** The most the hips or a foot may go in one of the first frames on its feet again, metres. */
const UP_STEP = 0.03

let bench: Awaited<ReturnType<typeof openPunchBench>>
let kicks: ReturnType<typeof openKickBench>
let feller: ReturnType<typeof fellerOf>
beforeAll(async () => {
  bench = await openPunchBench({ falls: true })
  kicks = openKickBench(bench)
  feller = fellerOf(bench, ID)
  await feller.fell()
}, 600000)

const off = (): number => Math.hypot(bench.avatar().pushed.x, bench.avatar().pushed.z)
/** Sweeps the body from `at` metres and runs until the sweep is over. */
const sweepFrom = async (at: number): Promise<void> => {
  const { play, frames, avatar, rested, bodyOf, standAt } = bench
  frames(2500, () => feller.phase() === null && play.playerDown === null && avatar().fight.state === 'off')
  rested(ID)
  await play.ready()
  play.setKickRoll(() => 0.99)
  const { x, z } = bodyOf(ID)
  standAt(ID, at, [x, 0.3, z])
  frames(2)
  expect(play.kick('sweep')).toBe(true)
  frames(120, () => avatar().fight.state !== 'strike')
}
/** The same, until the player is drawn off its place and going back to it by itself no more than it was. */
const sweptFrom = async (at: number): Promise<number> => {
  const { frames } = bench
  await sweepFrom(at)
  frames(60, () => off() > OFF)
  let most = off()
  frames(20, () => {
    const now = off()
    if (now < most) return true
    most = now
    return false
  })
  return off()
}

describe('off its place for the body that came down on its legs', () => {
  it('a punch at once: the hips go back to their place, not there and back in a frame', async () => {
    const { play, frames, avatar } = bench
    const wrong: string[] = []
    let looked = 0
    for (const at of [0.4, 0.5, 0.65, 0.8]) {
      const was = await sweptFrom(at)
      const hips = (): readonly [number, number] => {
        const [x, , z] = kicks.jointAt('pelvis')
        const { position } = avatar().root
        return [x - position.x, z - position.z]
      }
      let before = hips()
      expect(play.act('jab')).toBe(true)
      const went = Array.from({ length: BACK }, () => {
        frames(1)
        const now = hips()
        const step = Math.hypot(now[0] - before[0], now[1] - before[1])
        before = now
        return step
      })
      const row = `swept from ${at} m, ${(was * 100).toFixed(1)} cm off, then a jab: hips ${(went[0]! * 100).toFixed(1)} cm in its first frame and ${(went[1]! * 100).toFixed(1)} in the next, ${(off() * 100).toFixed(1)} cm still kept ${BACK} frames on (${avatar().fight.strike})`
      console.log(`pushed: ${row}`)
      if (was < OFF) continue
      looked++
      if (went[0]! > STEP || off() > NEAR) wrong.push(row)
    }
    expect(wrong).toEqual([])
    expect(looked).toBeGreaterThan(0)
  }, 600000)

  it('knocked down: nothing of it is left for when it is up', async () => {
    const { play, frames } = bench
    let was = 0
    for (const at of [0.5, 0.4, 0.65]) {
      was = await sweptFrom(at)
      if (was > OFF) break
    }
    expect(was).toBeGreaterThan(OFF)
    for (let i = 0; i < 30 && !play.fallPlayer({ cause: 'knockout', direction: [0, -1] }); i++) await play.ready()
    frames(2)
    expect(play.playerDown).toBe('fall')
    console.log(`pushed: ${(was * 100).toFixed(1)} cm off as it is knocked down, ${(off() * 100).toFixed(1)} cm on the floor`)
    expect(off()).toBe(0)
  }, 600000)

  it('knocked down beside a body it punched on the floor: the legs that kept out of that body are where the getting up left them', async () => {
    const { play, frames, avatar, bodyOf, standAt } = bench
    frames(2500, () => play.playerDown === null && avatar().fight.state === 'off')
    // (from here the player is not drawn off its place: waited for, the body would be about to get up as the punch begins)
    await sweepFrom(0.8)
    frames(300, () => feller.phase() === 'lie')
    const { x, z } = bodyOf(ID)
    standAt(ID, 0.5, [x, 0.3, z])
    frames(2)
    expect(play.act('jab')).toBe(true)
    frames(120, () => avatar().fight.state !== 'strike')
    expect(feller.phase()).toBe('lie')
    for (let i = 0; i < 30 && !play.fallPlayer({ cause: 'knockout', direction: [0, -1] }); i++) await play.ready()
    frames(2)
    expect(play.playerDown).toBe('fall')
    const feet = (): readonly (readonly [number, number, number])[] => ['pelvis', 'ankleL', 'ankleR'].map((joint) => kicks.jointAt(joint))
    let before = feet()
    let up = 0, most = 0
    for (let i = 0; i < 2500 && up < 3; i++) {
      frames(1)
      const now = feet()
      if (play.playerDown === null) {
        up++
        most = Math.max(most, ...now.map((at, k) => Math.hypot(...at.map((value, axis) => value - before[k]![axis]!))))
      }
      before = now
    }
    console.log(`pushed: ${(most * 100).toFixed(1)} cm the most the hips or a foot go in a frame as it is up again`)
    expect(up).toBe(3)
    expect(most).toBeLessThan(UP_STEP)
  }, 600000)
})
