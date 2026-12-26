import { skeleton as pure } from '@adatechnology/game-characters'
import { beforeAll, describe, expect, it } from 'vitest'

import { openPunchBench } from './helpers/punch-bench'

/**
 * A punch aimed at the hips, a thigh, the knee or a shin takes the player's body down and lands there (owner, 2026-12-22: "eu mirei em baixo e não abaixamos para acertar lá"), and the body comes back to its
 * guard without a jump.
 */
const cm = (m: number): string => `${(m * 100).toFixed(1)} cm`
/** How far the closed fist may be from the skin drawn at the contact (`fistGap`), metres. */
const ON_SKIN = 0.02
/** How much faster than in the same punch thrown standing the pelvis goes on the way down, and how fast at most on the way up, metres a second: faster, the body jumped. */
const FASTER_DOWN = 0.3
const UP_SPEED = 1.6
/** The frame of a punch by which one foot is well on its way, and the most throws standing to have one off the lead foot. */
const STEPPING = 7
const STANDING_THROWS = 12

let bench: Awaited<ReturnType<typeof openPunchBench>>
beforeAll(async () => {
  bench = await openPunchBench()
}, 600000)

/** How deep the player's arm may be in the trunk it strikes from near: at the contact, and in any frame (`mannequin-close-strikes.test.ts`), metres. */
const IN_AT_CONTACT = 0.03
const IN_EVER = 0.06

const LOW = ['pelvis', 'thighL', 'thighR', 'shinL', 'shinR'] as const

describe('a punch aimed low takes the body down', () => {
  it.each(['jab', 'punch_right', 'hook', 'uppercut'] as const)('%s: on the hips, the thighs and the shins, and back to the guard without a jump', (strike) => {
    const { play, frames, avatar, placeOf, standAt, rested, punch } = bench
    const pelvisY = (): number => avatar().drawn.position[avatar().skeleton.index.get('pelvis')! * 3 + 1]!
    const wrong: string[] = []
    const standing = { jab: 0, punch_right: 0, hook: 0, uppercut: 0 }
    const toesZ = (side: 'L' | 'R'): number => avatar().drawn.position[avatar().skeleton.index.get(`toes${side}`)! * 3 + 2]!
    // before anything is held to it, off the lead foot: at rest the feet are level and rounding (1e-14 m) picks the one that steps, and off the rear one the same punch goes down slower (1.7 m/s, not 2.2)
    const beside = 'average_f'
    expect(play.cast(beside, 'untrained')).toBe(true)
    for (const each of new Set([strike, 'punch_right'] as const)) {
      let led = false
      for (let go = 0; go < STANDING_THROWS && !led; go++) {
        rested(beside)
        frames(1 + go * 7)
        standAt(beside, 0.62, placeOf(beside, 'stomach'))
        frames(2)
        const [l, r] = [toesZ('L'), toesZ('R')]
        let last = pelvisY()
        let fastest = 0
        punch(beside, each, (i) => {
          fastest = Math.max(fastest, Math.abs(pelvisY() - last) * 60)
          last = pelvisY()
          if (i === STEPPING) led = Math.abs(toesZ('L') - l) > Math.abs(toesZ('R') - r)
        })
        if (led) standing[each] = fastest
      }
      expect(led, `${each} standing, off the lead foot`).toBe(true)
    }
    for (const id of ['average_f', 'tall_m']) {
      expect(play.cast(id, 'untrained')).toBe(true)
      for (const region of LOW) {
        rested(id)
        standAt(id, 0.68, placeOf(id, region))
        frames(2)
        const up = pelvisY()
        let last = up, fastest = 0, lowest = up
        const track = (): void => {
          const y = pelvisY()
          fastest = Math.max(fastest, Math.abs(y - last) * 60)
          lowest = Math.min(lowest, y)
          last = y
        }
        const shot = punch(id, strike, track)
        const down = fastest
        fastest = 0
        const deep = avatar().stooped
        const leg = play.npcOf(id)!.kick.kicked
        // back to the guard, held a while, then to the rest it was in
        for (let i = 0; i < 600 && avatar().fight.state !== 'off'; i++) {
          frames(1)
          track()
        }
        console.log(`punch stoop: ${strike} at the ${region} of ${id}: ${shot.targets.join()}, ${shot.hit ? 'hit' : 'missed'}, off the drawn skin ${cm(shot.fist)}, short ${cm(shot.short)}, height ${shot.knuckle[1].toFixed(2)}, depth ${deep.toFixed(2)}, pelvis down ${cm(up - lowest)}, down at ${down.toFixed(2)} m/s (standing ${standing[shot.thrown as typeof strike].toFixed(2)}), up at ${fastest.toFixed(2)}, leg ${leg ?? '-'}, thrown ${shot.thrown}, left ${avatar().stooped.toFixed(3)}, ${shot.sounds.join('+')}`)
        if (shot.targets.join() !== `${id}:${region}`) wrong.push(`${id} ${region}: went to ${shot.targets.join()}`)
        if (!shot.hit) wrong.push(`${id} ${region}: missed`)
        if (shot.fist > ON_SKIN) wrong.push(`${id} ${region}: ${cm(shot.fist)} off the skin`)
        if ((leg !== null) !== (region !== 'pelvis')) wrong.push(`${id} ${region}: answered with ${leg ?? 'the trunk'}`)
        if (down > standing[shot.thrown as typeof strike] + FASTER_DOWN) wrong.push(`${id} ${region}: down at ${down.toFixed(2)} m/s`)
        if (fastest > UP_SPEED) wrong.push(`${id} ${region}: up at ${fastest.toFixed(2)} m/s`)
        if (avatar().stooped > 0.001 || Math.abs(pelvisY() - up) > 0.03) wrong.push(`${id} ${region}: not back up`)
      }
    }
    expect(wrong).toEqual([])
  }, 600000)

  it('at a body beside, the player turns to it on the way down and back after it', () => {
    const { play, room, frames, avatar, bodyOf, placeOf, standAt, rested, punch } = bench
    const id = 'average_f'
    expect(play.cast(id, 'untrained')).toBe(true)
    const wrong: string[] = []
    for (const strike of ['jab', 'punch_right', 'hook', 'uppercut'] as const) {
      for (const beside of [-35, 35]) {
        rested(id)
        const to = placeOf(id, 'thighL')
        standAt(id, 0.62, to)
        const { x, z } = bodyOf(id)
        const eye = [room.camera.position.x, 1.6, room.camera.position.z] as const
        // the look goes past the thigh, `beside` degrees to a side of it
        const a = Math.atan2(to[0] - eye[0], to[2] - eye[2]) + (beside * Math.PI) / 180
        const away = Math.hypot(x - eye[0], z - eye[2])
        room.look([...eye], [eye[0] + Math.sin(a) * away, to[1], eye[2] + Math.cos(a) * away])
        frames(2)
        const yaw = avatar().root.rotation.y
        const shot = punch(id, strike)
        const turned = ((avatar().root.rotation.y - yaw) * 180) / Math.PI
        const deep = avatar().stooped
        frames(600, () => avatar().fight.state === 'off')
        const left = ((avatar().root.rotation.y - yaw) * 180) / Math.PI
        console.log(`punch stoop: ${strike} at ${beside} deg beside: ${shot.targets.join()} with ${shot.thrown}, ${shot.hit ? 'hit' : 'missed'}, off the drawn skin ${cm(shot.fist)}, short ${cm(shot.short)}, depth ${deep.toFixed(2)}, turned ${turned.toFixed(0)} deg, left ${left.toFixed(1)} deg`)
        if (!shot.hit) wrong.push(`${strike} ${beside}: missed`)
        if (Math.abs(left) > 0.5) wrong.push(`${strike} ${beside}: stays turned ${left.toFixed(1)}`)
        if (deep > 0 && shot.fist > ON_SKIN) wrong.push(`${strike} ${beside}: ${cm(shot.fist)} off the skin`)
      }
    }
    expect(wrong).toEqual([])
  }, 600000)

  it('from walking, at a child, and one after the other: it lands, and the body is up again at the end', () => {
    const { play, frames, avatar, placeOf, standAt, rested, punch } = bench
    const pelvisY = (): number => avatar().drawn.position[avatar().skeleton.index.get('pelvis')! * 3 + 1]!
    const wrong: string[] = []
    const check = (what: string, shot: ReturnType<typeof punch>): void => {
      console.log(`punch stoop: ${what}: ${shot.targets.join()} with ${shot.thrown}, ${shot.hit ? 'hit' : 'missed'}, off the drawn skin ${cm(shot.fist)}, short ${cm(shot.short)}, depth ${avatar().stooped.toFixed(2)}`)
      if (!shot.hit || shot.fist > ON_SKIN || avatar().stooped < 0.05) wrong.push(what)
    }
    expect(play.cast('average_f', 'untrained')).toBe(true)
    expect(play.cast('child', 'untrained')).toBe(true)
    rested('average_f')
    const thigh = placeOf('average_f', 'thighR')
    standAt('average_f', 0.8, thigh)
    frames(2)
    check('walking in', punch('average_f', 'punch_right', (i) => standAt('average_f', Math.max(0.6, 0.8 - i * 0.015), thigh)))
    rested('child')
    standAt('child', 0.55, placeOf('child', 'thighL'))
    frames(2)
    check('the thigh of the child', punch('child', 'punch_right'))
    rested('average_f')
    standAt('average_f', 0.68, placeOf('average_f', 'thighL'))
    frames(2)
    const up = pelvisY()
    check('the first of two', punch('average_f', 'jab'))
    let last = pelvisY(), fastest = 0
    check('the second of two', punch('average_f', 'punch_right', () => {
      fastest = Math.max(fastest, Math.abs(pelvisY() - last) * 60)
      last = pelvisY()
    }))
    if (fastest > UP_SPEED) wrong.push(`between two: ${fastest.toFixed(2)} m/s`)
    frames(600, () => avatar().fight.state === 'off')
    if (Math.abs(pelvisY() - up) > 0.03) wrong.push('not back up')
    expect(wrong).toEqual([])
  }, 600000)

  it('from half a metre: the body goes down, the fist is on the skin at the contact and no part of the arm goes through', () => {
    const { play, frames, avatar, placeOf, posedOf, bodyOf, standAt, rested, punch } = bench
    const wrong: string[] = []
    /** How deep the player's arms are in the head and trunk of `id` as drawn now, metres. */
    const inside = (id: string): number => {
      const { skeleton, drawn, root } = avatar()
      const other = play.npcOf(id)!.skeleton
      const posed = posedOf(id)
      const shell = pure.interaction.bodyShellOf(other)
      const { capsules } = pure.interaction.bodyShellOf(skeleton)
      const { x, z, yaw } = bodyOf(id)
      const turn = root.rotation.y
      let most = 0
      // the upper arms, the forearms and the hands
      for (let o = 0; o < 6; o++) for (const u of [0.25, 0.5, 0.75, 1]) {
        const [a, b, from, to] = [0, 1, 2, 3].map((k) => capsules[o * 4 + k]!) as [number, number, number, number]
        const [px, py, pz] = [0, 1, 2].map((k) => drawn.position[a * 3 + k]! + (drawn.position[b * 3 + k]! - drawn.position[a * 3 + k]!) * u) as [number, number, number]
        const wx = root.position.x + px * Math.cos(turn) + pz * Math.sin(turn) - x, wz = root.position.z - px * Math.sin(turn) + pz * Math.cos(turn) - z
        most = Math.max(most, pure.interaction.depthIn(shell, posed, wx * Math.cos(yaw) - wz * Math.sin(yaw), root.position.y + py, wx * Math.sin(yaw) + wz * Math.cos(yaw), { torso: true, head: true }, from + (to - from) * u))
      }
      return most
    }
    /** The body all up again, its hands down: `rested` has its reaction over while it still straightens up, a hand before its hips (elder_m: the bone of the arm 2 cm off the line of the aim). */
    const upright = (id: string): boolean => {
      const { index, reference } = play.npcOf(id)!.skeleton
      const { position } = posedOf(id)
      const y = (joint: string): number => position[index.get(joint)! * 3 + 1]!
      return y('pelvis') > reference[index.get('pelvis')! * 3 + 1]! - 0.02 && y('wristL') < y('elbowL') && y('wristR') < y('elbowR')
    }
    for (const id of ['average_f', 'elder_m']) {
      expect(play.cast(id, 'untrained')).toBe(true)
      for (const strike of ['jab', 'punch_right', 'hook', 'uppercut'] as const) for (const region of ['pelvis', 'thighL'] as const) {
        rested(id)
        let waited = 0
        for (; waited < 300 && !upright(id); waited++) frames(1)
        expect(upright(id)).toBe(true)
        standAt(id, 0.5, placeOf(id, region))
        frames(2)
        let ever = 0
        const shot = punch(id, strike, () => (ever = Math.max(ever, inside(id))))
        const contact = inside(id)
        const deep = avatar().stooped
        for (let i = 0; i < 60; i++) {
          frames(1)
          ever = Math.max(ever, inside(id))
        }
        const row = `${strike} at the ${region} of ${id} from 0.5 m: ${shot.targets.join()}, ${shot.hit ? 'hit' : 'missed'}, off the drawn skin ${cm(shot.fist)}, depth ${deep.toFixed(2)}, in the body ${cm(contact)} at the contact, ${cm(ever)} ever, upright ${waited} frames after its reaction`
        console.log(`punch stoop: ${row}`)
        if (!shot.hit || shot.fist > ON_SKIN || deep < 0.05 || contact > IN_AT_CONTACT || ever > IN_EVER) wrong.push(row)
      }
    }
    expect(wrong).toEqual([])
  }, 600000)
})
