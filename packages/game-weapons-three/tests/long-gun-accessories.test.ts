import { ATTACHMENTS, createArsenal } from '@adatechnology/game-weapons'
import type { FittedAttachment, MountKind } from '@adatechnology/game-weapons'
import { coincidentFacesOf } from '@adatechnology/game-shapes-three'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { buildWeaponModelById, fitAttachmentModels } from '../src'
import type { WeaponModel } from '../src'
import { modelKit } from '../src/models/kit'

const kit = modelKit(THREE)
const arsenal = createArsenal({ rules: { faults: false } })
const catalogue = arsenal.attachments
const GUNS = ['remington_870', 'mossberg_500', 'mossberg_500_cruiser', 'mossberg_590', 'cbc_pump_military_3_0', 'franchi_spas_12']

const modelOf = (id: string): WeaponModel => {
  const model = buildWeaponModelById(THREE, id, { apart: true })
  if (!model) throw new Error(`no model for ${id}`)
  return model
}
const part = (id: string, mount: MountKind): FittedAttachment => ({ id, mount })
const boxOf = (object: THREE.Object3D, from: THREE.Object3D): THREE.Box3 => {
  from.updateMatrixWorld(true)
  const box = new THREE.Box3()
  object.traverseVisible((node) => {
    if ((node as THREE.Mesh).isMesh) box.union(new THREE.Box3().setFromObject(node))
  })
  return box
}
const muzzleX = (model: WeaponModel): number => {
  model.root.updateMatrixWorld(true)
  return model.parts.muzzle!.getWorldPosition(new THREE.Vector3()).x
}
const hits = (model: WeaponModel): number => coincidentFacesOf(model.root as never, { maxHits: Number.POSITIVE_INFINITY }).length

describe.each(GUNS)('%s takes the accessories of a 12 gauge', (id) => {
  const places = [
    ['red_dot', 'rail_top'],
    ['weapon_light', 'rail_bottom'],
    ['laser_sight', 'rail_right'],
    ['weapon_light', 'rail_right'],
    ['sawn_off_barrel', 'barrel'],
    ['long_barrel', 'barrel'],
  ] as const

  it.each(places)('%s goes on %s', (attachment, mount) => {
    expect(arsenal.canFit(id, attachment, { fitted: [], mount })).toEqual({ ok: true, mount })
  })

  it('keeps the laser out of the forend made for a light', () => {
    expect(arsenal.canFit(id, 'laser_sight', { fitted: [], mount: 'rail_bottom' }).ok).toBe(false)
  })

  it.each([
    ['sawn_off_barrel', 'long_barrel'],
  ])('draws the barrel at its length and moves the muzzle: %s, %s', (short, long) => {
    for (const [swap, sign] of [[short, -1], [long, 1]] as const) {
      const model = modelOf(id)
      const factory = muzzleX(model)
      const rear = boxOf(model.root, model.root).min.x
      const wanted = ATTACHMENTS.find((each) => each.id === swap)!.barrel!.length - model.parts.barrelRun!.length
      const rig = fitAttachmentModels(model, [part(swap, 'barrel')], kit, { catalogue })
      expect(rig.drawn).toEqual([swap])
      expect(Math.sign(wanted)).toBe(sign)
      expect(muzzleX(model) - factory).toBeCloseTo(wanted, 4)
      const box = boxOf(model.root, model.root)
      // the drawn gun ends at its muzzle (the mark is 1 cm ahead): nothing of the old barrel or tube is left past it
      expect(box.max.x).toBeCloseTo(muzzleX(model) - 0.01 * model.inner.scale.x, 2)
      expect(box.min.x).toBeCloseTo(rear, 5)
      for (const mesh of model.parts.barrelRun!.meshes) expect(mesh.visible).toBe(false)
      rig.sync([])
      for (const mesh of model.parts.barrelRun!.meshes) expect(mesh.visible).toBe(true)
      expect(muzzleX(model)).toBeCloseTo(factory, 6)
      rig.dispose()
    }
  })

  it('carries the forend light on the pump and the laser on the tube', () => {
    const model = modelOf(id)
    const rig = fitAttachmentModels(model, [part('weapon_light', 'rail_bottom'), part('laser_sight', 'rail_right')], kit, { catalogue })
    const light = rig.piece('weapon_light')!.model.object
    const laser = rig.piece('laser_sight')!.model.object
    expect(light.parent).toBe(model.parts.pump)
    expect(laser.parent).toBe(model.root)
    const at = (object: THREE.Object3D): number => boxOf(object, model.root).min.x
    const before = [at(light), at(laser)]
    model.parts.pump!.position.x -= 0.08
    expect(at(light) - before[0]!).toBeCloseTo(-0.08 * model.inner.scale.x, 5)
    expect(at(laser)).toBeCloseTo(before[1]!, 6)
    // each touches what carries it
    model.parts.pump!.position.x = 0
    expect(boxOf(light, model.root).intersectsBox(boxOf(model.parts.pump!.children[0]!, model.root))).toBe(true)
    rig.dispose()
  })

  it('adds no coincident faces with each of them on (CLAUDE.md §13)', { timeout: 120000 }, () => {
    const bare = hits(modelOf(id))
    for (const fitted of [
      [part('red_dot', 'rail_top'), part('weapon_light', 'rail_bottom'), part('laser_sight', 'rail_right')],
      [part('sawn_off_barrel', 'barrel'), part('weapon_light', 'rail_right')],
      [part('long_barrel', 'barrel')],
    ]) {
      const model = modelOf(id)
      const rig = fitAttachmentModels(model, fitted, kit, { catalogue })
      expect(hits(model), fitted.map((each) => each.id).join()).toBeLessThanOrEqual(bare)
      rig.dispose()
    }
  })
})
