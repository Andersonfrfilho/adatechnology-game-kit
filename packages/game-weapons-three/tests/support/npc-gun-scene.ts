import { createDisarmer, createLooseGun, createMannequinGunner, createMannequinTarget, createRetaker, handsUseOf } from '@adatechnology/game-characters-three/testing'
import type { Disarmer, GunnerGun, LooseGun, MannequinGunner, Retaker } from '@adatechnology/game-characters-three/testing'
import { createWoundCapabilities } from '@adatechnology/game-characters'
import { createPhysicsServices } from '@adatechnology/game-physics'
import { createSeizing, knockOutcome } from '@adatechnology/game-weapons'
import * as THREE from 'three'

import { createBodyGuns } from '../../src/fx/body-guns'
import { roomPhysics } from './room-physics'

const FRAME = 1 / 60
export type NpcGunScene = {
  readonly gunner: MannequinGunner
  /** The player's wounds. */
  readonly mine: ReturnType<typeof createWoundCapabilities>
  readonly target: ReturnType<typeof createMannequinTarget>
  readonly disarmer: Disarmer
  readonly retaker: Retaker
  readonly heard: string[]
  run(frames: number, each?: (frame: number) => void): void
  wrists(): THREE.Vector3[]
  loose(): LooseGun | null
}

/** The player with `weapon` and a body `far` metres before it, who may come for the gun or have one: both with their wounds, and what falls. */
export const scene = (weapon: string, sex: 'male' | 'female', far = 1.7): NpcGunScene => {
  const loop = roomPhysics()
  loop.world.createBody({ shape: { kind: 'box', half: [20, 0.5, 20] }, motion: 'static', position: [0, -0.5, 0], material: { frictionStatic: 0.6, frictionDynamic: 0.5, restitution: 0.1 }, user: 1 })
  const physics = createPhysicsServices({ loop })
  const bodyGuns = createBodyGuns()
  const guns = { create: (request: object) => bodyGuns.create(request as Parameters<typeof bodyGuns.create>[0]) as unknown as GunnerGun, show: () => undefined, finishesOf: bodyGuns.finishesOf, handguns: bodyGuns.handguns, aim: () => 0 }
  const camera = new THREE.PerspectiveCamera()
  camera.rotation.y = -Math.PI
  const gunner = createMannequinGunner({
    THREE, guns, camera, side: 'R',
    player: () => ({ yaw: -Math.PI, position: [0, 0, 0], pitch: 0, speed: 0, cameraMode: 'third' }) as never,
    settings: { sex: 'male', holster: 'waist', pouch: 'waist', vest: false, supportGrip: 'wrap', finishes: {} },
    solve: () => undefined,
  })
  gunner.hold(weapon)
  const mine = createWoundCapabilities()
  gunner.hands = handsUseOf(mine.capabilities)
  const place = new THREE.Scene()
  const target = createMannequinTarget({ THREE, id: 'npc', name: 'npc', body: { sex }, at: [0, 0, far], yaw: Math.PI, solve: () => undefined })
  place.add(gunner.avatar.root, target.avatar.root)
  let loose: LooseGun | null = null
  const rules = { seizing: createSeizing, knocked: knockOutcome }
  const heard: string[] = []
  const disarmer = createDisarmer({
    THREE, guns, rules, gunner: () => gunner, groundAt: () => 0, chance: () => 0,
    onChange: (what) => heard.push(what),
    onDrop({ weapon: dropped, ...from }) {
      const { tool } = guns.create({ THREE, weapon: dropped, side: 'R', hands: 1, holster: 'waist', pouch: 'waist' })
      loose = createLooseGun({ THREE, model: tool.model, parent: place, physics, groundAt: () => 0, ...from })
    },
  })
  const retaker = createRetaker({ THREE, rules, gunner: () => gunner, disarmer, /* (he backs off: a step gets there) */ step: () => undefined, chance: () => 0, onChange: (what) => heard.push(what) })
  const step = (): void => {
    mine.step(FRAME)
    disarmer.update(FRAME)
    retaker.update(FRAME)
    loose?.update(FRAME)
    loop.step(FRAME)
    target.update(FRAME)
    gunner.update(FRAME, false)
    gunner.avatar.root.rotation.y = 0
    gunner.avatar.update(FRAME, { speed: 0, running: false, crouch: false, down: false, pitch: 0 })
    place.updateMatrixWorld(true)
  }
  const run = (frames: number, each?: (frame: number) => void): void => {
    for (let i = 0; i < frames; i++) {
      step()
      each?.(i)
    }
  }
  const wrists = (): THREE.Vector3[] => ['wristL', 'wristR'].map((id) => target.avatar.mannequin.nodes.get(id)!.getWorldPosition(new THREE.Vector3()))
  run(40)
  return { gunner, mine, target, disarmer, retaker, heard, run, wrists, loose: () => loose }
}
