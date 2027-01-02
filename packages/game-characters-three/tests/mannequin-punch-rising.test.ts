import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { expect, it } from 'vitest'

import { openPunchBench } from './helpers/punch-bench'

/**
 * With somebody in reach the punch always lands (owner), all the way of a rise: the body moves from the press to the contact, so the fist goes to what it finds there then. Swept through the rise in small steps,
 * looking at the head, the chest and the belly, by the lead hand and by the blow from under. A case takes every fourth step of the rise and the next case the steps beside them; `RISING_AT=0.04,0.08,...` sweeps
 * the shares it names in every case.
 */
const ON_SKIN = 0.02
const AWAY = 0.7
const EYE = 1.6
const FIRST = 0.04
const LAST = 0.8
const STEP = 0.04
const EVERY = 4
const STEPS = Array.from({ length: Math.round((LAST - FIRST) / STEP) + 1 }, (_, i) => FIRST + i * STEP)
const sharesOf = (first: number): readonly number[] => process.env['RISING_AT']?.split(',').map(Number) ?? STEPS.filter((_, i) => i % EVERY === first % EVERY)
const LOOKS = { head: 'head', chest: 'thoracic', stomach: 'lumbar' } as const
type Look = keyof typeof LOOKS
let opened: ReturnType<typeof openPunchBench> | null = null
/** Where the player stood as the bodies were first set in their row, and the way it looked. */
let home: { readonly eye: readonly [number, number, number]; readonly ahead: readonly [number, number, number] } | null = null

it.each((['elder_m', 'average_f'] as const).flatMap((id) => (Object.keys(LOOKS) as Look[]).flatMap((look) => (['jab', 'uppercut'] as const).map((strike) => [id, strike, look] as const))).map(([id, strike, look], n) => [id, strike, look, sharesOf(n + Math.floor(n / EVERY))] as const))('%s getting up: the %s at the %s lands at every instant', async (id, strike, look, shares) => {
  const { play, room, frames, avatar, rested, bodyOf, punch, marked, fistOn } = await (opened ??= openPunchBench())
  const ahead = room.camera.getWorldDirection(new THREE.Vector3())
  const [hx, , hz] = room.playerPosition
  home ??= { eye: [hx, EYE, hz], ahead: [hx + ahead.x, EYE, hz + ahead.z] }
  // every case from the row as it is first set, two metres between one and the next: swept case after case the body ended up against its neighbour, and the mark and the blow were the neighbour's, half a metre from the player
  play.exit()
  room.look([...home.eye], [...home.ahead])
  play.enter()
  frames(40)
  const set = play.ready()
  frames(1)
  await set
  expect(play.cast(id, 'untrained')).toBe(true)
  // nobody about shoves the player back: down, it lies there for the rest of the file
  play.setKickRoll(() => 0.99)
  const { skeleton } = play.npcOf(id)!
  const node = (name: string): THREE.Vector3 => room.scene.getObjectByName(`play-${id}`)!.getObjectByName(name)!.getWorldPosition(new THREE.Vector3())
  const phase = () => play.npcOf(id)!.kick.down
  // the clips it goes back down by, solved once the player squares up to it
  for (let i = 0; i < 60 && !play.npcOf(id)!.kick.fallReady; i++) {
    const { x, z, yaw } = bodyOf(id)
    room.look([x + Math.sin(yaw) * 0.8, EYE, z + Math.cos(yaw) * 0.8], [x, 0.3, z])
    play.shove({ impulse: 1 })
    frames(60)
    await play.ready()
  }
  const wrong: string[] = []
  const said: string[] = []
  for (const share of shares) {
    for (let i = 0; i < 400 && phase() !== null; i++) room.update(1 / 20)
    rested(id)
    // from in front of it, as the player's sweep throws it
    const { x, z, yaw } = bodyOf(id)
    room.look([x + Math.sin(yaw) * 0.8, EYE, z + Math.cos(yaw) * 0.8], [x, 0.3, z])
    const up = play.fallNpc(id, { cause: 'sweep', direction: [0, -1] })
    expect(up).not.toBeNull()
    for (let i = 0; i < 400 && phase() !== 'rise'; i++) room.update(1 / 20)
    const { duration } = pure.ground.groundAnimationsOf(skeleton).find((clip) => clip.id === up)!
    for (let i = 0; i < Math.round(duration * share * 20); i++) room.update(1 / 20)
    play.fightVitals(id)!.reset()
    play.fightVitals('player')!.reset()
    const chest = node('thoracic')
    const [px, , pz] = room.playerPosition
    const from = new THREE.Vector3(px - chest.x, 0, pz - chest.z).setLength(AWAY).add(chest)
    const to = node(LOOKS[look])
    room.look([from.x, EYE, from.z], [to.x, to.y, to.z])
    frames(1)
    const { health } = play.fightVitals(id)!.state
    const hips = node('pelvis')
    const aimed = marked()
    const pressed = room.playerPosition
    const beside = play.others.filter((other) => other.id !== id).map(({ x: ox, z: oz }) => Math.hypot(ox - pressed[0], oz - pressed[2]))
    const shot = punch(id, strike)
    const met = node('pelvis')
    const { depth } = fistOn(id, shot.hand)
    const [nx, , nz] = room.playerPosition
    const row = `${id} ${strike} ${look} ${(share * 100).toFixed(0)}% of ${up}: marked ${aimed}, ${shot.thrown} went to ${shot.targets.join()}, ${shot.hit ? 'hit' : 'MISSED'}, fist ${(shot.fist * 100).toFixed(1)} cm, short ${(shot.short * 100).toFixed(1)} cm, ${(depth * 100).toFixed(1)} cm in; hips ${hips.y.toFixed(2)} then ${met.y.toFixed(2)} m, moved ${(Math.hypot(met.x - hips.x, met.z - hips.z) * 100).toFixed(0)} cm, ${Math.hypot(met.x - nx, met.z - nz).toFixed(2)} m from the player, the next body ${Math.min(...beside).toFixed(2)} m off, who went ${(Math.hypot(nx - pressed[0], nz - pressed[2]) * 100).toFixed(0)} cm`
    said.push(row)
    if (!shot.hit || shot.fist > ON_SKIN || play.fightVitals(id)!.state.health >= health) wrong.push(row)
    frames(200, () => avatar().fight.state === 'off')
  }
  console.log(`${id} ${strike} ${look}: ${wrong.length} of ${said.length} off\n${said.join('\n')}`)
  expect(wrong).toEqual([])
}, 600000)
