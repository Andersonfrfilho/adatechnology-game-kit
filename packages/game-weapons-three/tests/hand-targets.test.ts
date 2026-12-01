import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { RoomAvatar, TestRoom } from '@adatechnology/game-test-room'

type HandState = ReturnType<TestRoom['handState']>
import type { HandTargets } from '@adatechnology/game-contracts'
import { createArsenal } from '@adatechnology/game-weapons'
import { createWeaponsTestModule } from '../src'
import { VIEWMODEL_NODE_NAME } from '../src/laser-raycast'
import { roomPhysics } from './support/room-physics'

function stubRenderer(): THREE.WebGLRenderer {
  const dom = document.createElement('canvas')
  return { domElement: dom, shadowMap: { enabled: false, type: 0 }, setSize: () => undefined, setPixelRatio: () => undefined, render: () => undefined, dispose: () => undefined } as unknown as THREE.WebGLRenderer
}

/** A room whose first-person arms are a recorder: it keeps the last hand targets the room lent it. */
function roomWithRecorder(): { room: TestRoom; last: () => HandState | null } {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const arsenal = createArsenal({ seed: 1, rules: { faults: false } })
  const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false, arsenal })
  expect(room.loadModule(createWeaponsTestModule({ locale: 'en', sound: false, arsenal })).problems).toEqual([])
  const avatar: RoomAvatar = {
    root: new THREE.Group(),
    update: () => undefined,
    strike: () => null,
  }
  room.setAvatar(avatar)
  room.look([0, 1.7, 5], [0, 1.2, -11])
  return { room, last: () => room.handState() }
}
const run = (room: TestRoom, seconds: number): void => {
  for (let elapsed = 0; elapsed < seconds; elapsed += 0.02) room.update(0.02)
}
const equip = (room: TestRoom, tool: string): void => {
  room.setTool(tool)
  run(room, 0.5)
}
const distance = (a: HandTargets['R'], b: HandTargets['R']): number => Math.hypot(a!.position[0] - b!.position[0], a!.position[1] - b!.position[1], a!.position[2] - b!.position[2])

describe('hand targets of the weapon in the hands', () => {
  it('a pistol gives both hands, the right on the grip and the left wrapped under it, with a closed grip', () => {
    const { room, last } = roomWithRecorder()
    equip(room, 'glock_17')
    const targets = last()!.targets!
    expect(targets).not.toBeNull()
    expect(targets.R).not.toBeNull()
    expect(targets.L).not.toBeNull()
    expect(targets.grip).toBeGreaterThan(0.5)
    expect(distance(targets.R, targets.L)).toBeLessThan(0.1)
    expect(last()!.stance).toBe('hold')
  })

  it('a rifle gives the right hand at the grip and the left far forward, on the handguard', () => {
    const { room, last } = roomWithRecorder()
    equip(room, 'ak_47')
    const targets = last()!.targets!
    expect(targets.R).not.toBeNull()
    expect(targets.L).not.toBeNull()
    expect(distance(targets.R, targets.L)).toBeGreaterThan(0.1)
    expect(distance(targets.R, targets.L)).toBeLessThan(0.7)
  })

  it('a shovel is held in both hands: the right on the grip at the end of the shaft, the left down the shaft', () => {
    const { room, last } = roomWithRecorder()
    equip(room, 'shovel')
    const targets = last()!.targets!
    expect(targets.R).not.toBeNull()
    expect(targets.L).not.toBeNull()
    // 27 % of a 1.1 m shovel apart: some 30 cm between the hands, as one holds a shovel close to dig
    expect(distance(targets.R, targets.L)).toBeGreaterThan(0.22)
    expect(distance(targets.R, targets.L)).toBeLessThan(0.4)
  })

  it('a pump gun puts the left hand on the pump and it moves with the pump', () => {
    const { room, last } = roomWithRecorder()
    equip(room, 'remington_870')
    const rest = last()!.targets!.L!.position.slice()
    room.use()
    run(room, 0.25)
    const during = last()!.targets!.L!.position
    expect(Math.hypot(during[0] - rest[0], during[1] - rest[1], during[2] - rest[2])).toBeGreaterThan(0.005)
  })

  it('the supporting hand goes to the magazine while it is changed and comes back', () => {
    const { room, last } = roomWithRecorder()
    equip(room, 'ak_47')
    const rest = last()!.targets!.L!.position.slice()
    room.use()
    run(room, 0.2)
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyR' }))
    let farthest = 0
    for (let i = 0; i < 100; i++) {
      room.update(0.02)
      const p = last()!.targets!.L!.position
      farthest = Math.max(farthest, Math.hypot(p[0] - rest[0], p[1] - rest[1], p[2] - rest[2]))
    }
    expect(farthest).toBeGreaterThan(0.03)
    run(room, 3)
    const back = last()!.targets!.L!.position
    expect(Math.hypot(back[0] - rest[0], back[1] - rest[1], back[2] - rest[2])).toBeLessThan(0.02)
  })

  it('the hip-carried minigun gives the left hand the carry handle: the palm rests on the bar, over its near half, with the grip closed', () => {
    const { room, last } = roomWithRecorder()
    equip(room, 'm134')
    const targets = last()!.targets!
    // the carry handle is the thin bar on top of the housing: 0.2 m long (along the aim), 0.045 m wide, under 2 cm thick
    let handle: THREE.Box3 | null = null
    room.scene.traverse((node) => {
      if (!(node as THREE.Mesh).isMesh) return
      const box = new THREE.Box3().setFromObject(node)
      const size = box.getSize(new THREE.Vector3())
      if (size.y < 0.02 && Math.abs(size.z - 0.2) < 0.005 && Math.abs(size.x - 0.045) < 0.005) handle = box
    })
    expect(handle).not.toBeNull()
    const bar = handle as unknown as THREE.Box3
    const [x, y, z] = targets.L!.position
    const centre = bar.getCenter(new THREE.Vector3())
    // the palm lies on the bar (its middle a palm's thickness above), not sunk through it, and within 2 cm of it
    expect(y - bar.max.y).toBeGreaterThan(0.025)
    expect(y - bar.max.y).toBeLessThan(0.04)
    expect(Math.abs(z - centre.z)).toBeLessThan(0.1)
    // the knuckles (0.05 m ahead of the palm centre along the fingers, +x) reach the far edge of the bar, so the fingers close around it
    expect(x + 0.05).toBeGreaterThan(bar.max.x - 0.015)
    expect(x + 0.05).toBeLessThan(bar.max.x + 0.015)
    expect(targets.gripL).toBeGreaterThanOrEqual(0.85)
  })

  it('a tool that is not a weapon from the module gives no hand targets from the weapons module', () => {
    const { room, last } = roomWithRecorder()
    equip(room, 'hand')
    const targets = last()?.targets ?? null
    expect(targets?.R ?? null).toBeNull()
  })

  it('the hold follows the weapon as the camera turns', () => {
    const { room, last } = roomWithRecorder()
    equip(room, 'glock_17')
    const first = last()!.targets!.R!.position.slice()
    room.look([0, 1.7, 5], [8, 1.2, -9])
    run(room, 0.1)
    const second = last()!.targets!.R!.position
    expect(Math.hypot(second[0] - first[0], second[1] - first[1], second[2] - first[2])).toBeGreaterThan(0.001)
  })

  it('a pistol reload takes the supporting hand off the grip, to the magazine, and back', () => {
    const { room, last } = roomWithRecorder()
    equip(room, 'glock_17')
    const rest = last()!.targets!.L!.position.slice()
    room.use()
    run(room, 0.2)
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyR' }))
    let farthest = 0
    for (let i = 0; i < 100; i++) {
      room.update(0.02)
      const p = last()!.targets!.L!.position
      farthest = Math.max(farthest, Math.hypot(p[0] - rest[0], p[1] - rest[1], p[2] - rest[2]))
    }
    expect(farthest).toBeGreaterThan(0.03)
    run(room, 3)
    const back = last()!.targets!.L!.position
    expect(Math.hypot(back[0] - rest[0], back[1] - rest[1], back[2] - rest[2])).toBeLessThan(0.02)
  })

  it('both hands of a pistol hold it together ahead of the eye, where the body holds it', () => {
    const { room, last } = roomWithRecorder()
    equip(room, 'glock_17')
    const eye = room.camera
    const hands = (['R', 'L'] as const).map((side) => eye.worldToLocal(new THREE.Vector3(...last()!.targets![side]!.position)))
    // the pistol is the body's, at its real size and where the body holds it in both cameras (first-person-real-size): ahead of the eye, the support hand wrapped under the grip hand;
    // seen from the eye it may sit low, as a pistol held at the chest does
    for (const local of hands) {
      expect(local.z).toBeLessThan(-0.2)
      expect(Math.abs(Math.atan2(local.x, -local.z))).toBeLessThan(0.5)
    }
    expect(hands[0]!.distanceTo(hands[1]!)).toBeLessThan(0.08)
  })

  it.each(['colt_m4a1', 'ak_47'])('%s: the left hand is under the handguard, past the receiver, about 60 percent of the way to its end', (weapon) => {
    const { room, last } = roomWithRecorder()
    equip(room, weapon)
    const viewmodel = room.scene.getObjectByName('weapon-viewmodel')!
    viewmodel.updateWorldMatrix(true, true)
    const inverse = viewmodel.matrixWorld.clone().invert()
    const box = new THREE.Box3().setFromObject(viewmodel).applyMatrix4(inverse)
    const left = new THREE.Vector3(...last()!.targets!.L!.position).applyMatrix4(inverse)
    const right = new THREE.Vector3(...last()!.targets!.R!.position).applyMatrix4(inverse)
    // the gun lies along -z of the viewmodel (muzzle at min z); the left hand is forward of the right and in the front half
    const along = (box.max.z - left.z) / (box.max.z - box.min.z)
    expect(left.z).toBeLessThan(right.z - 0.1)
    expect(along).toBeGreaterThan(0.6)
    expect(along).toBeLessThan(0.9)
    expect(left.y).toBeLessThan(0)
  })

  it.each(['colt_m4a1', 'ak_47'])('%s: the support hand is palm up, under the handguard axis', (weapon) => {
    const { room, last } = roomWithRecorder()
    equip(room, weapon)
    const viewmodel = room.scene.getObjectByName('weapon-viewmodel')!
    viewmodel.updateWorldMatrix(true, true)
    const inverse = viewmodel.matrixWorld.clone().invert()
    const world = viewmodel.getWorldQuaternion(new THREE.Quaternion())
    const pose = last()!.targets!.L!
    // the palm is the -y side of the hand frame; in the weapon's space it must face up
    const palm = new THREE.Vector3(0, -1, 0).applyQuaternion(new THREE.Quaternion(...pose.quaternion)).applyQuaternion(world.clone().invert())
    expect(palm.y).toBeGreaterThan(0.7)
    // the barrel axis: the middle height of what lies at the muzzle end
    const whole = new THREE.Box3().setFromObject(viewmodel).applyMatrix4(inverse)
    const heights: number[] = []
    viewmodel.traverse((object) => {
      const mesh = object as THREE.Mesh
      if (!mesh.isMesh) return
      const box = new THREE.Box3().setFromObject(mesh).applyMatrix4(inverse)
      if (box.min.z < whole.min.z + 0.05) heights.push((box.min.y + box.max.y) / 2)
    })
    const axis = heights.reduce((a, b) => a + b, 0) / heights.length
    const centre = new THREE.Vector3(...pose.position).applyMatrix4(inverse)
    expect(centre.y).toBeLessThan(axis - 0.015)
  })
})

describe('the hands and the weapon in first person are drawn at one scale', () => {
  // a pistol, a submachine gun, rifles and a shotgun: the reduction used to grow with the length of the weapon
  const weapons = ['glock_17', 'hk_mp5a3', 'ak_47', 'colt_m4a1', 'remington_870']
  it.each(weapons)('%s: the hands are as big as the weapon they hold, both at real size like the arms', (weapon) => {
    const { room, last } = roomWithRecorder()
    equip(room, weapon)
    const viewmodel = room.scene.getObjectByName(VIEWMODEL_NODE_NAME)
    const holder = viewmodel?.children[0]
    expect(holder).toBeDefined()
    const weaponScale = holder!.getWorldScale(new THREE.Vector3()).x
    const handScale = last()?.targets?.scale ?? 1
    expect(handScale).toBeCloseTo(weaponScale, 3)
    expect(weaponScale).toBeCloseTo(1, 3)
  })
})

describe('the weapons redrawn from the photo of the real one keep the hands on them', () => {
  const pistols = ['desert_eagle_mark_xix']
  it.each(pistols)('%s: the right hand on the grip, the left wrapped under it, and the reload takes the left to the magazine and back', (weapon) => {
    const { room, last } = roomWithRecorder()
    equip(room, weapon)
    const targets = last()!.targets!
    expect(targets.R).not.toBeNull()
    expect(targets.L).not.toBeNull()
    expect(distance(targets.R, targets.L)).toBeLessThan(0.1)
    const rest = targets.L!.position.slice()
    room.use()
    run(room, 0.2)
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyR' }))
    let farthest = 0
    for (let i = 0; i < 100; i++) {
      room.update(0.02)
      const p = last()!.targets!.L!.position
      farthest = Math.max(farthest, Math.hypot(p[0] - rest[0], p[1] - rest[1], p[2] - rest[2]))
    }
    expect(farthest).toBeGreaterThan(0.03)
  })

  const longGuns = ['svd_dragunov', 'remington_700', 'm24_sws', 'steyr_ssg_69', 'akm', 'rpk', 'ak_74', 'aks_74u']
  it.each(longGuns)('%s: the right hand at the grip and the left forward of it, under the barrel', (weapon) => {
    const { room, last } = roomWithRecorder()
    equip(room, weapon)
    const targets = last()!.targets!
    expect(targets.R).not.toBeNull()
    expect(targets.L).not.toBeNull()
    expect(distance(targets.R, targets.L)).toBeGreaterThan(0.1)
    expect(distance(targets.R, targets.L)).toBeLessThan(0.7)
  })
})
