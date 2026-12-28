import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { beforeAll, describe, expect, it } from 'vitest'

import { openPunchBench } from './helpers/punch-bench'
import type { Vec } from './helpers/punch-bench'

/**
 * The step of a blow (owner, 2026-12-22: with somebody in reach a blow always lands): a body too far for the arm or the leg is stepped to, the feet on the floor, there by the contact; nothing is
 * walked through, and the player's own keys go first.
 */
const cm = (m: number): string => `${(m * 100).toFixed(1)} cm`
const ON_SKIN = 0.03
const SLIDE = 0.02
/** As in `mannequin-punch-region.test.ts`: how far the closed fist may be from the skin (`fistGap`: at a slant its fingers touch, the middle knuckle still off), and its knuckle from the height of the region marked. */
const FIST_ON_SKIN = 0.02
const ON_REGION = 0.06
const ON_HEAD = 0.13
/** The toes of a foot on the floor are within this of the lowest they were seen (metres). */
const ON_FLOOR = 0.004
/** An old man, a tall one and a woman. */
const BODIES = ['elder_m', 'tall_m', 'average_f'] as const

let bench: Awaited<ReturnType<typeof openPunchBench>>
beforeAll(async () => {
  bench = await openPunchBench()
}, 600000)

const toesNow = (): readonly [Vec, Vec] => {
  const { avatar } = bench
  avatar().root.updateMatrixWorld(true)
  return ['toesL', 'toesR'].map((id) => {
    const at = avatar().mannequin.nodes.get(id)!.getWorldPosition(new THREE.Vector3())
    return [at.x, at.y, at.z] as Vec
  }) as unknown as readonly [Vec, Vec]
}

/** Runs `count` frames (or until `until`) and answers how far each foot slid on the floor, metres. */
const watched = (count: number, dt: number, until?: () => boolean) => {
  const { room } = bench
  const track = [toesNow()]
  const eyes: Vec[] = []
  for (let i = 0; i < count; i++) {
    room.update(dt)
    track.push(toesNow())
    const { x, y, z } = room.camera.position
    eyes.push([x, y, z])
    if (until?.()) break
  }
  const slid = [0, 1].map((foot) => {
    const floor = Math.min(...track.map((at) => at[foot]![1]))
    let sum = 0
    for (let i = 1; i < track.length; i++) {
      const a = track[i - 1]![foot]!, b = track[i]![foot]!
      if (Math.max(a[1], b[1]) < floor + ON_FLOOR) sum += Math.hypot(b[0] - a[0], b[2] - a[2])
    }
    return sum
  })
  return { slid: Math.max(...slid), eyes }
}

type Thrown = { readonly dt?: number; readonly before?: (frame: number) => void }

/** Throws `id` at the body in front and runs to its contact. */
const thrown = (strike: () => boolean, { dt = 1 / 60, before }: Thrown = {}) => {
  const { play, avatar, room } = bench
  const { contacts, hits } = play.fight
  const from = room.playerPosition
  expect(strike()).toBe(true)
  let frame = 0
  const { slid, eyes } = watched(240, dt, () => {
    before?.(frame++)
    return play.fight.contacts > contacts
  })
  expect(play.fight.contacts).toBeGreaterThan(contacts)
  const fist = avatar().fight.fistOf(avatar().fight.strike!)
  const to = room.playerPosition
  return { hit: play.fight.hits > hits, skin: fist ? bench.drawnGap(bench.knuckleOf(fist.hand)) : NaN, slid, eyes, went: Math.hypot(to[0] - from[0], to[2] - from[2]), short: avatar().aimed?.shortBy ?? 0 }
}

const ready = (id: string, away: number, region: 'head' | 'stomach' | 'chest' = 'head'): void => {
  const { rested, standAt, placeOf, frames } = bench
  rested(id)
  standAt(id, away, placeOf(id, region))
  frames(20)
  standAt(id, away, placeOf(id, region))
  frames(2)
}

describe('the step of a punch', () => {
  const cases = [60, 30].flatMap((fps) => (['first', 'third'] as const).flatMap((mode) => BODIES.map((id) => [fps, mode, id] as const)))
  it.each(cases)('lands at 0.7, 1.0 and 1.3 m, the feet on the floor (%i fps, %s person, %s)', (fps, mode, id) => {
    const { room, play } = bench
    const wrong: string[] = []
    try {
      room.setCameraMode(mode)
      expect(play.cast(id, 'untrained')).toBe(true)
      for (const away of [0.7, 1, 1.3]) {
        for (const [strike, region] of [['jab', 'head'], ['punch_right', 'stomach']] as const) {
          ready(id, away, region)
          const shot = thrown(() => play.act(strike), { dt: 1 / fps })
          const what = `${fps} fps, ${mode}, ${id}, ${strike} at the ${region}, ${away} m`
          console.log(`strike step: ${what}: ${shot.hit ? 'hit' : 'missed'}, skin ${cm(shot.skin)}, stepped ${cm(shot.went)}, slid ${cm(shot.slid)}, arm short ${cm(shot.short)}, ${play.fight.punch?.region}`)
          if (!shot.hit) wrong.push(`${what}: missed`)
          else if (shot.skin > ON_SKIN) wrong.push(`${what}: ${cm(shot.skin)} off the skin`)
          if (shot.slid > SLIDE) wrong.push(`${what}: slid ${cm(shot.slid)}`)
        }
      }
    } finally {
      room.setCameraMode('first')
    }
    expect(wrong).toEqual([])
  }, 300000)

  it.each(['first', 'third'] as const)('six punches in a row without walking: six contacts, on a body that gives ground (%s person)', (mode) => {
    const { play, frames, room, bodyOf } = bench
    const wrong: string[] = []
    try {
      room.setCameraMode(mode)
      expect(play.cast('elder_m', 'defensive')).toBe(true)
      ready('elder_m', 0.7)
      // a tap back and forth, as a player's: the view is the body's own eyes again, and goes with the steps
      for (const code of ['KeyS', 'KeyW']) {
        window.dispatchEvent(new KeyboardEvent('keydown', { code }))
        frames(3)
        window.dispatchEvent(new KeyboardEvent('keyup', { code }))
        frames(6)
      }
      for (let k = 0; k < 6; k++) {
        const { x, z } = bodyOf('elder_m'), me = room.playerPosition
        const away = Math.hypot(x - me[0], z - me[2])
        const shot = thrown(() => play.act(['jab', 'punch_right'][k % 2]!))
        console.log(`strike step: ${mode}, ${k + 1} of 6, from ${cm(away)}: ${shot.hit ? 'hit' : 'missed'}, skin ${cm(shot.skin)}, stepped ${cm(shot.went)}, slid ${cm(shot.slid)}, ${play.fight.punch?.region}, the body gave ${cm(Math.hypot(bodyOf('elder_m').x - x, bodyOf('elder_m').z - z))}`)
        if (!shot.hit) wrong.push(`${k + 1}: missed`)
        else if (shot.skin > ON_SKIN) wrong.push(`${k + 1}: ${cm(shot.skin)} off the skin`)
        if (shot.slid > SLIDE) wrong.push(`${k + 1}: slid ${cm(shot.slid)}`)
        frames(45)
      }
    } finally {
      room.setCameraMode('first')
    }
    expect(wrong).toEqual([])
  }, 300000)

  it('a body that backed out of reach is gone after: the punch in the air steps all the way, the next lands', () => {
    const { play, frames, standAt, placeOf } = bench
    expect(play.cast('average_f', 'untrained')).toBe(true)
    ready('average_f', 0.7)
    expect(thrown(() => play.act('jab')).hit).toBe(true)
    // its own steps back over
    frames(90)
    standAt('average_f', 1.7, placeOf('average_f', 'head'))
    frames(1)
    const air = thrown(() => play.act('punch_right'))
    expect(air.hit).toBe(false)
    expect(air.went).toBeGreaterThan(pure.STRIKE_STEP.max - 0.05)
    frames(30)
    const next = thrown(() => play.act('jab'))
    console.log(`strike step: gone after from 1.7 m: ${cm(air.went)} in the air, then ${next.hit ? 'hit' : 'missed'}, skin ${cm(next.skin)}, stepped ${cm(next.went)}`)
    expect(next.hit).toBe(true)
    expect(next.skin).toBeLessThan(ON_SKIN)
  }, 300000)
})

describe('the step of the other blows', () => {
  const cases = (['first', 'third'] as const).flatMap((mode) => BODIES.map((id) => [mode, id] as const))
  it.each(cases)('a kick of each kind, the sweep and the shove land from as far as 1.5 m, on the standing foot (%s person, %s)', (mode, id) => {
    const { play, avatar, frames, room } = bench
    const wrong: string[] = []
    try {
      room.setCameraMode(mode)
      expect(play.cast(id, 'untrained')).toBe(true)
      for (const away of [1, 1.3, 1.5]) {
        for (const blow of ['front', 'round', 'side', 'sweep', 'shove'] as const) {
          // the shove's palms and the sweep's foot go less far than a kick's
          if (away > 1 && (blow === 'shove' || blow === 'sweep')) continue
          frames(900, () => play.npcOf(id)!.kick.down === null && play.npcOf(id)!.kick.kicked === null && play.shovedOf(id) === null)
          ready(id, away, 'stomach')
          const legs = ['toesL', 'toesR', 'ankleL', 'ankleR', 'middleMCPL', 'middleMCPR']
          const before = { kicks: play.fight.kicks.landed, shoves: play.shoves.landed }
          const shot = thrown(() => (blow === 'shove' ? play.shove() : play.kick(blow)))
          const landed = blow === 'shove' ? play.shoves.landed > before.shoves : play.fight.kicks.landed > before.kicks
          const what = `${mode}, ${id}, ${blow}, ${away} m`
          avatar().root.updateMatrixWorld(true)
          const skin = Math.min(...legs.map((name) => bench.drawnGap(avatar().mannequin.nodes.get(name)!.getWorldPosition(new THREE.Vector3()).toArray() as Vec)))
          console.log(`strike step: ${what}: ${landed ? 'landed' : 'missed'}, stepped ${cm(shot.went)}, slid ${cm(shot.slid)}, limb short ${cm(shot.short)}, nearest joint ${cm(skin)} off the skin`)
          if (!landed) wrong.push(`${what}: missed`)
          if (blow !== 'shove' && shot.short > ON_SKIN) wrong.push(`${what}: ${cm(shot.short)} short`)
          if (shot.slid > SLIDE) wrong.push(`${what}: slid ${cm(shot.slid)}`)
          expect(avatar().down).toBe(false)
        }
      }
    } finally {
      room.setCameraMode('first')
    }
    expect(wrong).toEqual([])
  }, 300000)
})

describe('what stops the step', () => {
  it('a body that steps back while the punch comes is followed', () => {
    const { play, bodyOf, frames } = bench
    // an untrained body takes the punch, and backs away from it a moment after
    expect(play.cast('average_f', 'untrained')).toBe(true)
    ready('average_f', 0.8)
    expect(thrown(() => play.act('jab')).hit).toBe(true)
    const { x, z } = bodyOf('average_f')
    const gone = (): number => Math.hypot(bodyOf('average_f').x - x, bodyOf('average_f').z - z)
    frames(180, () => gone() > 0.02)
    const before = gone()
    const shot = thrown(() => play.act('punch_right'))
    const gave = gone() - before
    console.log(`strike step: the body gave ${cm(gave)} during the punch: ${shot.hit ? 'hit' : 'missed'}, skin ${cm(shot.skin)}, stepped ${cm(shot.went)}`)
    expect(gave).toBeGreaterThan(0.05)
    expect(shot.hit).toBe(true)
    expect(shot.skin).toBeLessThan(ON_SKIN)
  }, 300000)

  it('the keys go first: S calls the step off; without it the eye goes smoothly', () => {
    const { play } = bench
    expect(play.cast('average_f', 'untrained')).toBe(true)
    const eyeOf = (away: number) => {
      ready('average_f', away)
      const { eyes, went } = thrown(() => play.act('jab'))
      const speeds = eyes.slice(1).map((eye, i) => Math.hypot(eye[0] - eyes[i]![0], eye[2] - eyes[i]![2]) * 60)
      return { speeds, went, jerk: Math.max(...speeds.slice(1).map((v, i) => Math.abs(v - speeds[i]!))) }
    }
    // the clip leans the head into the punch by itself: the step adds nothing sudden to it (0.9 m: the first one with a step at all, the scripted view of `look` holds the eye without one)
    const least = eyeOf(0.9)
    const { speeds, went, jerk } = eyeOf(1.2)
    expect(went).toBeGreaterThan(least.went + 0.2)
    console.log(`strike step: the eye at ${Math.max(...speeds).toFixed(2)} m/s at most (${Math.max(...least.speeds).toFixed(2)} at 0.9 m), ${jerk.toFixed(2)} m/s (${least.jerk.toFixed(2)}) from a frame to the next`)
    expect(Math.max(...speeds)).toBeLessThan(2.5)
    expect(jerk).toBeLessThan(least.jerk + 0.1)
    ready('average_f', 1.2)
    const from = bench.room.playerPosition
    const body = bench.bodyOf('average_f')
    const far = Math.hypot(body.x - from[0], body.z - from[2])
    try {
      thrown(() => play.act('jab'), { before: (frame) => void (frame === 3 && window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyS' }))) })
    } finally {
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyS' }))
    }
    const now = bench.room.playerPosition
    expect(Math.hypot(body.x - now[0], body.z - now[2])).toBeGreaterThan(far)
  }, 300000)

  it('another body in front takes the next punch at once, though the last one is still the body gone after', () => {
    const { play } = bench
    expect(play.cast('average_f', 'untrained')).toBe(true)
    expect(play.cast('elder_m', 'untrained')).toBe(true)
    ready('elder_m', 0.7)
    ready('average_f', 0.7)
    expect(thrown(() => play.act('jab')).hit).toBe(true)
    expect(play.fight.punch?.body).toBe('average_f')
    bench.frames(20)
    bench.standAt('elder_m', 1, bench.placeOf('elder_m', 'head'))
    bench.frames(1)
    const shot = thrown(() => play.act('punch_right'))
    console.log(`strike step: turned to another: ${play.fight.punch?.body}, ${shot.hit ? 'hit' : 'missed'}, skin ${cm(shot.skin)}`)
    expect(play.fight.punch?.body).toBe('elder_m')
    expect(shot.hit).toBe(true)
    expect(shot.skin).toBeLessThan(ON_SKIN)
  }, 300000)

  // KNOWN LIMIT: 60 degrees at 0.5 m, one of 20 phases of the body's movement: the arm gets to the head and, kept out of the bodies (`createArmClearance`), is drawn 10 cm back from it, the fist 2.4 cm off the skin. The head does not move in that frame: there is nothing to follow (the test after this one)
  // KNOWN LIMIT: 45 degrees at 0.5 m, the view turned at the press or up to 12 frames before: the mark is on the far shoulder and the fist lands at its height on the chest, 21 to 23 cm across from it (4 moments of 7)
  it.each([[45, 0.5], [45, 0.7], [-45, 0.5], [-45, 0.7], [60, 0.5], [60, 0.7]] as const)('in the third person, the view turned %i degrees off a body at %f m, at any moment about the press: the fist still lands on the skin at the height of the mark, or on the guard that stops it', (degrees, away) => {
    const { play, room, frames, standAt, placeOf, rested, bodyOf, avatar } = bench
    const wrong: string[] = []
    try {
      room.setCameraMode('third')
      expect(play.cast('elder_m', 'untrained')).toBe(true)
      // frames from the turn of the view to the press (negative: the punch is already on its way)
      for (const early of [12, 6, 3, 1, 0, -4, -10]) {
        rested('elder_m')
        standAt('elder_m', away, placeOf('elder_m', 'head'))
        frames(20)
        standAt('elder_m', away, placeOf('elder_m', 'head'))
        frames(2)
        const turn = (): void => room.viewControl.turnBy(0, (degrees * Math.PI) / 180)
        if (early >= 0) turn()
        frames(Math.max(0, early))
        const { blocked } = play.fight
        const shot = thrown(() => play.act('punch_right'), { before: (frame) => void (early < 0 && frame === -early && turn()) })
        const { x, z } = bodyOf('elder_m'), { position, rotation } = avatar().root
        const off = Math.atan2(x - position.x, z - position.z) - rotation.y
        const { hand } = avatar().fight.fistOf('punch_right')!
        const { region } = play.fight.punch!
        const knuckle = bench.knuckleOf(hand), at = placeOf('elder_m', region)
        const fist = bench.fistGap(hand), along = Math.abs(knuckle[1] - at[1]), across = Math.hypot(knuckle[0] - at[0], knuckle[2] - at[2])
        const { part, depth } = bench.fistOn('elder_m', hand)
        const answer = play.fight.blocked > blocked ? 'blocked' : play.npcOf('elder_m')!.hurt ? 'hurt' : 'no answer'
        const onMark = region === 'head' ? part === 'head' && along < ON_HEAD : part !== 'head' && along < ON_REGION
        const row = `${away} m, turned ${early} frames before the press: ${shot.hit ? 'hit' : 'missed'}, ${answer}, mark on the ${region}, fist ${cm(fist)} off the skin, nearest the ${part}, ${cm(along)} off the height of the region and ${cm(across)} across, ${cm(depth)} deep, knuckle ${cm(shot.skin)}, the body ${((Math.atan2(Math.sin(off), Math.cos(off)) * 180) / Math.PI).toFixed(0)} deg off`
        console.log(`strike step: view ${degrees} deg off, ${row}`)
        if (!shot.hit || fist > FIST_ON_SKIN || answer === 'no answer' || (answer !== 'blocked' && !onMark)) wrong.push(row)
      }
    } finally {
      room.setCameraMode('first')
    }
    expect(wrong).toEqual([])
  }, 300000)

  // the known limit above, held where it is; a bench of its own: the phase is the same in every run
  it('60 degrees at 0.5 m, over 20 phases of the body: on the skin of the head or on the guard, but for the one known', async () => {
    const { play, room, frames, standAt, placeOf, rested, avatar, fistGap } = await openPunchBench({ perTest: true })
    const gaps: number[] = []
    room.setCameraMode('third')
    expect(play.cast('elder_m', 'untrained')).toBe(true)
    for (let wait = 0; wait < 20; wait++) {
      rested('elder_m')
      frames(wait)
      standAt('elder_m', 0.5, placeOf('elder_m', 'head'))
      frames(20)
      standAt('elder_m', 0.5, placeOf('elder_m', 'head'))
      frames(2)
      room.viewControl.turnBy(0, Math.PI / 3)
      frames(3)
      const { contacts, hits } = play.fight
      expect(play.act('punch_right')).toBe(true)
      frames(240, () => play.fight.contacts > contacts)
      expect(play.fight.hits).toBe(hits + 1)
      gaps.push(fistGap(avatar().fight.fistOf('punch_right')!.hand))
    }
    console.log(`strike step: view 60 deg off, 0.5 m, 20 phases: ${gaps.map(cm).join(', ')}`)
    expect(Math.max(...gaps)).toBeLessThanOrEqual(0.025)
    expect(gaps.filter((gap) => gap > FIST_ON_SKIN).length).toBeLessThanOrEqual(1)
  }, 300000)

  it('nobody in reach: no step, the blow in the air', () => {
    const { play } = bench
    ready('average_f', 1.9)
    const shot = thrown(() => play.act('jab'))
    expect(shot.hit).toBe(false)
    expect(shot.went).toBeLessThan(0.005)
  }, 300000)

  it('a wall between the two: the player stays on its side', () => {
    const { room, host, play, bodyOf } = bench
    ready('average_f', 1.2)
    const me = room.playerPosition, body = bodyOf('average_f')
    // a slab 10 cm thick across the way, in front of the player's disc
    const dx = body.x - me[0], dz = body.z - me[2], far = Math.hypot(dx, dz)
    const stop = host.addBlocker!((x, z, radius) => Math.abs(((x - me[0]) * dx + (z - me[2]) * dz) / far - 0.4) < 0.05 + radius)
    try {
      const shot = thrown(() => play.act('jab'))
      expect(shot.hit).toBe(false)
      expect(shot.went).toBeLessThan(0.06)
    } finally {
      stop()
    }
  }, 300000)

  /** A jab from 1.3 m with a box 18 cm high on the way, `from` to `to` metres ahead of the player: the height of its feet every frame, and how far it went. */
  const overBox = (from: number, to: number) => {
    const { room, host, play, bodyOf, frames } = bench
    expect(play.cast('average_f', 'untrained')).toBe(true)
    ready('average_f', 1.3)
    const me = room.playerPosition, { x, z } = bodyOf('average_f')
    const yaw = Math.atan2(x - me[0], z - me[2]), middle = (from + to) / 2
    const box = { center: [me[0] + Math.sin(yaw) * middle, 0.09, me[2] + Math.cos(yaw) * middle], half: [1, 0.09, (to - from) / 2], rotation: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)] } as const
    const stop = host.addBlocker!(() => false, () => [box])
    try {
      frames(30)
      const heights = [room.playerPosition[1]]
      const shot = thrown(() => play.act('jab'), { before: () => void heights.push(room.playerPosition[1]) })
      frames(60)
      return { shot, heights, after: room.playerPosition[1] }
    } finally {
      stop()
      frames(30)
    }
  }

  it('a step up of 18 cm on the way: the body stops at it and never goes in', () => {
    const { shot, heights } = overBox(0.4, 0.75)
    console.log(`strike step: at a step up: went ${cm(shot.went)}, ${shot.hit ? 'hit' : 'missed'}`)
    expect(shot.went).toBeLessThan(0.4)
    expect(Math.max(...heights)).toBeLessThan(0.02)
  }, 300000)

  it('off a step of 18 cm: the body comes down with no jump, and the punch lands', () => {
    const { shot, heights, after } = overBox(-0.6, 0.2)
    const drop = Math.max(...heights.slice(1).map((height, i) => Math.abs(height - heights[i]!)))
    console.log(`strike step: off a step: went ${cm(shot.went)}, ${shot.hit ? 'hit' : 'missed'}, skin ${cm(shot.skin)}, ${cm(drop)} down in a frame at most`)
    expect(heights[0]).toBeGreaterThan(0.17)
    expect(drop).toBeLessThan(0.03)
    expect(after).toBeLessThan(0.01)
    expect(shot.hit).toBe(true)
  }, 300000)
})

// the last of the file: its fall is compiled off the frame, by the machine's clock, and the phase a later case began with would be another in every run
describe('a body on its way to the floor', () => {
  it('a body that fell is not gone after', async () => {
    const { play, frames, room, bodyOf } = bench
    expect(play.cast('average_f', 'untrained')).toBe(true)
    ready('average_f', 0.7)
    // worn down first, so that the punch knocks it out: it is on its way down well within the time it would be gone after
    const vitals = play.fightVitals('average_f')!
    for (let k = 0; k < 60 && vitals.state.health > 8; k++) vitals.take({ zone: 'thigh', force: 0.5, blocked: false })
    expect(vitals.state.knockedOut).toBe(false)
    expect(thrown(() => play.act('jab')).hit).toBe(true)
    // its fall is compiled off the frame
    for (let i = 0; i < 90 && play.layersOf('average_f')!.down === null; i++) {
      frames(1)
      await new Promise((done) => setTimeout(done, 5))
    }
    expect(play.layersOf('average_f')!.down).not.toBeNull()
    // within what a chased body would be gone after from
    const me = room.playerPosition, { x, z } = bodyOf('average_f')
    const far = Math.hypot(me[0] - x, me[2] - z)
    room.look([x + ((me[0] - x) / far) * 1.4, 1.6, z + ((me[2] - z) / far) * 1.4], [x, 1.4, z])
    frames(1)
    const shot = thrown(() => play.act('jab'))
    console.log(`strike step: at a body on the floor: stepped ${cm(shot.went)}, ${play.fight.punch?.body ?? 'nobody'}, ${play.layersOf('average_f')!.down}`)
    expect(shot.went).toBeLessThan(0.005)
    expect(shot.hit).toBe(false)
  }, 300000)
})
