import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { expect, vi } from 'vitest'

import { createBodyDepth } from './body-depth'
import { openPunchBench } from './punch-bench'

/** The bench of the player's blows at somebody lying: a body swept down that stays down, the player put on any side of it, and how deep its own legs are in it frame by frame. The file mocks `@adatechnology/game-characters` for `fallOf` to be spied on. */

export type LyingLook = 'head' | 'chest' | 'stomach' | 'thigh'
export type LyingSide = 'crown' | 'feet' | 'left' | 'right'
export const LYING_LOOKS: readonly LyingLook[] = ['head', 'chest', 'stomach', 'thigh']
export const LYING_SIDES: readonly LyingSide[] = ['crown', 'feet', 'left', 'right']
export type LegIn = { readonly depth: number; readonly part: string }

const EYE = 1.6
const LEGS = /^(hip|knee|ankle|toes)/
/** The player stands this far from what it looks at, or the first of these its legs are out of the body at, metres. */
const AWAYS = [0.6, 0.7, 0.8, 0.9, 1] as const
const OUT = 0.005

export const openLyingBench = async (id: string, camera: 'first' | 'third') => {
  const { fallOf } = pure
  const kept = vi.spyOn(pure, 'fallOf').mockImplementation((skeleton, request, seed) => {
    const plan = fallOf(skeleton, request, seed, 'complete')
    return plan && { ...plan, lie: 1e6 }
  })
  const bench = await openPunchBench({ perTest: true })
  const { play, room, host, frames, avatar, bodyOf, standAt } = bench
  const depthOf = createBodyDepth(bench, { only: LEGS, shortest: true })
  expect(play.cast(id, 'untrained')).toBe(true)
  const { x, z } = bodyOf(id)
  standAt(id, 0.8, [x, 0.3, z])
  for (let i = 0; i < 60 && !play.npcOf(id)!.kick.fallReady; i++) {
    frames(5)
    await play.ready()
  }
  play.setKickRoll(() => 0.99)
  expect(play.kick('sweep')).toBe(true)
  for (let i = 0; i < 600 && play.npcOf(id)!.kick.down !== 'lie'; i++) {
    frames(1)
    if (play.npcOf(id)!.kick.down === null) await play.ready()
  }
  expect(play.npcOf(id)!.kick.down).toBe('lie')
  frames(60)
  kept.mockRestore()
  room.setCameraMode(camera)

  const body = room.scene.getObjectByName(`play-${id}`)!
  const node = (joint: string): THREE.Vector3 => body.getObjectByName(joint)!.getWorldPosition(new THREE.Vector3())
  /** The skin on top of `p`, a point inside the body: what the look meets there first. */
  const top = (p: THREE.Vector3): THREE.Vector3 => {
    room.scene.updateMatrixWorld(true)
    const [hit] = new THREE.Raycaster(p.clone().setY(p.y + 1), new THREE.Vector3(0, -1, 0), 0, 1).intersectObject(body, true)
    return hit ? hit.point.clone() : p
  }
  const pointOf = (look: LyingLook): THREE.Vector3 => {
    const trunk = node('neck').sub(node('lumbar')).normalize()
    if (look === 'head') return top(node('head').addScaledVector(node('head').sub(node('neck')).normalize(), 0.05))
    if (look === 'chest') return top(node('shoulderL').lerp(node('shoulderR'), 0.5).addScaledVector(trunk, -0.1))
    if (look === 'stomach') return top(node('lumbar').addScaledVector(trunk, 0.06))
    return top(node('hipL').lerp(node('kneeL'), 0.6))
  }
  const from = new THREE.Vector3()
  /** The view turned to `p`: in the third person, until the line the blows read off the crosshair (`aimLookOf`) passes through it. */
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
  /** The deepest point of the player's hips, legs and feet as drawn in the body now. */
  const legsIn = (): LegIn =>
    Object.entries(depthOf(id).parts).reduce<LegIn>((deepest, [part, depth]) => (depth > deepest.depth ? { depth, part } : deepest), { depth: 0, part: '-' })
  /** The player rested on `side` of the body, looking at `look`, its legs out of the body where there is such a place; how deep they are. */
  const settle = (look: LyingLook, side: LyingSide): LegIn => {
    const away = new THREE.Vector3()
    const put = (far: number): void => {
      const at = pointOf(look)
      const long = node('neck').sub(node('pelvis')).setY(0).normalize()
      const left = node('hipL').sub(node('hipR')).setY(0).normalize()
      away.copy(side === 'crown' || side === 'feet' ? long : left).multiplyScalar(side === 'crown' || side === 'left' ? 1 : -1)
      from.copy(at).addScaledVector(away, far).setY(EYE)
      room.look([from.x, EYE, from.z], [at.x, EYE, at.z])
    }
    put(3)
    frames(400, () => avatar().fight.state === 'off' && avatar().stooped < 1e-3 && play.npcOf(id)!.kick.groundKicked === null)
    play.fightVitals(id)!.reset()
    let stood: LegIn = { depth: Infinity, part: '-' }
    let best = AWAYS[0] as number
    for (const far of AWAYS) {
      put(far)
      frames(2)
      const now = legsIn()
      if (now.depth < stood.depth - 1e-3) {
        stood = now
        best = far
      }
      if (now.depth < OUT) break
    }
    put(best)
    frames(20)
    lookAt(pointOf(look))
    frames(3)
    return legsIn()
  }
  return { ...bench, legsIn, settle, node }
}
