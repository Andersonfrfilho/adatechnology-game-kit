import type { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { expect, it, onTestFinished, vi } from 'vitest'

import { facingIndexOf } from '../src/avatar/mannequin-play-logic'
import type { StreetBlow } from '../src/test-area/mannequin-street'
import { openLyingBench, WATCHED } from './helpers/lying-bench'

// the compiled package seals its exports, which vi.spyOn cannot replace: the same functions, in an object it can
vi.mock('@adatechnology/game-characters', async (original) => {
  const kit = await original<{ skeleton: typeof pure }>()
  return { ...kit, skeleton: { ...kit.skeleton } }
})

/** A walker of the street in the kick's way is on its feet too: a body on the floor does not take the kick the aim is not on (owner, 2026-12-27: the aim decides). */
const WALKER_AHEAD = 0.95

it('looking level at a walker of the street with a body at the feet, the walker takes the kick', async () => {
  const ID = 'elder_m'
  const { play, room, module, frames, node, fell, press, settled } = await openLyingBench(ID)
  onTestFinished(() => play.exit())
  await fell()
  const chest = node('thoracic'), head = node('head')
  const axis = head.clone().sub(chest).setY(0).normalize()
  const way = new THREE.Vector3(axis.z, 0, -axis.x)
  const from = chest.clone().addScaledVector(way, -0.35)
  const walker = from.clone().addScaledVector(way, WALKER_AHEAD)
  room.look([from.x, 1.6, from.z], [walker.x, 1.6, walker.z])
  frames(300, settled)
  // one walker standing there, as the street finds it (`MannequinStreet.reaches`, `strike`: mannequin-street-strike.test.ts)
  const inReach = ({ player, reach, angle }: Pick<StreetBlow, 'player' | 'reach' | 'angle'>): boolean => facingIndexOf(player, [walker], reach, angle) === 0
  let struck = 0
  vi.spyOn(module.street!, 'reaches').mockImplementation(inReach)
  vi.spyOn(module.street!, 'strike').mockImplementation((blow) => (inReach(blow) ? (struck++, { id: 0, kind: 'stagger' }) : null))
  room.look([from.x, 1.6, from.z], [walker.x, 1.6, walker.z])
  frames(2)
  play.fightVitals(ID)!.reset()
  const { health } = play.fightVitals(ID)!.state
  press('K')
  frames(WATCHED)
  expect(struck).toBe(1)
  expect(play.fightVitals(ID)!.state.health).toBe(health)
}, 300000)
