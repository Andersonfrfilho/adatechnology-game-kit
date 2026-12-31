import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { expect, it } from 'vitest'

import { openPunchBench } from './helpers/punch-bench'

/** Punched as it gets up, a body goes back down without its hips being pulled up first: from its hands and knees they went from 47 to 84 cm in ten frames, lying already as far as the room knew. */
const CLIMB = 0.12

it('elder_m punched as it gets up goes down, never up', async () => {
  const id = 'elder_m'
  const { play, room, frames, rested, bodyOf, punch } = await openPunchBench()
  expect(play.cast(id, 'untrained')).toBe(true)
  play.setKickRoll(() => 0.99)
  const { skeleton } = play.npcOf(id)!
  const node = (name: string): THREE.Vector3 => room.scene.getObjectByName(`play-${id}`)!.getObjectByName(name)!.getWorldPosition(new THREE.Vector3())
  const phase = () => play.npcOf(id)!.kick.down
  const face = (): void => {
    const { x, z, yaw } = bodyOf(id)
    room.look([x + Math.sin(yaw) * 0.8, 1.6, z + Math.cos(yaw) * 0.8], [x, 0.3, z])
  }
  // the clips it goes back down by
  for (let i = 0; i < 60 && !play.npcOf(id)!.kick.fallReady; i++) {
    face()
    play.shove({ impulse: 1 })
    frames(60)
    await play.ready()
  }
  const wrong: string[] = []
  for (const strike of ['jab', 'uppercut'] as const) {
    for (const share of [0.12, 0.52, 0.6]) {
      for (let i = 0; i < 400 && phase() !== null; i++) room.update(1 / 20)
      rested(id)
      face()
      const up = play.fallNpc(id, { cause: 'sweep', direction: [0, -1] })
      for (let i = 0; i < 400 && phase() !== 'rise'; i++) room.update(1 / 20)
      const { duration } = pure.ground.groundAnimationsOf(skeleton).find((clip) => clip.id === up)!
      for (let i = 0; i < Math.round(duration * share * 20); i++) room.update(1 / 20)
      play.fightVitals(id)!.reset()
      play.fightVitals('player')!.reset()
      const chest = node('thoracic')
      const [px, , pz] = room.playerPosition
      const from = new THREE.Vector3(px - chest.x, 0, pz - chest.z).setLength(0.7).add(chest)
      room.look([from.x, 1.6, from.z], [chest.x, chest.y, chest.z])
      frames(1)
      expect(punch(id, strike).hit).toBe(true)
      expect(phase()).not.toBe('rise')
      const way: number[] = []
      let low = Infinity
      let climb = 0
      for (let i = 0; i < 120 && phase() !== 'rise'; i++) {
        const { y } = node('pelvis')
        way.push(Math.round(y * 100))
        low = Math.min(low, y)
        climb = Math.max(climb, y - low)
        frames(1)
      }
      if (climb > CLIMB) wrong.push(`${strike} at ${share}: up ${(climb * 100).toFixed(0)} cm (${way.slice(0, 45).join(' ')})`)
    }
  }
  expect(wrong).toEqual([])
}, 300000)
