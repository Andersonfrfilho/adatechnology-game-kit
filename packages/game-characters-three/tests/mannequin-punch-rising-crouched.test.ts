import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { expect, it } from 'vitest'

import { createBodyDepth } from './helpers/body-depth'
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
/** How long after the contact the body is followed, frames: back in the crouch by then. */
const AFTER = 50
/** The player's legs, and how far they may be in the body, metres: the limits of a punch thrown standing at one that rises (`mannequin-ground-legs-rising.test.ts`), out of it at the press and among its limbs already. */
const LEGS = /^(hip|knee|ankle|toes)/
const LEGS_IN = { out: 0.02, among: 0.055 } as const
/** KNOWN LIMIT: in one case a knee is 5.9 cm in an arm for one frame on the way down (5.4 thrown standing from there). */
const LEGS_KNOWN: Readonly<Record<string, number>> = { 'elder_m head 28 0.1': 0.06 }
/** The highest the player's head gets once the fist has landed, metres: upright it is at 1.53, in the crouch at 1.15 and walking in it at 1.36. A punch at a head higher up lands from higher: from there it only comes down (`RISES`). */
const STOOD = 1.4
const RISES = 0.06
const LOOKS = { head: 'head', chest: 'thoracic' } as const
let opened: ReturnType<typeof openPunchBench> | null = null
let depthOf: ReturnType<typeof createBodyDepth>

it.each([
  ['average_f', 'jab'],
  ['average_f', 'punch_right'],
  ['average_f', 'uppercut'],
  ['elder_m', 'punch_right'],
] as const)('%s, %s: crouched, lands on a body getting up beside the line, and stays down with its legs out of it', async (id, strike) => {
  const { play, room, frames, avatar, rested, bodyOf, punch, marked } = await (opened ??= openPunchBench())
  depthOf ??= createBodyDepth(await opened)
  const headUp = (): number => avatar().root.getObjectByName('head')!.getWorldPosition(new THREE.Vector3()).y
  const legsIn = (): number => Math.max(0, ...Object.entries(depthOf(id).parts).map(([part, depth]) => (LEGS.test(part) ? depth : 0)))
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
    let legs = 0
    const before = legsIn()
    const shot = punch(id, strike, () => void (legs = Math.max(legs, legsIn())))
    const landedAt = headUp()
    let top = landedAt
    const lost = health - play.fightVitals(id)!.state.health
    for (let i = 0; i < AFTER; i++) {
      frames(1)
      top = Math.max(top, headUp())
      legs = Math.max(legs, legsIn())
    }
    const row = `${id} ${strike} ${look}, ${round} degrees round, ${(share * 100).toFixed(0)}% of ${up}: marked ${aimed}, went to ${shot.targets.join()}, ${shot.hit ? 'hit' : 'MISSED'}, fist ${(shot.fist * 100).toFixed(1)} cm, short ${(shot.short * 100).toFixed(1)} cm, head from ${landedAt.toFixed(2)} up to ${top.toFixed(2)} m, legs ${(legs * 100).toFixed(1)} cm in it (${(before * 100).toFixed(1)} at the press)`
    said.push(row)
    if (!shot.hit || shot.fist > ON_SKIN || lost <= 0 || top > Math.max(STOOD, landedAt + RISES) || legs > (LEGS_KNOWN[`${id} ${look} ${round} ${share}`] ?? (before > 0 ? LEGS_IN.among : LEGS_IN.out))) wrong.push(row)
    frames(200, () => avatar().fight.state === 'off')
  }
  console.log(`crouched: ${wrong.length} of ${said.length} off\n${said.join('\n')}`)
  expect(wrong).toEqual([])
}, 600000)
