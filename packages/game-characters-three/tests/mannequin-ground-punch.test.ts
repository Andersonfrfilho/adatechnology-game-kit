import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'

import { openPunchBench } from './helpers/punch-bench'

// the compiled package seals its exports, which vi.spyOn cannot replace: the same functions, in an object it can
vi.mock('@adatechnology/game-characters', async (original) => {
  const kit = await original<{ skeleton: typeof pure }>()
  return { ...kit, skeleton: { ...kit.skeleton } }
})

/**
 * Punching a body on the floor (owner, 2026-12-23: "com o adversário no chão, o soco vai sempre na virilha"): from beside its head, its trunk and its legs, looking straight ahead or at a region, the player goes
 * down and the closed fist lands on the bare region nearest to the aim, whether the body lies on its back, face down or on its side.
 */
const cm = (m: number): string => `${(m * 100).toFixed(1)} cm`
/** How far the closed fist may be from the skin drawn at the contact (`fistGap`), metres. */
const ON_SKIN = 0.02
/** How far from the place it stands at (the head, the trunk, the legs) the player's feet are, metres. */
const BESIDE = 0.5
/** The same of a player right over the body, and how far a punch may move the body along the floor (its pelvis), metres. */
const CLOSE = 0.3
const STILL = 0.005
const ID = 'average_f'

/** The parts of the body the test tells apart by its own joints, and the regions of each. */
const PARTS = { head: ['head', 'neck'], trunk: ['chest', 'ribsL', 'ribsR', 'stomach', 'pelvis'], armL: ['upperArmL'], armR: ['upperArmR'], legL: ['thighL', 'shinL'], legR: ['thighR', 'shinR'] } as const
type Part = keyof typeof PARTS
const partOf = (region: string): Part => (Object.keys(PARTS) as Part[]).find((part) => (PARTS[part] as readonly string[]).includes(region))!

/** The postures a body is felled into: by a straight or a hook that knocks it out, or shoved from behind onto its belly. */
const POSTURES = { back: 'on its back', prone: 'face down', side: 'on its side' } as const

const lay = async (posture: keyof typeof POSTURES) => {
  // the body lies there for as long as the case takes
  const { fallOf } = pure
  const kept = vi.spyOn(pure, 'fallOf').mockImplementation((skeleton, request, seed) => {
    const plan = fallOf(skeleton, posture === 'prone' ? { ...request, direction: [0, 1] } : request, seed, 'complete')
    return plan && { ...plan, lie: 1e6 }
  })
  const bench = await openPunchBench({ perTest: true })
  const { play, room, frames, rested, standAt, placeOf, punch } = bench
  expect(play.cast(ID, 'untrained')).toBe(true)
  rested(ID)
  if (posture === 'prone') {
    standAt(ID, 0.7, placeOf(ID, 'chest'), 180)
    frames(2)
    expect(play.shove({ impulse: 400 })).toBe(true)
  } else {
    standAt(ID, 0.65, placeOf(ID, 'head'))
    frames(2)
    play.fightVitals(ID)!.state.health = 1
    punch(ID, posture === 'back' ? 'punch_right' : 'hook')
  }
  for (let i = 0; i < 600 && play.npcOf(ID)!.kick.down !== 'lie'; i++) {
    frames(1)
    if (play.npcOf(ID)!.kick.down === null) await play.ready()
  }
  expect(play.npcOf(ID)!.kick.down).toBe('lie')
  frames(60)
  kept.mockRestore()
  const node = (joint: string): THREE.Vector3 => room.scene.getObjectByName(`play-${ID}`)!.getObjectByName(joint)!.getWorldPosition(new THREE.Vector3())
  return { ...bench, node }
}
type Lying = Awaited<ReturnType<typeof lay>>

/** The middle of a region from the joints drawn, and of the parts the segments a fist on them is near. */
const middleOf = ({ node }: Lying, region: string): THREE.Vector3 => {
  const side = region.slice(-1)
  const between = (a: string, b: string, u = 0.5): THREE.Vector3 => node(a).lerp(node(b), u)
  if (region === 'head') return node('head').add(node('eyeL')).add(node('eyeR')).divideScalar(3)
  if (region === 'chest') return between('thoracic', 'neck', 0.4)
  if (region === 'stomach') return between('lumbar', 'thoracic')
  if (region === 'pelvis') return node('pelvis')
  if (region.startsWith('ribs')) return between('thoracic', `shoulder${side}`, 0.6)
  if (region.startsWith('upperArm')) return between(`shoulder${side}`, `elbow${side}`)
  return region.startsWith('thigh') ? between(`hip${side}`, `knee${side}`) : between(`knee${side}`, `ankle${side}`)
}
const LOOKS = ['ahead', 'head', 'chest', 'ribsL', 'ribsR', 'stomach', 'pelvis', 'upperArmL', 'upperArmR', 'thighL', 'thighR', 'shinL', 'shinR'] as const
/** The region of the trunk or limb a look straight ahead comes down on, by where the player stands. */
const AHEAD = { head: ['head'], trunk: ['trunk'], legs: ['legL', 'legR'] } as const
/** The joint that shows each reaction there is, degrees. */
const SHOWS: Readonly<Record<pure.GroundBlowRegion, readonly [string, string]>> = {
  head: ['shoulderL', 'flexion'], ribs: ['kneeL', 'flexion'], hips: ['pelvis', 'twist'], armL: ['elbowL', 'flexion'], armR: ['elbowR', 'flexion'], legL: ['kneeL', 'flexion'], legR: ['kneeR', 'flexion'],
}

describe('a punch at a body on the floor', () => {
  it.each((['back', 'prone', 'side'] as const).flatMap((posture) => ([['head', 1], ['trunk', -1], ['legs', 1]] as const).map(([place, side]) => [posture, place, side] as const)))('%s, by the %s: lands on the bare region nearest to the aim, which takes the damage and shows it', async (posture, place, side) => {
    const body = await lay(posture)
    const { room, frames, avatar, punch, play, node, marked } = body
    console.log(`ground punch: ${posture} (${POSTURES[posture]}): head ${node('head').y.toFixed(2)} m, chest ${node('thoracic').y.toFixed(2)}, pelvis ${node('pelvis').y.toFixed(2)}, eyes over the head ${(node('eyeL').y - node('head').y).toFixed(2)}`)
    const wrong: string[] = []
    const struck = new Set<string>()
    const axis = node('head').sub(node('ankleL').add(node('ankleR')).divideScalar(2)).setY(0).normalize()
    const across = new THREE.Vector3(axis.z, 0, -axis.x)
    const places = { head: middleOf(body, 'head'), trunk: middleOf(body, 'stomach'), legs: node('kneeL').add(node('kneeR')).divideScalar(2) }
    const { skeleton } = play.npcOf(ID)!
    for (const look of LOOKS) {
      const at = places[place]
      const eye = at.clone().addScaledVector(across, side * BESIDE)
      // the last punch and the reaction to it over
      room.look([eye.x, 1.6, eye.z], [at.x, 1.6, at.z])
      frames(400, () => avatar().fight.state === 'off' && avatar().stooped < 1e-3 && play.npcOf(ID)!.kick.groundKicked === null)
      play.fightVitals(ID)!.reset()
      const fresh = play.fightVitals(ID)!.state.health
      const to = look === 'ahead' ? at.clone().setY(1.6) : middleOf(body, look)
      room.look([eye.x, 1.6, eye.z], [to.x, to.y, to.z])
      frames(3)
      const aimed = marked()!
      const shot = punch(ID, 'punch_right')
      const { groundPunch: taken, punch: lock } = play.fight
      const slot = taken ? pure.poseSlot(skeleton, ...SHOWS[taken.reaction]) : -1
      const before = slot < 0 ? 0 : play.shownPoseOf(ID)![slot]!
      frames(5)
      const moved = slot < 0 ? 0 : Math.abs(play.shownPoseOf(ID)![slot]! - before)
      const row = `${posture}, by the ${place}, look ${look}: marked ${aimed}, went to ${shot.targets.join()}, ${shot.hit ? 'hit' : 'missed'}, fist ${cm(shot.fist)}, short ${cm(shot.short)}, depth ${avatar().stooped.toFixed(2)}, counted ${taken?.region} (${taken?.zone}) ${taken?.damage.toFixed(0)}, reaction ${taken?.reaction ?? '-'} ${moved.toFixed(0)} deg`
      console.log(`ground punch: ${row}`)
      if (!shot.hit || shot.fist > ON_SKIN) wrong.push(`off: ${row}`)
      else {
        struck.add(taken!.region)
        if (taken!.region !== lock!.region || !(taken!.damage > 0) || !(play.fightVitals(ID)!.state.health < fresh)) wrong.push(`not counted: ${row}`)
        if (!(moved > 3)) wrong.push(`no reaction: ${row}`)
        if (look === 'ahead' && !(AHEAD[place] as readonly string[]).includes(partOf(taken!.region))) wrong.push(`ahead: ${row}`)
      }
    }
    console.log(`ground punch: ${posture} struck ${[...struck].sort().join()}`)
    // never always the same place
    expect(new Set([...struck].map(partOf)).size).toBeGreaterThan(2)
    expect(wrong).toEqual([])
  }, 600000)

  it.each(['back', 'prone', 'side'] as const)('%s: the body answers where it lies, hit from beside its own place on the floor, awake or out cold', async (posture) => {
    const body = await lay(posture)
    const { room, frames, avatar, punch, play, node, bodyOf } = body
    const { skeleton } = play.npcOf(ID)!
    const axis = node('head').sub(node('ankleL').add(node('ankleR')).divideScalar(2)).setY(0).normalize()
    const across = new THREE.Vector3(axis.z, 0, -axis.x)
    const wrong: string[] = []
    for (const [look, out] of [['stomach', false], ['pelvis', false], ['upperArmL', false], ['upperArmR', false], ['thighL', false], ['thighR', true]] as const) {
      const to = middleOf(body, look)
      const { x, z } = bodyOf(ID)
      // an arm from its own side; the rest on the side of the body where the room keeps its place, near enough to it to be in the way of somebody standing there
      const side = Math.sign((x - to.x) * across.x + (z - to.z) * across.z) || 1
      const arm = look.startsWith('upperArm')
      const own = Math.sign(to.clone().sub(node('thoracic')).dot(across))
      const eye = to.clone().addScaledVector(across, arm ? own * BESIDE : side * CLOSE)
      room.look([eye.x, 1.6, eye.z], [to.x, 1.6, to.z])
      frames(400, () => avatar().fight.state === 'off' && avatar().stooped < 1e-3 && play.npcOf(ID)!.kick.groundKicked === null)
      const vitals = play.fightVitals(ID)!
      vitals.reset()
      if (out) vitals.state.knockedOut = true
      room.look([eye.x, 1.6, eye.z], [to.x, to.y, to.z])
      frames(3)
      const from = node('pelvis')
      const shot = punch(ID, 'punch_right')
      const taken = play.fight.groundPunch!
      const slot = pure.poseSlot(skeleton, ...SHOWS[taken.reaction])
      const before = play.shownPoseOf(ID)![slot]!
      let slid = 0
      let moved = 0
      frames(66, () => {
        const at = node('pelvis')
        slid = Math.max(slid, Math.hypot(at.x - from.x, at.z - from.z))
        moved = Math.max(moved, Math.abs(play.shownPoseOf(ID)![slot]! - before))
        return false
      })
      const row = `${posture}, look ${look}${out ? ', out cold' : ''}: ${shot.hit ? 'hit' : 'missed'} ${taken.region}, ${taken.damage.toFixed(0)}, reaction ${taken.reaction} ${moved.toFixed(0)} deg, the player ${cm(Math.hypot(eye.x - x, eye.z - z))} from its place, the body slid ${cm(slid)}`
      console.log(`ground punch: ${row}`)
      if (!shot.hit || taken.damage > 0 === out || !(moved > 3) || slid > STILL) wrong.push(row)
    }
    expect(wrong).toEqual([])
  }, 600000)
})
