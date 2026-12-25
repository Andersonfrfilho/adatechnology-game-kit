import * as THREE from 'three'
import { expect, it } from 'vitest'

import { drawnDepth } from './helpers/drawn-depth'
import { fellerOf } from './helpers/felled'
import { openPunchBench } from './helpers/punch-bench'

/**
 * A body getting up folds and goes back down against the fist that struck it: from the frames before the contact until the hand is back it stays out of the skin drawn (the page's cases, 2026-12-24: up to 59 mm in
 * the trunk two frames after a contact at 0 mm).
 */
const IN = 0.02
const AWAY = 0.7
/** The frames of the blow before which the hand is far from anybody. */
const FROM = 24
const CASES = [['elder_m', 'jab', 'first'], ['average_f', 'jab', 'third'], ['elder_m', 'uppercut', 'third']] as const
/** The height of the hips as it is struck, of the standing body's. */
const SHARES = [0.15, 0.2, 0.3, 0.4, 0.6, 0.8, 0.97] as const
/** The front knee of a tired body may give on its way up (`rise_sag`): its hips are over 0.8 of standing, go back under this, and come up again. */
const SAGGED = 0.75
const WHOLE = CASES.flatMap(([id, strike, camera]) => SHARES.map((share) => [id, strike, camera, share, 'on its way up'] as const))

it.each([...WHOLE, ['elder_m', 'jab', 'first', 0.82, 'after its knee gave'] as const])('%s takes the %s in the chest (%s person) with its hips at %f of standing, %s: the hand stays out of it', async (id, strike, camera, share, when) => {
  const bench = await openPunchBench({ perTest: true })
  const { play, room, frames, punch, avatar } = bench
  const { phase, fell, reset } = fellerOf(bench, id)
  room.setCameraMode(camera)
  await fell()
  frames(900, () => phase() === 'rise')
  const root = room.scene.getObjectByName(`play-${id}`)!
  const at = (joint: string): THREE.Vector3 => root.getObjectByName(joint)!.getWorldPosition(new THREE.Vector3())
  const { skeleton } = play.npcOf(id)!
  const standing = skeleton.reference[skeleton.index.get('pelvis')! * 3 + 1]!
  const upTo = (height: number): void => {
    // (the rise whose knee gives has its hips at 0.97 only after 450 frames)
    frames(700, () => phase() !== 'rise' || at('pelvis').y >= height * standing)
  }
  if (when === 'after its knee gave') {
    upTo(0.8)
    frames(100, () => at('pelvis').y < SAGGED * standing)
    expect(at('pelvis').y).toBeLessThan(SAGGED * standing)
  }
  upTo(share)
  expect(phase()).toBe('rise')
  expect(at('pelvis').y).toBeGreaterThanOrEqual(share * standing)
  reset()
  const chest = at('thoracic')
  const [px, , pz] = room.playerPosition
  const from = new THREE.Vector3(px - chest.x, 0, pz - chest.z).setLength(AWAY).add(chest)
  room.look([from.x, avatar().eye().y, from.z], [chest.x, chest.y, chest.z])
  frames(1)
  const wrist = (hand: 'L' | 'R'): THREE.Object3D => avatar().mannequin.nodes.get(`wrist${hand}`)!
  const deep: { depth: number; part: string }[] = []
  const read = (): void => {
    const strikes = avatar().fight.strike
    const hand = strikes ? avatar().fight.fistOf(strikes)?.hand : undefined
    if (hand) deep.push(drawnDepth(wrist(hand), root))
  }
  const shot = punch(id, strike, (frame) => {
    if (frame > FROM) read()
  })
  const contact = deep.length
  read()
  frames(14, () => {
    read()
    return avatar().fight.state === 'off'
  })
  const most = deep.reduce((a, b) => (b.depth > a.depth ? b : a))
  const row = `${id} ${strike} ${(share * 100).toFixed(0)}%: ${shot.thrown} ${shot.targets.join()}, ${shot.hit ? 'hit' : 'MISSED'}, fist ${(shot.fist * 1000).toFixed(0)} mm, most ${(most.depth * 1000).toFixed(0)} mm in ${most.part}: ${deep.map(({ depth }, k) => `${k === contact ? '| ' : ''}${(depth * 1000).toFixed(0)}`).join(' ')}`
  console.log(`through: ${row}`)
  expect(shot.hit, row).toBe(true)
  expect(most.depth, row).toBeLessThan(IN)
}, 600000)
