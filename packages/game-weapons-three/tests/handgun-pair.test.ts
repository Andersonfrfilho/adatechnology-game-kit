import { skeleton as pure } from '@adatechnology/game-characters'
import { createCarrySockets, createHeldRig, createMannequin } from '@adatechnology/game-characters-three'
import { mannequinMeasuresOf, mannequinRowOf } from '@adatechnology/game-characters-three/testing'
import { HANDGUNS, WEAPONS } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createBodyGuns } from '../src'

/** A handgun in each hand: each arm holds its own, ahead of its own shoulder, both barrels on the aim; one goes to its holster while the free hand changes the other's magazine. */
const FRAME = 1 / 60
const skeleton = pure.buildSkeleton(mannequinMeasuresOf(mannequinRowOf().find((entry) => entry.id === 'average_m')!))
const all = Object.keys(HANDGUNS)
/** A revolver is loaded by its cylinder: longer, and no slide. */
const reloadOf = (id: string): readonly ['reload' | 'reload_empty', number] => (WEAPONS.find((def) => def.id === id)!.category === 'pistol' ? ['reload_empty', 2.4] : ['reload', 3.4])

const pairOf = (id: string) => {
  const mannequin = createMannequin(skeleton, { THREE })
  const sockets = createCarrySockets(THREE, mannequin)
  const guns = createBodyGuns()
  const hands = (['R', 'L'] as const).map((side) => {
    const gun = guns.create({ THREE, weapon: id, side, hands: 2, holster: 'waist', pouch: 'front' })!
    gun.tool.alone = true
    for (const piece of [gun.holster, gun.pouch]) if (piece) sockets[piece.socket as 'waistR'].add(piece.root)
    return { side, gun, rig: createHeldRig(skeleton, mannequin, gun.tool, { sockets }) }
  })
  const posed = pure.createPosedSkeleton(skeleton)
  const step = (): void => {
    for (const { gun } of hands) gun.tool.update(FRAME, { fired: 0, reloading: false })
    const pose = pure.createPose(skeleton)
    pure.poseSkeleton(skeleton, pose, posed, true)
    for (const { rig } of hands) rig.apply(pose, posed, null, 0)
    mannequin.apply(posed)
  }
  for (let i = 0; i < 40; i++) step()
  mannequin.root.updateMatrixWorld(true)
  return { hands, step, mannequin, right: hands[0]!, left: hands[1]! }
}

describe('a handgun in each hand', () => {
  it.each(all)('%s: each hand on its own grip, the guns level and apart, both on the aim', (id) => {
    const { hands, right, left } = pairOf(id)
    // neither can be given the hand that holds the other
    for (const action of ['reload', 'reload_empty', 'rack', 'check', 'clear'] as const) expect(right.gun.tool.act(action), action).toBe(false)
    for (const { side, gun, rig } of hands) {
      expect(rig.reach[side].positionError, side).toBeLessThan(0.005)
      const along = new THREE.Vector3(1, 0, 0).transformDirection(gun.tool.model.matrixWorld)
      expect(along.z, `${side}: on the aim`).toBeGreaterThan(0.999)
    }
    const [a, b] = [right, left].map(({ gun }) => new THREE.Box3().setFromObject(gun.tool.model)) as [THREE.Box3, THREE.Box3]
    expect(a.intersectsBox(b)).toBe(false)
    expect(Math.abs(a.max.y - b.max.y)).toBeLessThan(0.003)
    expect(Math.abs(a.max.x + b.max.x + a.min.x + b.min.x), 'mirrored about the body').toBeLessThan(0.02)
  })

  it.each(all.flatMap((id) => (['R', 'L'] as const).map((side) => ({ id, side }))))('$id: the $side one is reloaded by the hand whose gun went to its holster', ({ id, side }) => {
    const { hands, step } = pairOf(id)
    const loaded = hands.find((hand) => hand.side === side)!, tucked = hands.find((hand) => hand.side !== side)!
    const finish = (gun: (typeof loaded)['gun'], each?: () => void): void => {
      for (let i = 0; i < 300 && gun.tool.action; i++) {
        step()
        each?.()
      }
      expect(gun.tool.action).toBeNull()
    }
    expect(tucked.gun.tool.act('holster', undefined, 0.6)).toBe(true)
    finish(tucked.gun)
    expect(tucked.gun.tool.holstered).toBe(true)
    loaded.gun.tool.alone = false
    const [kind, seconds] = reloadOf(id)
    expect(loaded.gun.tool.act(kind, undefined, seconds)).toBe(true)
    let farthest = 0, offGrip = 0
    finish(loaded.gun, () => { farthest = Math.max(farthest, loaded.rig.reach[tucked.side].positionError); offGrip = Math.max(offGrip, loaded.rig.reach[side].positionError) })
    expect(offGrip, 'the hand that holds it').toBeLessThan(0.02)
    expect(farthest, 'the free hand is on the magazine and the slide').toBeLessThan(0.03)
    loaded.gun.tool.alone = true
    expect(tucked.gun.tool.act('draw', undefined, 0.6)).toBe(true)
    finish(tucked.gun)
    for (let i = 0; i < 30; i++) step()
    for (const { side: at, rig } of hands) expect(rig.reach[at].positionError, at).toBeLessThan(0.005)
  })

  it('the two holsters and the two pouches do not lie in one another', () => {
    const { hands, mannequin } = pairOf('desert_eagle_mark_xix')
    mannequin.root.updateMatrixWorld(true)
    // what each piece takes up in its own frame, and whether a corner of a neighbour's mesh is in it
    const pieces = hands.flatMap(({ gun }) => [gun.holster!, gun.pouch!])
    const pointsOf = (root: THREE.Object3D, into: THREE.Matrix4): THREE.Vector3[] => {
      const points: THREE.Vector3[] = []
      root.traverse((object) => {
        const at = (object as THREE.Mesh).geometry?.getAttribute('position')
        for (let i = 0; at && i < at.count; i++) points.push(new THREE.Vector3().fromBufferAttribute(at as THREE.BufferAttribute, i).applyMatrix4(object.matrixWorld).applyMatrix4(into))
      })
      return points
    }
    // mesh by mesh: one box round a whole holster takes in the air beside its muzzle end
    const met = new Set<string>()
    for (const a of pieces) a.root.traverse((object) => {
      if (!(object as THREE.Mesh).isMesh) return
      const own = object.matrixWorld.clone().invert()
      const box = new THREE.Box3().setFromPoints(pointsOf(object, own)).expandByScalar(-0.002)
      for (const b of pieces) if (b !== a && !box.isEmpty() && pointsOf(b.root, own).some((point) => box.containsPoint(point))) met.add(`${b.socket} in ${a.socket}`)
    })
    expect([...met]).toEqual([])
  })
})
