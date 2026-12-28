import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { expect, it, vi } from 'vitest'

import { createBodyDepth } from './helpers/body-depth'
import { openPunchBench } from './helpers/punch-bench'

// the compiled package seals its exports, which vi.spyOn cannot replace: the same functions, in an object it can
vi.mock('@adatechnology/game-characters', async (original) => {
  const kit = await original<{ skeleton: typeof pure }>()
  return { ...kit, skeleton: { ...kit.skeleton } }
})

/**
 * Nothing goes through a body (owner): the player's hips, legs and feet as drawn stay out of who lies on the floor on the way to the punch, as it lands and as the body comes up, from half a metre to one metre of the
 * chest. A player that begins over the body only comes out of it.
 */
const IN_BODY = 0.02
const ON_SKIN = 0.02
const EYE = 1.6
/** The region looked at itself, and no other (the look at the legs is at the left thigh): a punch that gets there now is no worse than one that took the next to it. */
const AIMED = { head: /^head$/, trunk: /^chest$/, legs: /^thighL$/ } as const
const LEGS = /^(hip|knee|ankle|toes)/
type Look = 'head' | 'trunk' | 'legs'
/** The region each punch lands on, by distance, look and punch: the ones of before the legs were kept out, or, of average_f, the ones marked on the screen that the place beside her gets to (before, the fist took the one next to the mark or one farther from the aim). The file runs whole: a punch leaves the body lying a little moved for the next. */
const REGIONS = {
  'average_f first': 'head head chest chest thighR thighR head head chest chest thighR thighR head head chest chest pelvis pelvis head head chest chest pelvis pelvis chest chest chest chest pelvis pelvis chest chest chest chest pelvis pelvis',
  'average_f third': 'head head chest chest pelvis pelvis head head chest chest pelvis pelvis head head chest chest pelvis pelvis head head chest chest pelvis pelvis chest chest chest chest pelvis pelvis chest chest chest chest pelvis pelvis',
  'elder_m first': 'head head chest chest shinL shinL head head chest chest shinL shinL head head chest chest stomach shinL head head chest chest pelvis pelvis head head chest chest pelvis pelvis pelvis chest chest chest pelvis pelvis',
  'elder_m third': 'head head chest chest shinL shinL head head chest chest shinL shinL head head chest chest stomach shinL head head chest chest pelvis pelvis head head chest chest pelvis pelvis pelvis chest chest chest pelvis pelvis',
} as const
/**
 * DEBT, which only goes down: of the 36 punches of each, how many still have the legs more than `IN_BODY` in the body, and the deepest, metres. Before the legs were kept out it was all 36, up to 15.8 cm.
 */
const OPEN = {
  'average_f first': { count: 31, worst: 0.13 },
  'average_f third': { count: 23, worst: 0.079 },
  'elder_m first': { count: 21, worst: 0.119 },
  'elder_m third': { count: 22, worst: 0.114 },
} as const

/** DEBT, which only goes down: the punches that land on another region than the one marked on the screen. */
const OFF_MARK: ReadonlySet<string> = new Set([
  'average_f first 1.00 head jab',
  'average_f first 1.00 head punch_right',
  'average_f third 1.00 head jab',
  'average_f third 1.00 head punch_right',
])

const legsKeptOut = async (ID: string, camera: 'first' | 'third', aways: readonly number[], looks: readonly Look[]): Promise<void> => {
  const { fallOf } = pure
  const kept = vi.spyOn(pure, 'fallOf').mockImplementation((skeleton, request, seed) => {
    const plan = fallOf(skeleton, request, seed, 'complete')
    return plan && { ...plan, lie: 1e6 }
  })
  const bench = await openPunchBench({ perTest: true })
  const { play, room, host, frames, avatar, bodyOf, standAt, punch } = bench
  const depthOf = createBodyDepth(bench)
  expect(play.cast(ID, 'untrained')).toBe(true)
  const { x, z } = bodyOf(ID)
  standAt(ID, 0.8, [x, 0.3, z])
  for (let i = 0; i < 60 && !play.npcOf(ID)!.kick.fallReady; i++) {
    frames(5)
    await play.ready()
  }
  play.setKickRoll(() => 0.99)
  expect(play.kick('sweep')).toBe(true)
  for (let i = 0; i < 600 && play.npcOf(ID)!.kick.down !== 'lie'; i++) {
    frames(1)
    if (play.npcOf(ID)!.kick.down === null) await play.ready()
  }
  expect(play.npcOf(ID)!.kick.down).toBe('lie')
  frames(60)
  kept.mockRestore()
  room.setCameraMode(camera)

  const body = room.scene.getObjectByName(`play-${ID}`)!
  const node = (joint: string): THREE.Vector3 => body.getObjectByName(joint)!.getWorldPosition(new THREE.Vector3())
  /** The skin on top of `p`, a point inside the body: what the look meets there first. */
  const top = (p: THREE.Vector3): THREE.Vector3 => {
    room.scene.updateMatrixWorld(true)
    const [hit] = new THREE.Raycaster(p.clone().setY(p.y + 1), new THREE.Vector3(0, -1, 0), 0, 1).intersectObject(body, true)
    return hit ? hit.point.clone() : p
  }
  const placesOf = (): Record<Look, THREE.Vector3> => {
    const trunk = node('neck').sub(node('lumbar')).normalize()
    return {
      head: top(node('head').addScaledVector(node('head').sub(node('neck')).normalize(), 0.05)),
      trunk: top(node('shoulderL').lerp(node('shoulderR'), 0.5).addScaledVector(trunk, -0.1)),
      legs: top(node('hipL').lerp(node('kneeL'), 0.6)),
    }
  }
  const [px, , pz] = room.playerPosition
  const from = new THREE.Vector3()
  const place = (away: number): ReturnType<typeof placesOf> => {
    const at = placesOf()
    from.set(px - at.trunk.x, 0, pz - at.trunk.z).setLength(away).add(at.trunk).setY(EYE)
    return at
  }
  /** The view turned to `p`: in the third person, until the line the punch reads off the crosshair (`aimLookOf`) passes through it. */
  const lookAt = (p: THREE.Vector3): void => {
    const far = Math.hypot(p.x - from.x, p.z - from.z)
    const front = new THREE.Vector3(p.x - from.x, 0, p.z - from.z).divideScalar(far)
    const pitched = (pitch: number): void => {
      const to = from.clone().addScaledVector(front, Math.cos(pitch))
      room.look([from.x, from.y, from.z], [to.x, from.y + Math.sin(pitch), to.z])
      frames(1)
    }
    let pitch = Math.atan2(p.y - EYE, far)
    pitched(pitch)
    for (let i = 0; i < 12 && camera === 'third'; i++) {
      const [tx, ty, tz] = host.aimTarget!()!
      const ahead = (tx - from.x) * front.x + (tz - from.z) * front.z
      pitch = Math.max(-1.35, pitch + Math.atan2(p.y - EYE, far) - Math.atan2(ty - EYE, ahead))
      pitched(pitch)
    }
  }
  const legsIn = (): { depth: number; part: string } =>
    Object.entries(depthOf(ID).parts).reduce((deepest, [part, depth]) => (LEGS.test(part) && depth > deepest.depth ? { depth, part } : deepest), { depth: 0, part: '-' })

  const wrong: string[] = []
  const through: string[] = []
  const key = `${ID} ${camera}` as keyof typeof REGIONS
  const before = REGIONS[key].split(' ')
  let thrown = 0
  let worst = 0
  for (const away of aways) for (const look of looks) for (const strike of ['jab', 'punch_right']) {
    const first = place(away)
    room.look([from.x, EYE, from.z], [first.trunk.x, EYE, first.trunk.z])
    frames(400, () => avatar().fight.state === 'off' && avatar().stooped < 1e-3 && play.npcOf(ID)!.kick.groundKicked === null)
    play.fightVitals(ID)!.reset()
    const at = place(away)
    lookAt(at[look])
    frames(3)
    const marked = bench.marked()
    const pressed = [...room.playerPosition] as const
    const start = legsIn()
    let deepest = { ...start, frame: -1 }, frame = 0
    const measure = (): void => {
      const now = legsIn()
      if (now.depth > deepest.depth) deepest = { ...now, frame }
      frame++
    }
    const shot = punch(ID, strike, measure)
    const contact = frame
    const { groundPunch: taken } = play.fight
    // and the body on its way up
    for (let i = 0; i < 60; i++) {
      frames(1)
      measure()
    }
    const name = `${ID} ${camera} ${away.toFixed(2)} ${look} ${strike}`
    const row = `${name}: ${shot.hit ? 'hit' : 'MISSED'} ${taken?.region} (marked ${marked}), fist ${(shot.fist * 100).toFixed(1)}, start ${(start.depth * 100).toFixed(1)} (${start.part}), deepest ${(deepest.depth * 100).toFixed(1)} (${deepest.part}) at ${deepest.frame}/${contact}, went ${Math.hypot(room.playerPosition[0] - pressed[0], room.playerPosition[2] - pressed[2]).toFixed(2)}`
    console.log(`legs: ${row}`)
    if (!shot.hit || shot.fist > ON_SKIN || (taken?.region !== before[thrown] && !AIMED[look].test(taken?.region ?? ''))) wrong.push(row)
    // on the region marked; one listed that is back on it comes off the list
    if ((taken?.region === marked) === OFF_MARK.has(name)) wrong.push(`${OFF_MARK.has(name) ? 'back on the mark' : 'off the mark'}: ${row}`)
    thrown++
    if (deepest.depth > Math.max(IN_BODY, start.depth + 1e-3)) {
      through.push(row)
      worst = Math.max(worst, deepest.depth)
    }
  }
  // every punch still lands, and on the region it landed on before the legs were kept out
  expect(wrong).toEqual([])
  // the punches whose legs are still in the body, and the deepest of them: they only go down
  expect(through.length, through.join('\n')).toBeLessThanOrEqual(OPEN[key].count)
  expect(worst).toBeLessThanOrEqual(OPEN[key].worst)
}

const AWAYS = [0.5, 0.6, 0.7, 0.8, 0.9, 1]
const LOOKED: readonly Look[] = ['head', 'trunk', 'legs']
it.each([['elder_m', 'third'], ['elder_m', 'first'], ['average_f', 'third'], ['average_f', 'first']] as const)('%s swept down, in the %s person: the legs stay out of the body', (id, camera) => legsKeptOut(id, camera, AWAYS, LOOKED), 600000)
