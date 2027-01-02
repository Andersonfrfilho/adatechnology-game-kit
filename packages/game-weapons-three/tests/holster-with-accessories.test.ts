import { skeleton as pure } from '@adatechnology/game-characters'
import { mannequinMeasuresOf, mannequinRowOf } from '@adatechnology/game-characters-three/testing'
import { ATTACHMENTS, CALIBERS, HANDGUNS, WEAPONS, canFit, type FittedAttachment } from '@adatechnology/game-weapons'
import { coincidentFacesOf, describeCoincidentFaces } from '@adatechnology/game-shapes-three'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createBodyGuns } from '../src'
import { HOLSTER_HANG, type HolsterPlace } from '../src/fx/carry-gear'
import { posedWith } from './support/thumb-on-gun'

/** The holster with what the gun has on it: the shell is made for it, nothing goes through it at home or on the way out, and the arm still draws it. */
const skeleton = pure.buildSkeleton(mannequinMeasuresOf(mannequinRowOf().find((entry) => entry.id === 'average_m')!))
const catalogue = new Map(ATTACHMENTS.map((def) => [def.id, def]))
const partsOf = (id: string): FittedAttachment[] => {
  const def = WEAPONS.find((weapon) => weapon.id === id)!
  const { action } = def
  const caliber = (action.kind === 'firearm' ? CALIBERS.find((each) => each.id === action.caliber) : null) ?? null
  return ATTACHMENTS.flatMap((part) => {
    const fits = canFit(def, part, [], { caliber, catalogue })
    return fits.ok && fits.mount !== 'magazine' ? [{ id: part.id, mount: fits.mount }] : []
  })
}
/** One of each place at most, and every one alone. */
const setsOf = (parts: FittedAttachment[]) => [...parts.map((part) => [part]), parts.filter(({ mount }, i) => parts.findIndex((each) => each.mount === mount) === i)]
const guns = Object.keys(HANDGUNS).filter((id) => partsOf(id).length > 0)
const create = (weapon: string, place: HolsterPlace = 'waist', side: 'R' | 'L' = 'R') => createBodyGuns().create({ THREE, weapon, side, hands: 2, holster: place, pouch: 'waist' })!

describe('a holster and what the gun has on', () => {
  it.each(guns.flatMap((id) => setsOf(partsOf(id)).map((set) => ({ id, set, names: set.map((part) => part.id).join('+') }))))('$id with $names goes in and out of it without touching', ({ id, set }) => {
    const gun = create(id)
    gun.tool.fitted(set)
    const { root } = gun.holster!
    const shell = root.children[0]!
    gun.tool.model.updateMatrixWorld(true)
    shell.updateWorldMatrix(true, true)
    const inGun = gun.tool.model.matrixWorld.clone().invert()
    const inShell = shell.matrixWorld.clone().invert()
    for (const part of set) {
      const object = gun.tool.model.getObjectByName(`attachment:${part.id}`)!
      const box = new THREE.Box3().setFromObject(object).applyMatrix4(inGun).expandByScalar(-0.0004)
      // drawn, it sweeps back along the barrel
      box.min.x = -0.4
      const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), triangle = new THREE.Triangle()
      const hits: string[] = []
      shell.traverse((child) => {
        const mesh = child as THREE.Mesh
        if (!mesh.isMesh) return
        const into = inShell.clone().multiply(mesh.matrixWorld)
        const { position } = mesh.geometry.attributes, { index } = mesh.geometry
        for (let i = 0; i < (index?.count ?? position!.count); i += 3) {
          const at = (k: number, out: THREE.Vector3) => out.fromBufferAttribute(position as THREE.BufferAttribute, index ? index.getX(i + k) : i + k).applyMatrix4(into)
          if (box.intersectsTriangle(triangle.set(at(0, a), at(1, b), at(2, c)))) hits.push([a, b, c].map((p) => p.toArray().map((n) => n.toFixed(3)).join(' ')).join(' | '))
        }
      })
      expect(hits.slice(0, 2), `${part.id} through the shell`).toEqual([])
    }
    expect(describeCoincidentFaces(coincidentFacesOf(root), 3)).toEqual(describeCoincidentFaces([], 3))
    gun.dispose()
  })

  it.each(Object.keys(HANDGUNS))('%s: past its mouth nothing of the gun is seen through it', (id) => {
    const gun = create(id)
    const shell = gun.holster!.root.children[0]!, gunHere = gun.tool.model
    gunHere.removeFromParent()
    for (const each of [shell, gunHere]) {
      each.removeFromParent()
      each.position.set(0, 0, 0)
      each.quaternion.identity()
      each.updateMatrixWorld(true)
      each.traverse((child) => { const { material } = child as THREE.Mesh; if (material) for (const one of [material].flat()) one.side = THREE.DoubleSide })
    }
    const all = new THREE.Box3().setFromObject(shell), ray = new THREE.Raycaster()
    const trigger = new THREE.Box3().setFromObject(gun.tool.parts.trigger!)
    const bare: string[] = []
    const look = (from: THREE.Vector3, way: THREE.Vector3): void => {
      ray.set(from, way)
      const met = ray.intersectObject(gunHere, true)[0], first = ray.intersectObject(shell, true)[0]
      if (met && (!first || met.distance < first.distance)) bare.push(met.point.toArray().map((n) => (n * 1000).toFixed(0)).join(','))
    }
    for (let x = trigger.max.x + 0.0365; x < all.max.x - 0.002; x += 0.004) {
      for (const z of [-0.012, -0.008, -0.004, 0.0003, 0.004, 0.008, 0.012]) look(new THREE.Vector3(x, -0.4, z), new THREE.Vector3(0, 1, 0))
      for (const side of [-1, 1]) for (let y = all.min.y + 0.0005; y < 0; y += 0.004) look(new THREE.Vector3(x, y, side * 0.4), new THREE.Vector3(0, 0, -side))
    }
    for (let y = all.min.y + 0.0005; y < all.max.y; y += 0.004) for (const z of [-0.008, 0.0003, 0.008]) look(new THREE.Vector3(0.6, y, z), new THREE.Vector3(-1, 0, 0))
    expect(bare.slice(0, 6), `${bare.length} places`).toEqual([])
    gun.dispose()
  })

  it.each((Object.keys(HOLSTER_HANG) as HolsterPlace[]).filter((place) => place !== 'ankle').flatMap((place) => (['R', 'L'] as const).map((side) => ({ place, side }))))('drawn from the $place by the $side hand with a suppressor on, the arm goes all the way with it', ({ place, side }) => {
    const gun = create('glock_17', place, side)
    if (!process.env.BARE) gun.tool.fitted([{ id: 'pistol_suppressor', mount: 'muzzle' }, { id: 'pistol_light', mount: 'rail_bottom' }])
    const { rig, step } = posedWith(skeleton, gun)
    for (let i = 0; i < 30; i++) step()
    let off = 0, turned = 0, when = 0
    for (const action of ['holster', 'draw'] as const) {
      expect(gun.tool.act(action, undefined, process.env.SECS ? Number(process.env.SECS) : undefined)).toBe(true)
      for (let i = 1; i < 240 && gun.tool.action; i++) {
        step()
        if ((gun.tool.released?.working ?? 0) > 0) continue
        const { positionError, angleError } = rig.reach[side]
        if (positionError > off) { off = positionError; when = i / 60 * (action === 'draw' ? -1 : 1) }
        turned = Math.max(turned, angleError)
      }
    }
    if (process.env.PART_REPORT) console.log('REP', place, side, (off * 1000).toFixed(0), turned.toFixed(2), when.toFixed(2))
    // a suppressed gun leaves the waist with the hand a finger off its grip for two frames, on its way up
    expect(off).toBeLessThan(0.027)
    expect(turned).toBeLessThan(0.45)
  })
})
