import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { beforeAll, describe, expect, it } from 'vitest'

import { createHeadsApart } from './helpers/heads-apart'
import { openPunchBench } from './helpers/punch-bench'

/**
 * A body hit in the belly from half a metre folds over the blow without its head going through the player's (owner, 2026-12-23: "ninguém atravessa ninguém, nada aparece cortado"): the elder's went into
 * the first-person camera and showed its inside. Read on the head as it is drawn, every frame from the blow thrown to the end of the fold, and the body still answers the blow.
 */
const cm = (m: number): string => `${(m * 100).toFixed(1)} cm`
/** The nearest the head may come to the eye: the camera's near plane is at 5 cm. */
const EYE_CLEAR = 0.06
/** The least the trunk turns in the 0.4 s after the contact (degrees; the owner's least for a blow to the body is 8), and the head of a body at rest comes down (metres). */
const TRUNK_TURNS = 15
const HEAD_DOWN = 0.06
/** The most a standing foot slides in that time, and the fastest the hips go (metres, metres a second). */
const FOOT_STILL = 0.03
const HIPS_SPEED = 2.5
const SEEN = 24
const AFTER = 110

let bench: Awaited<ReturnType<typeof openPunchBench>>
let apart: ReturnType<typeof createHeadsApart>
beforeAll(async () => {
  bench = await openPunchBench()
  apart = createHeadsApart(bench)
}, 600000)

describe('a body folding over a blow to the belly from half a metre', () => {
  it.each([
    ['elder_m', 'punch_right'],
    ['elder_m', 'uppercut'],
    ['average_f', 'punch_right'],
    ['average_f', 'uppercut'],
  ] as const)('%s, %s: its head stays off the eye and out of the head of the player, and it still folds', (id, strike) => {
    const { play, frames, placeOf, posedOf, standAt, rested } = bench
    expect(play.cast(id, 'untrained')).toBe(true)
    const { index } = play.npcOf(id)!.skeleton
    const of = (posed: pure.PosedSkeleton, joint: string): THREE.Vector3 => new THREE.Vector3().fromArray(posed.position, index.get(joint)! * 3)
    const turnOf = (posed: pure.PosedSkeleton): THREE.Quaternion => new THREE.Quaternion().fromArray(posed.orientation, index.get('thoracic')! * 4)
    const wrong: string[] = []
    // in the first person, then in the third
    for (const view of ['first', 'third'] as const) {
      if (view === 'third') window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyV' }))
      // at rest, once more at rest (its guard comes up to the second), and with its hands on the place and its head low from the last
      for (const round of ['fresh', 'again', 'wary'] as const) {
        if (round !== 'wary') {
          rested(id)
          frames(60)
        } else frames(20)
        standAt(id, 0.5, placeOf(id, 'stomach'))
        frames(4)
        const { contacts, bodyLanded } = play.fight
        expect(play.act(strike)).toBe(true)
        let eye = Infinity, camera = Infinity, depth = 0, trunk = 0, down = 0, foot = 0, hips = 0
        let start: pure.PosedSkeleton | null = null
        let last = posedOf(id)
        for (let i = 0, since = 0; since < AFTER && i < AFTER * 2; i++) {
          const before = posedOf(id)
          frames(1)
          if (!start && play.fight.contacts > contacts) start = before
          const heads = apart(id)
          eye = Math.min(eye, heads.eye)
          if (view === 'first') camera = Math.min(camera, heads.view)
          depth = Math.max(depth, heads.depth)
          if (!start) continue
          const now = posedOf(id)
          if (since++ < SEEN) {
            trunk = Math.max(trunk, THREE.MathUtils.radToDeg(turnOf(start).angleTo(turnOf(now))))
            down = Math.max(down, of(start, 'head').y - of(now, 'head').y)
            // (a step back lifts them)
            if (!['backing', 'turning', 'stepping'].includes(play.npcOf(id)!.state)) for (const ankle of ['ankleL', 'ankleR']) foot = Math.max(foot, of(now, ankle).setY(0).distanceTo(of(start, ankle).setY(0)))
            hips = Math.max(hips, of(now, 'pelvis').distanceTo(of(since === 1 ? start : last, 'pelvis')) * 60)
          }
          last = now
        }
        const landed = play.fight.bodyLanded > bodyLanded
        const row = `${id} ${strike}, ${view} person, ${round}: ${landed ? 'landed' : 'not landed'}, head ${cm(eye)} from the eye, ${cm(camera)} from the camera, ${cm(depth)} in the player's | trunk ${trunk.toFixed(1)} deg, head down ${cm(down)}, foot ${cm(foot)}, hips ${hips.toFixed(2)} m/s, ${play.npcOf(id)!.state}`
        console.log(`head room: ${row}`)
        if (!landed || eye < EYE_CLEAR || camera < EYE_CLEAR || depth > 0 || trunk < TRUNK_TURNS || (round !== 'wary' && down < HEAD_DOWN) || foot > FOOT_STILL || hips > HIPS_SPEED) wrong.push(row)
      }
      if (view === 'third') window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyV' }))
    }
    expect(wrong).toEqual([])
  }, 600000)
})
