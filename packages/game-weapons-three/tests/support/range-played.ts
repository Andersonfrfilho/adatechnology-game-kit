import { createPhysicsServices } from '@adatechnology/game-physics'
import * as THREE from 'three'

import { rangeRoom } from './range-room'
import { roomPhysics } from './room-physics'

/** The range as it is played, with a floor its guns fall to, and where each gun drawn is. */
export const played = (weapon: string, sex: string, mode: string) => {
  const loop = roomPhysics()
  loop.world.createBody({ shape: { kind: 'box', half: [20, 0.5, 20] }, motion: 'static', position: [0, -0.5, 0], material: { frictionStatic: 0.6, frictionDynamic: 0.5, restitution: 0.1 }, user: 1 })
  const room = rangeRoom(0, mode, { weapon, physics: createPhysicsServices({ loop }) })
  room.set('sex', sex)
  const at = new THREE.Vector3()
  /** Where each gun drawn now is. */
  const drawn = () => {
    room.scene.updateMatrixWorld(true)
    return room.made.flatMap(({ tool: { model } }) => {
      let top: THREE.Object3D = model
      for (let up: THREE.Object3D | null = model; up; up = up.parent) {
        if (!up.visible) return []
        top = up
      }
      return top === room.scene || top === room.wears()!.root ? [{ isLoose: model.parent?.name === 'loose-gun', at: model.getWorldPosition(at).clone() }] : []
    })
  }
  const run = (seconds: number, each?: () => void): void => room.run(seconds, () => {
    loop.step(1 / 60)
    each?.()
  })
  const wrist = (side: string): THREE.Vector3 => room.wears()!.root.getObjectByName(`wrist${side}`)!.getWorldPosition(new THREE.Vector3())
  return { ...room, run, drawn, wrist }
}
