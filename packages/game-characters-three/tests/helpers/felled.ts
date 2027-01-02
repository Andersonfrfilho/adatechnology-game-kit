import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { expect } from 'vitest'

import type { openPunchBench, Vec } from './punch-bench'

/** A body of the punch bench put on the floor from its feet, and the player beside it. */
export const fellerOf = (bench: Awaited<ReturnType<typeof openPunchBench>>, id: string) => {
  const { play, room, frames, rested, bodyOf, standAt, avatar } = bench
  expect(play.cast(id, 'untrained')).toBe(true)
  rested(id)
  const root = room.scene.getObjectByName(`play-${id}`)!
  const node = (name: string): THREE.Vector3 => root.getObjectByName(name)!.getWorldPosition(new THREE.Vector3())
  const phase = () => play.npcOf(id)!.kick.down
  const facing = (): void => {
    const { x, z } = bodyOf(id)
    standAt(id, 0.8, [x, 0.3, z])
    frames(2)
  }
  /** Felled by a sweep or a shove, its own clips ready. */
  const fell = async (cause: 'sweep' | 'shove' = 'sweep'): Promise<void> => {
    for (let i = 0; i < 60; i++) {
      facing()
      if (play.npcOf(id)!.kick.fallReady) break
      play.shove({ impulse: 1 })
      frames(60)
      await play.ready()
    }
    play.setKickRoll(() => 0.99)
    for (let i = 0; i < 20 && phase() === null; i++) {
      await play.ready()
      facing()
      expect(cause === 'sweep' ? play.kick('sweep') : play.shove({ impulse: 400 })).toBe(true)
      frames(90, () => phase() !== null)
    }
    expect(phase()).toBe('fall')
  }
  /** The player `away` metres from the chest, the way it is now or `round` degrees round the body from its head's side, looking at `at`. */
  const beside = (away: number, at: THREE.Vector3 = node('thoracic'), way?: THREE.Vector3): void => {
    const [px, , pz] = room.playerPosition
    const from = (way ?? new THREE.Vector3(px - at.x, 0, pz - at.z)).clone().setY(0).setLength(away).add(at)
    room.look([from.x, 1.6, from.z], at.toArray() as unknown as Vec as [number, number, number])
    frames(1)
  }
  const { skeleton } = play.npcOf(id)!
  const drawn = pure.createPosedSkeleton(skeleton)
  /** How deep the closed hand of the player's side `hand` is in the head or the trunk of the body, both as they are drawn, metres. */
  const handIn = (hand: 'L' | 'R'): number => {
    root.updateMatrixWorld(true)
    avatar().root.updateMatrixWorld(true)
    skeleton.defs.forEach(({ id: name }, j) => {
      const at = root.getObjectByName(name)
      if (!at) return
      drawn.position.set(at.getWorldPosition(new THREE.Vector3()).toArray(), j * 3)
      drawn.orientation.set(at.getWorldQuaternion(new THREE.Quaternion()).toArray(), j * 4)
    })
    const shell = pure.interaction.bodyShellOf(skeleton)
    return Math.max(...['wrist', 'indexMCP', 'middleMCP', 'middlePIP', 'littleMCP'].map((name) => {
      const { x, y, z } = avatar().mannequin.nodes.get(`${name}${hand}`)!.getWorldPosition(new THREE.Vector3())
      return pure.interaction.depthIn(shell, drawn, x, y, z, { torso: true, head: true, arms: false }, 0)
    }))
  }
  const reset = (): void => {
    play.fightVitals(id)!.reset()
    play.fightVitals('player')!.reset()
  }
  return { node, phase, fell, beside, handIn, reset }
}
