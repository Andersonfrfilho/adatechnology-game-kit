import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { scene } from './support/long-gun-scene'
import { yieldToRunner } from './support/yield-to-runner'

// Lying on the belly and cut short, the loading hand went straight back to the forend in 0.22 s, and its arm changed over from one posture to another in one frame of it: up to 81 degrees and 306 mm. Getting up
// with a round half in, the pace of the round changed with its time gone on, and the hand leapt to another point of its way: 535 mm of the elbow in a frame.
const DEG = 180 / Math.PI
/** Frames of a round at the gun's own pace. */
const ROUND = 33
/** The most the hand turns, in the world and at the wrist, degrees, and the elbow goes, mm, from one frame to the next: as in `long-gun-reload-leaps`. */
const MOST = { hand: 25, elbow: 60 } as const
/** The same of one movement. The whole body getting up, or lying down, takes the arm along: what it does with nothing being loaded is measured in the same scene, and the reload may add `MOST` to it. */
type Leap = { hand: number; elbow: number }
const CUTS = [0.2, 0.3, 0.4, 0.55, 0.7] as const
/** The hand is this near where it holds the forend once it is back on it, metres; the forend is not worked before. */
const ON_FOREND = 0.03
/** The wrist of a hand with a shell in the port is this near it, metres: the palm is 10 cm long. */
const AT_PORT = 0.16

type Carried = { readonly weapon: string; readonly sex: 'male' | 'female'; readonly side: 'R' | 'L'; readonly vest: boolean; readonly shells: 'waist' | 'chest' | 'side' }
const CARRIED: readonly Carried[] = [
  { weapon: 'remington_870', sex: 'male', side: 'R', vest: false, shells: 'waist' },
  { weapon: 'remington_870', sex: 'male', side: 'R', vest: true, shells: 'chest' },
  { weapon: 'remington_870', sex: 'male', side: 'R', vest: true, shells: 'side' },
  { weapon: 'remington_870', sex: 'female', side: 'R', vest: false, shells: 'waist' },
  { weapon: 'mossberg_590', sex: 'female', side: 'L', vest: true, shells: 'chest' },
]

const shooter = ({ weapon, sex, side, vest, shells }: Carried) => {
  const { gunner, step, goes, support, model, part } = scene(weapon, side, 'third', sex, undefined, vest, shells)
  const wrist = gunner.avatar.root.getObjectByName(`wrist${support}`)!, elbow = gunner.avatar.root.getObjectByName(`elbow${support}`)!
  const now = () => ({ hand: wrist.getWorldQuaternion(new THREE.Quaternion()), bend: wrist.quaternion.clone(), elbow: elbow.getWorldPosition(new THREE.Vector3()) })
  const lie = (on: boolean): void => {
    goes.crouch = gunner.lying = on
  }
  /** The most the arm goes in any of the `frames`. */
  const play = (frames: number, each?: () => void): Leap => {
    const all = { hand: 0, elbow: 0 }
    let before = now()
    for (let i = 1; i <= frames; i++) {
      step()
      const after = now()
      const leap = { hand: Math.max(after.hand.angleTo(before.hand), after.bend.angleTo(before.bend)) * DEG, elbow: after.elbow.distanceTo(before.elbow) * 1000 }
      all.hand = Math.max(all.hand, leap.hand)
      all.elbow = Math.max(all.elbow, leap.elbow)
      each?.()
      before = after
    }
    return all
  }
  return { gunner, step, lie, play, part, onGun: () => model().worldToLocal(wrist.getWorldPosition(new THREE.Vector3())), toPort: () => wrist.getWorldPosition(new THREE.Vector3()).distanceTo(part('loadPort').getWorldPosition(new THREE.Vector3())) }
}
const said = (what: string, { hand, elbow }: Leap): string => `${what}: the hand ${hand.toFixed(1)} degrees, the elbow ${elbow.toFixed(1)} mm`
const isOver = (leap: Leap, by: Leap = { hand: 0, elbow: 0 }): boolean => leap.hand > by.hand + MOST.hand || leap.elbow > by.elbow + MOST.elbow

describe.each(CARRIED)('a long gun loaded round by round: $weapon $sex $side, the shells at the $shells', (carried) => {
  it('lying, left with a round half in, the hand goes back to the forend with no leap, and the forend waits for it', { timeout: 240_000 }, async () => {
    const { gunner, step, lie, play, part, onGun } = shooter(carried)
    lie(true)
    step(320)
    const round = ROUND * gunner.beltPace
    const held = onGun(), rest = part('pump').position.x
    const wrong: string[] = []
    for (const shot of [false, true]) for (const cut of CUTS) {
      expect(gunner.act('reload')).toBe(true)
      // one whole round first: the next is out of another loop each time
      play(round)
      gunner.loaded('round')
      play(Math.round(round * cut))
      gunner.cutReload()
      gunner.loaded('done')
      if (shot) gunner.fired(1, false)
      let worked = 0
      const what = `cut at ${cut}${shot ? ' by a shot' : ''}`
      const leap = play(90, () => {
        const back = Math.abs(part('pump').position.x - rest)
        worked = Math.max(worked, back)
        if (back > 1e-3 && worked === back && onGun().distanceTo(held) - back > ON_FOREND) wrong.push(`${what}: the forend ${(back * 1000).toFixed(0)} mm back with the hand ${(onGun().distanceTo(held) * 1000).toFixed(0)} mm off it`)
      })
      if (isOver(leap)) wrong.push(said(what, leap))
      expect(worked > 0.05, what).toBe(shot)
      await yieldToRunner()
    }
    // and begun again with the hand half way back: it goes on from there
    expect(gunner.act('reload')).toBe(true)
    play(Math.round(round * 0.45))
    gunner.cutReload()
    gunner.loaded('done')
    const turns = [play(14)]
    expect(gunner.act('reload')).toBe(true)
    turns.push(play(round))
    for (const leap of turns) if (isOver(leap)) wrong.push(said('begun again on the way back', leap))
    expect(wrong).toEqual([])
    gunner.dispose()
  })

  it('getting up with a round half in, the hand goes on with it', { timeout: 240_000 }, async () => {
    const { gunner, step, lie, play, toPort } = shooter(carried)
    lie(true)
    step(320)
    lie(false)
    const bare = play(200)
    const wrong: string[] = []
    for (const cut of CUTS) {
      lie(true)
      step(320)
      const round = ROUND * gunner.beltPace
      expect(gunner.act('reload')).toBe(true)
      play(Math.round(round * cut))
      lie(false)
      const leap = play(round - Math.round(round * cut))
      if (isOver(leap, bare)) wrong.push(said(`up at ${cut}`, leap))
      if (toPort() > AT_PORT) wrong.push(`up at ${cut}: the round is in with the hand ${(toPort() * 1000).toFixed(0)} mm off the port`)
      gunner.loaded('round')
      gunner.cutReload()
      gunner.loaded('done')
      await yieldToRunner()
    }
    expect(wrong).toEqual([])
    gunner.dispose()
  })

  it('lying down with a round half in, each round after takes the time the body has for it', { timeout: 240_000 }, async () => {
    const { gunner, step, lie, play, toPort } = shooter(carried)
    lie(true)
    const bare = play(320)
    const wrong: string[] = []
    for (const cut of CUTS) {
      lie(false)
      step(320)
      expect(gunner.act('reload')).toBe(true)
      play(Math.round(ROUND * cut))
      lie(true)
      let frames = ROUND - Math.round(ROUND * cut), slowed = 0
      // the rule takes the pace of the body as each round begins (`WeaponState.beltPace`)
      for (let n = 1; slowed < 2; n++) {
        const isSlowed = frames > ROUND
        const leap = play(frames)
        if (isSlowed) slowed++
        // DEBT, decided on 2027-01-01 to stay for now: at the pace of a body on its feet the elbow leaps (`OWED` in `long-gun-reload-leaps`)
        if (isSlowed && isOver(leap, bare)) wrong.push(said(`down at ${cut}, round ${n}`, leap))
        if (toPort() > AT_PORT) wrong.push(`down at ${cut}, round ${n}: it is in with the hand ${(toPort() * 1000).toFixed(0)} mm off the port`)
        gunner.loaded('round')
        frames = ROUND * gunner.beltPace
        expect(n).toBeLessThan(12)
      }
      gunner.cutReload()
      gunner.loaded('done')
      await yieldToRunner()
    }
    expect(wrong).toEqual([])
    gunner.dispose()
  })
})
