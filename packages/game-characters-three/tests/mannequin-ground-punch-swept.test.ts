import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { expect, it, vi } from 'vitest'

import { openPunchBench } from './helpers/punch-bench'

// the compiled package seals its exports, which vi.spyOn cannot replace: the same functions, in an object it can
vi.mock('@adatechnology/game-characters', async (original) => {
  const kit = await original<{ skeleton: typeof pure }>()
  return { ...kit, skeleton: { ...kit.skeleton } }
})

/**
 * The page's own cases on the floor (`aceite-golpes.mjs`, 'chao'): someone swept down, the player 0.7 m from the chest on the side it swept him from, looking at his head, his chest and his belly, in the first
 * and in the third person. The mark is on the region looked at, and the closed fist lands on it, the player going round his hips for the head they are in the way of.
 */
const ON_SKIN = 0.02
const EYE = 1.6
const LOOKS = { head: ['head'], chest: ['chest', 'ribsL', 'ribsR'], stomach: ['stomach'] } as const

/** How far to each side of the way it looks the player may go between two walls, metres: less than the way round the hips. */
const BETWEEN_WALLS = 0.15

const sweptPunch = async (ID: string, away: number, camera: 'first' | 'third', walled: boolean, looks: readonly (keyof typeof LOOKS)[]): Promise<void> => {
  const { fallOf } = pure
  const kept = vi.spyOn(pure, 'fallOf').mockImplementation((skeleton, request, seed) => {
    const plan = fallOf(skeleton, request, seed, 'complete')
    return plan && { ...plan, lie: 1e6 }
  })
  const { play, room, host, frames, avatar, bodyOf, standAt, punch, marked } = await openPunchBench({ perTest: true })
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

  const node = (joint: string): THREE.Vector3 => room.scene.getObjectByName(`play-${ID}`)!.getObjectByName(joint)!.getWorldPosition(new THREE.Vector3())
  /** The skin on top of `p`, a point inside the body: what the look meets there first. */
  const top = (p: THREE.Vector3): THREE.Vector3 => {
    room.scene.updateMatrixWorld(true)
    const [hit] = new THREE.Raycaster(p.clone().setY(p.y + 1), new THREE.Vector3(0, -1, 0), 0, 1).intersectObject(room.scene.getObjectByName(`play-${ID}`)!, true)
    return hit ? hit.point.clone() : p
  }
  /** Where each region looked at is now: a punch may shift the body on the floor. */
  const placesOf = () => {
    const trunk = node('neck').sub(node('lumbar')).normalize()
    return {
      head: top(node('head').addScaledVector(node('head').sub(node('neck')).normalize(), 0.05)),
      chest: top(node('shoulderL').lerp(node('shoulderR'), 0.5).addScaledVector(trunk, -0.1)),
      stomach: top(node('lumbar').addScaledVector(trunk, 0.06)),
    }
  }
  const [px, , pz] = room.playerPosition
  const from = new THREE.Vector3()
  const place = (): ReturnType<typeof placesOf> => {
    const at = placesOf()
    from.set(px - at.chest.x, 0, pz - at.chest.z).setLength(away).add(at.chest).setY(EYE)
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
  const wrong: string[] = []
  for (const look of looks) {
    for (const strike of ['jab', 'punch_right']) {
      const first = place()
      room.look([from.x, EYE, from.z], [first.chest.x, EYE, first.chest.z])
      frames(400, () => avatar().fight.state === 'off' && avatar().stooped < 1e-3 && play.npcOf(ID)!.kick.groundKicked === null)
      play.fightVitals(ID)!.reset()
      const at = place()
      lookAt(at[look])
      frames(3)
      const aimed = marked()!
      const pressed = [...room.playerPosition] as const
      const ahead = new THREE.Vector3(at[look].x - pressed[0], 0, at[look].z - pressed[2]).normalize()
      const open = walled ? host.addBlocker!((bx, bz) => Math.abs((bz - pressed[2]) * ahead.x - (bx - pressed[0]) * ahead.z) > BETWEEN_WALLS) : null
      const shot = punch(ID, strike)
      open?.()
      const shown = marked()
      const { groundPunch: taken, punch: lock } = play.fight
      const row = `${camera}, ${strike}, look ${look}: marked ${aimed}, then ${shown}, went to ${shot.targets.join()}, ${shot.hit ? 'hit' : 'missed'}, fist ${(shot.fist * 100).toFixed(1)} cm, short ${(shot.short * 100).toFixed(1)} cm, counted ${taken?.region} ${taken?.damage.toFixed(0)}, reaction ${taken?.reaction ?? '-'}, the player ${Math.hypot(room.playerPosition[0] - pressed[0], room.playerPosition[2] - pressed[2]).toFixed(2)} m on`
      console.log(`swept: ${row}`)
      if (!(LOOKS[look] as readonly string[]).includes(aimed)) wrong.push(`mark: ${row}`)
      if (!shot.hit || shot.fist > ON_SKIN) wrong.push(`off: ${row}`)
      else if (taken?.region !== lock?.region || !(taken!.damage > 0)) wrong.push(`not counted: ${row}`)
      if (shown !== lock?.region) wrong.push(`shown: ${row}`)
      // the region under the aim at the press takes it, not the nearest one the straight step leaves; with a wall where the player would go round, the next one it gets to does
      if (!walled && !(LOOKS[look] as readonly string[]).includes(taken?.region ?? '')) wrong.push(`elsewhere: ${row}`)
    }
  }
  expect(wrong).toEqual([])
}

it.each([['first', false], ['third', false], ['first', true]] as const)('swept down, from 0.7 m in the %s person (between walls: %s): the punch lands on the head, the chest and the belly looked at', (camera, walled) => sweptPunch('elder_m', 0.7, camera, walled, ['head', 'chest', 'stomach']), 600000)

// the hips in the way of the head: from as near as the feet get to 0.9 m of the chest, by the way round them
it.each([['average_f', 0.6], ['average_f', 0.72], ['average_f', 0.8], ['elder_m', 0.6], ['elder_m', 0.8], ['elder_m', 0.9]] as const)('%s swept down, from %f m in the third person: the punch at the head lands on it', (id, away) => sweptPunch(id, away, 'third', false, ['head']), 600000)
// the way round her hips from there is longer than a blow's step, so the punch goes on to the chest
it.fails('known limit: average_f swept down, from 0.9 m in the third person: the punch at the head lands on it', () => sweptPunch('average_f', 0.9, 'third', false, ['head']), 600000)
