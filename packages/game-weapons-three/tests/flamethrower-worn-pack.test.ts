import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { RoomAvatar, TestRoom } from '@adatechnology/game-test-room'
import { createArsenal } from '@adatechnology/game-weapons'
import { createWeaponsTestModule } from '../src'
import { buildWeaponModelById } from '../src/models'
import { roomPhysics } from './support/room-physics'

const stubRenderer = (): THREE.WebGLRenderer => ({ domElement: document.createElement('canvas'), shadowMap: { enabled: false, type: 0 }, setSize: () => undefined, setPixelRatio: () => undefined, render: () => undefined, dispose: () => undefined }) as unknown as THREE.WebGLRenderer
const run = (room: TestRoom, seconds: number): void => {
  for (let elapsed = 0; elapsed < seconds; elapsed += 0.02) room.update(0.02)
}
/** The back slot of the test body: the room turns the body to where the player looks, so its place in the world is read after the frames. */
type Body = { readonly room: TestRoom; readonly back: THREE.Object3D }

function roomWithBody(): Body {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const arsenal = createArsenal({ seed: 1, rules: { faults: false } })
  const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false, arsenal })
  expect(room.loadModule(createWeaponsTestModule({ locale: 'en', sound: false, arsenal })).problems).toEqual([])
  const back = new THREE.Object3D()
  back.position.set(0, 1.12, -0.12)
  const root = new THREE.Group()
  root.add(back)
  const avatar: RoomAvatar = { root, update: () => undefined, strike: () => null, slot: () => back }
  room.setAvatar(avatar)
  room.look([0, 1.7, 5], [0, 1.2, -11])
  return { room, back }
}

const cordOf = (room: TestRoom): THREE.Mesh => {
  let cord: THREE.Mesh | undefined
  room.scene.traverse((node) => {
    if (node.name === 'cord' && (node as THREE.Mesh).isMesh) cord = node as THREE.Mesh
  })
  if (!cord) throw new Error('no hose between the wand and the pack')
  return cord
}

describe('the M2 flamethrower: the wand is held, the tanks are worn', () => {
  it('the model held in the hands has the wand alone, and the pack is its own piece with a mount, a port and the wand\'s end of the hose', () => {
    const held = buildWeaponModelById(THREE, 'm2_flamethrower', { worn: 'separate' })
    const pack = held?.parts.worn
    expect(pack).toBeDefined()
    if (!held || !pack) return
    expect(pack.root.parent).toBeNull()
    const wand = new THREE.Box3().setFromObject(held.root)
    // nothing of the tanks (0.5 m behind the rear grip) stays on the wand: its rear is the hose
    expect(wand.getSize(new THREE.Vector3()).x).toBeLessThan(1.2)
    expect(wand.min.x).toBeGreaterThan(-0.01)
    const packBox = new THREE.Box3().setFromObject(pack.root)
    expect(packBox.getSize(new THREE.Vector3()).y).toBeGreaterThan(0.5)
  })

  it('the default model is the gun in one piece, as the gallery draws it: the tanks stay on it and nothing is worn', () => {
    const whole = buildWeaponModelById(THREE, 'm2_flamethrower')
    expect(whole?.parts.worn).toBeUndefined()
    expect(new THREE.Box3().setFromObject(whole?.root as THREE.Object3D).getSize(new THREE.Vector3()).x).toBeGreaterThan(1.3)
  })

  it('in third person the tanks hang on the back slot, their plate against the body, and the hose runs from the wand to the pack', () => {
    const { room, back } = roomWithBody()
    room.setCameraMode('third')
    room.setTool('m2_flamethrower')
    run(room, 0.6)
    const olive = (): THREE.Mesh[] => {
      const found: THREE.Mesh[] = []
      room.scene.traverse((node) => {
        const mesh = node as THREE.Mesh
        if (mesh.isMesh && mesh.geometry.type === 'CylinderGeometry' && (mesh.material as THREE.MeshStandardMaterial).color?.getHex() === 0x4b5231) found.push(mesh)
      })
      return found
    }
    const slot = back.getWorldPosition(new THREE.Vector3())
    // the gun's prop on the table has tanks of its own: the worn ones are the ones by the body
    const tanks = olive().filter((tank) => new THREE.Box3().setFromObject(tank).getCenter(new THREE.Vector3()).distanceTo(slot) < 0.8)
    expect(tanks.length).toBe(2)
    const front = new THREE.Vector3(0, 0, 1).applyQuaternion(back.getWorldQuaternion(new THREE.Quaternion()))
    const depthOf = (point: THREE.Vector3): number => point.clone().sub(slot).dot(front)
    const tankBox = new THREE.Box3()
    for (const tank of tanks) {
      const box = tankBox.setFromObject(tank)
      // behind the slot (the body's front is its +z): the plate rests on the back, the tanks stand out from it, at the height of the shoulder blades
      expect(depthOf(box.getCenter(new THREE.Vector3()))).toBeLessThan(-0.05)
      expect(box.getCenter(new THREE.Vector3()).y).toBeGreaterThan(0.8)
      expect(box.getCenter(new THREE.Vector3()).y).toBeLessThan(1.5)
    }
    const hose = cordOf(room)
    const points = hose.geometry.attributes.position as THREE.BufferAttribute
    const ends = [new THREE.Vector3().fromBufferAttribute(points, 0), new THREE.Vector3().fromBufferAttribute(points, points.count - 1)]
    // one end of the hose is on the pack, the other at the rear of the wand held in the hands
    const rear = room.scene.getObjectByName('weapon-viewmodel')?.getObjectByName('rear')?.getWorldPosition(new THREE.Vector3())
    expect(rear).toBeDefined()
    const [onWand, onPack] = [...ends].sort((a, b) => a.distanceTo(rear as THREE.Vector3) - b.distanceTo(rear as THREE.Vector3)) as [THREE.Vector3, THREE.Vector3]
    expect(onWand.distanceTo(rear as THREE.Vector3)).toBeLessThan(0.35)
    expect(depthOf(onPack)).toBeLessThan(-0.05)
    expect(tankBox.setFromObject(tanks[0] as THREE.Mesh).distanceToPoint(onPack)).toBeLessThan(0.3)
  })

  it('in first person the player wears the tanks behind the eye: neither they nor the hose are drawn', () => {
    const { room } = roomWithBody()
    room.setCameraMode('first')
    room.setTool('m2_flamethrower')
    run(room, 0.6)
    room.scene.traverse((node) => {
      const mesh = node as THREE.Mesh
      if (mesh.isMesh && (mesh.material as THREE.MeshStandardMaterial).color?.getHex() === 0x4b5231) {
        let shown = true
        for (let up: THREE.Object3D | null = mesh; up; up = up.parent) shown &&= up.visible
        expect(shown).toBe(false)
      }
    })
    expect(cordOf(room).visible).toBe(false)
  })

  it('the improvised flamethrower has no pack: its extinguisher is carried under the pipe, in the hands', () => {
    const held = buildWeaponModelById(THREE, 'improvised_flamethrower', { worn: 'separate' })
    expect(held?.parts.worn).toBeUndefined()
  })
})
