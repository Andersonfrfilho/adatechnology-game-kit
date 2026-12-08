import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { RoomAvatar, TestRoom } from '@adatechnology/game-test-room'
import { createArsenal } from '@adatechnology/game-weapons'
import { buildWeaponModelById, createWeaponsTestModule } from '../src'
import { holdOfModel } from '../src/fx/hand-hold'
import { roomPhysics } from './support/room-physics'

const BOWS = ['bow_compound', 'recurve_bow'] as const

const world = (object: THREE.Object3D): THREE.Vector3 => object.getWorldPosition(new THREE.Vector3())

describe.each(BOWS)('%s', (id) => {
  const model = buildWeaponModelById(THREE, id)!
  const { parts } = model

  it('has a riser, two limbs, a string and a nocked arrow, not a flat plank', () => {
    expect(parts.family).toBe('bow')
    expect(parts.string && parts.arrow && parts.draw && parts.holdLeft && parts.holdRight).toBeTruthy()
    const meshes: THREE.Mesh[] = []
    model.root.traverse((node) => void ((node as THREE.Mesh).isMesh && meshes.push(node as THREE.Mesh)))
    expect(meshes.length).toBeGreaterThan(20)
    const size = new THREE.Box3().setFromObject(model.root).getSize(new THREE.Vector3())
    // stands on end: far taller than deep, and the limbs are thin across
    expect(size.y).toBeGreaterThan(size.z * 8)
  })

  it('draws: the limbs bend back from the riser and the string stays tied to their tips', () => {
    const tipsOf = (): THREE.Vector3[] => {
      model.root.updateMatrixWorld(true)
      // the limbs' outermost points, up and down
      let top = new THREE.Vector3(0, -Infinity, 0)
      let bottom = new THREE.Vector3(0, Infinity, 0)
      model.root.traverse((node) => {
        const mesh = node as THREE.Mesh
        if (!mesh.isMesh || mesh === parts.arrow) return
        const box = new THREE.Box3().setFromObject(mesh)
        const middle = box.getCenter(new THREE.Vector3())
        if (box.max.y > top.y) top = new THREE.Vector3(middle.x, box.max.y, 0)
        if (box.min.y < bottom.y) bottom = new THREE.Vector3(middle.x, box.min.y, 0)
      })
      return [top, bottom]
    }
    parts.draw!(0)
    const [restTop, restBottom] = tipsOf()
    parts.draw!(1)
    const [drawnTop, drawnBottom] = tipsOf()
    // the tips come back toward the archer (-x) and in toward the grip as the limbs bend
    expect(restTop!.x - drawnTop!.x, 'the top limb bends back').toBeGreaterThan(id === 'recurve_bow' ? 0.06 : 0.025)
    expect(restBottom!.x - drawnBottom!.x, 'the bottom limb bends back').toBeGreaterThan(id === 'recurve_bow' ? 0.06 : 0.025)
    expect(drawnTop!.y, 'and in toward the grip').toBeLessThan(restTop!.y)
    parts.draw!(0)
  })

  it('draws: the string and the hand on it go back by the draw length while the riser stays', () => {
    model.root.updateMatrixWorld(true)
    parts.draw!(0)
    model.root.updateMatrixWorld(true)
    const restNock = world(parts.holdRight!)
    const restRiser = world(parts.holdLeft!)
    parts.draw!(1)
    model.root.updateMatrixWorld(true)
    expect(restNock.x - world(parts.holdRight!).x).toBeGreaterThan(0.45)
    expect(world(parts.holdLeft!).distanceTo(restRiser)).toBeLessThan(1e-6)
    // the arrow goes back with the string and its point stays over the riser's shelf
    expect(world(parts.muzzle!).x).toBeGreaterThan(0)
    parts.draw!(0)
  })

  it('holds the bow out by the left hand (the riser) and draws with the right: at arm length apart when drawn', () => {
    const hold = holdOfModel(THREE, model, 1)
    expect(hold.place).toBe(hold.left)
    // the draw hand hooks the string itself (`drawHook`), its crease on the nock
    expect(parts.drawHook).toBe(true)
    expect(hold.right?.part).toBe(parts.string)
    parts.draw!(1)
    model.root.updateMatrixWorld(true)
    const apart = world(parts.holdRight!).distanceTo(world(parts.holdLeft!))
    expect(apart).toBeGreaterThan(0.55)
    expect(apart).toBeLessThan(0.8)
    parts.draw!(0)
  })
})

describe('crossbow', () => {
  const model = buildWeaponModelById(THREE, 'crossbow')!
  it('is shouldered like a rifle: pistol grip and trigger, the string cocked back while a bolt is loaded', () => {
    const { parts } = model
    expect(parts.family).toBe('bow')
    expect(parts.grip && parts.trigger && parts.string && parts.arrow).toBeTruthy()
    model.root.updateMatrixWorld(true)
    parts.draw!(0)
    model.root.updateMatrixWorld(true)
    const forward = world(parts.string!).x
    parts.draw!(1)
    model.root.updateMatrixWorld(true)
    expect(forward - world(parts.string!).x).toBeGreaterThan(0.3)
    parts.draw!(0)
  })
})

function roomOf(): TestRoom {
  const dom = document.createElement('canvas')
  const renderer = { domElement: dom, shadowMap: { enabled: false, type: 0 }, setSize: () => undefined, setPixelRatio: () => undefined, render: () => undefined, dispose: () => undefined } as unknown as THREE.WebGLRenderer
  const container = document.createElement('div')
  document.body.appendChild(container)
  const arsenal = createArsenal({ seed: 1, rules: { faults: false } })
  const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer, ui: false, arsenal })
  room.loadModule(createWeaponsTestModule({ locale: 'en', sound: false, arsenal }))
  const avatar: RoomAvatar = { root: new THREE.Group(), update: () => undefined, strike: () => null }
  room.setAvatar(avatar)
  room.look([0, 1.7, 5], [0, 1.2, -11])
  return room
}

describe.each(['bow_compound', 'recurve_bow', 'crossbow'])('%s in the hands', (id) => {
  it('gives both hands a target, the grip closed, at a reach two arms have', () => {
    const room = roomOf()
    room.setTool(id)
    for (let t = 0; t < 0.6; t += 0.02) room.update(0.02)
    const targets = room.handState().targets!
    expect(targets.R && targets.L).toBeTruthy()
    const [r, l] = [targets.R!.position, targets.L!.position]
    const apart = Math.hypot(r[0] - l[0], r[1] - l[1], r[2] - l[2])
    expect(apart).toBeGreaterThan(0.15)
    expect(apart).toBeLessThan(0.8)
  })
})

describe.each(BOWS)('%s: the drawing hand', (id) => {
  it('hooks the string with the fingers toward the bow and the forearm back along the arrow, in both views (the elbow behind the hand, not above it)', () => {
    for (const view of ['first', 'third'] as const) {
      const room = roomOf()
      room.setCameraMode(view)
      room.setTool(id)
      for (let t = 0; t < 0.6; t += 0.02) room.update(0.02)
      const [x, y, z, w] = room.handState().targets!.R!.quaternion
      const fingers = new THREE.Vector3(1, 0, 0).applyQuaternion(new THREE.Quaternion(x, y, z, w))
      const aim = new THREE.Vector3(0, 1.2 - 1.7, -16).normalize()
      expect(fingers.dot(aim), view).toBeGreaterThan(0.7)
      expect(Math.abs(fingers.y), view).toBeLessThan(0.5)
      room.dispose()
    }
  })
})
