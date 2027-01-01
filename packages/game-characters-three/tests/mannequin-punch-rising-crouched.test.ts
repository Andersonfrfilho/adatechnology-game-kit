import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { expect, it } from 'vitest'

import { openPunchBench } from './helpers/punch-bench'

/**
 * With somebody in reach the punch always lands (owner), thrown crouched too, at a body on its way up from the floor and a little to the side (`mannequin-punch-rising.test.ts` throws them standing, straight
 * ahead): the crouched punch went to where the body was at the press, its legs the crouch's, and stopped short of where the body was by the contact.
 */
const ON_SKIN = 0.02
const AWAY = 0.82
const EYE = 1.6
const CROUCHED_EYE = 1.1
/** How far round the body the player stands, degrees. */
const ROUNDS = [28, -28] as const
/** How much of the rise is over at the press: just off the floor, and half up. */
const SHARES = [0.1, 0.55] as const
const LOOKS = { head: 'head', chest: 'thoracic' } as const
let opened: ReturnType<typeof openPunchBench> | null = null

it.each([
  ['average_f', 'jab'],
  ['average_f', 'punch_right'],
  ['average_f', 'uppercut'],
  ['elder_m', 'punch_right'],
] as const)('%s, %s: crouched, lands on a body getting up beside the line', async (id, strike) => {
  const { play, room, frames, avatar, rested, bodyOf, punch, marked } = await (opened ??= openPunchBench())
  room.setAvatarState({ crouch: false })
  expect(play.cast(id, 'untrained')).toBe(true)
  play.setKickRoll(() => 0.99)
  const { skeleton } = play.npcOf(id)!
  const node = (name: string): THREE.Vector3 => room.scene.getObjectByName(`play-${id}`)!.getObjectByName(name)!.getWorldPosition(new THREE.Vector3())
  const phase = () => play.npcOf(id)!.kick.down
  const face = (): void => {
    const { x, z, yaw } = bodyOf(id)
    room.look([x + Math.sin(yaw) * 0.8, EYE, z + Math.cos(yaw) * 0.8], [x, 0.3, z])
  }
  // the clips it goes back down by, solved once the player squares up to it
  for (let i = 0; i < 60 && !play.npcOf(id)!.kick.fallReady; i++) {
    face()
    play.shove({ impulse: 1 })
    frames(60)
    await play.ready()
  }
  const wrong: string[] = []
  const said: string[] = []
  for (const look of ['head', 'chest'] as const) for (const round of ROUNDS) for (const share of SHARES) {
    room.setAvatarState({ crouch: false })
    for (let i = 0; i < 400 && phase() !== null; i++) room.update(1 / 20)
    rested(id)
    face()
    const up = play.fallNpc(id, { cause: 'sweep', direction: [0, -1] })
    expect(up).not.toBeNull()
    for (let i = 0; i < 400 && phase() !== 'rise'; i++) room.update(1 / 20)
    const { duration } = pure.ground.groundAnimationsOf(skeleton).find((clip) => clip.id === up)!
    room.setAvatarState({ crouch: true })
    frames(Math.round(duration * share * 60))
    play.fightVitals(id)!.reset()
    play.fightVitals('player')!.reset()
    const chest = node('thoracic')
    const [px, , pz] = room.playerPosition
    const from = new THREE.Vector3(px - chest.x, 0, pz - chest.z).setLength(AWAY).applyAxisAngle(new THREE.Vector3(0, 1, 0), (round * Math.PI) / 180).add(chest)
    const to = node(LOOKS[look])
    room.look([from.x, CROUCHED_EYE, from.z], [to.x, to.y, to.z])
    frames(1)
    expect(avatar().crouched).toBe(true)
    const { health } = play.fightVitals(id)!.state
    const aimed = marked()
    const shot = punch(id, strike)
    const row = `${id} ${strike} ${look}, ${round} degrees round, ${(share * 100).toFixed(0)}% of ${up}: marked ${aimed}, went to ${shot.targets.join()}, ${shot.hit ? 'hit' : 'MISSED'}, fist ${(shot.fist * 100).toFixed(1)} cm, short ${(shot.short * 100).toFixed(1)} cm`
    said.push(row)
    if (!shot.hit || shot.fist > ON_SKIN || play.fightVitals(id)!.state.health >= health) wrong.push(row)
    frames(200, () => avatar().fight.state === 'off')
  }
  console.log(`crouched: ${wrong.length} of ${said.length} off\n${said.join('\n')}`)
  expect(wrong).toEqual([])
}, 600000)
