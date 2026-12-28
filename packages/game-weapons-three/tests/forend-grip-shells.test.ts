import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { coincidentFacesOf } from '@adatechnology/game-shapes-three'
import { ATTACHMENTS, canFit, createArsenal } from '@adatechnology/game-weapons'
import type { FittedAttachment } from '@adatechnology/game-weapons'
import { buildWeaponModelById, fitAttachmentModels } from '../src'
import type { WeaponModel } from '../src'
import { PUMP_TRAVEL } from '../src/animation/context'
import { modelKit } from '../src/models/kit'

const kit = modelKit(THREE)
const arsenal = createArsenal({ rules: { faults: false } })
const catalogue = arsenal.attachments
const FORENDS = ATTACHMENTS.filter((part) => part.model === 'forend_grip_shells')
const HOSTS = [['remington_870', 'forend_grip_shells'], ['mossberg_500', 'forend_grip_shells_mossberg'], ['mossberg_590', 'forend_grip_shells_mossberg']] as const
const on = (id: string): FittedAttachment => ({ id, mount: 'rail_bottom' })
const SLING: FittedAttachment = { id: 'sling', mount: 'sling' }

const build = (weapon: string): WeaponModel => buildWeaponModelById(THREE, weapon)!
const rigged = (weapon: string, parts: readonly FittedAttachment[]) => {
  const model = build(weapon)
  return { model, rig: fitAttachmentModels(model, parts, kit, { catalogue }) }
}
const verticesOf = (root: THREE.Object3D): THREE.Vector3[] => {
  root.updateWorldMatrix(true, true)
  const found: THREE.Vector3[] = []
  root.traverse((object) => {
    const mesh = object as THREE.Mesh
    if (!mesh.isMesh) return
    const position = mesh.geometry.getAttribute('position')
    for (let i = 0; i < position.count; i++) found.push(new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld))
  })
  return found
}

describe('the forend with a vertical grip and five shells', () => {
  it('goes on the 870 and the Mossbergs it is made for, and on no other weapon', () => {
    const takes = [...arsenal.weapons.keys()].flatMap((weapon) => FORENDS.filter((part) => arsenal.canFit(weapon, part.id, { fitted: [] }).ok).map((part) => [weapon, part.id]))
    expect(takes.sort()).toEqual(HOSTS.map((host) => [...host]).sort())
  })

  it('takes the place of the forend light, and the light takes its place', () => {
    for (const [weapon, id] of HOSTS) {
      const def = arsenal.weapons.get(weapon)!
      expect(canFit(def, catalogue.get('weapon_light')!, [on(id)], { caliber: null, catalogue }, 'rail_bottom'), weapon).toEqual({ ok: false, reason: 'occupied' })
      expect(arsenal.canFit(weapon, id, { fitted: [on('weapon_light')] }).ok, weapon).toBe(false)
    }
  })

  it('hides the factory forend, rides on the pump and gives everything back when it comes off', () => {
    for (const [weapon, id] of HOSTS) {
      const { model, rig } = rigged(weapon, [SLING])
      const factory = model.parts.forend!.meshes
      const places = () => JSON.stringify([model.parts.places?.sling, model.parts.places?.rail_right])
      const before = places()
      rig.sync([SLING, on(id)])
      expect(rig.drawn, weapon).toContain(id)
      expect(factory.every((mesh) => !mesh.visible), weapon).toBe(true)
      expect(rig.piece(id)!.model.object.parent, weapon).toBe(model.parts.pump)
      expect(places(), weapon).not.toBe(before)
      rig.sync([SLING])
      expect(factory.every((mesh) => mesh.visible), weapon).toBe(true)
      expect(model.parts.forendGrip, weapon).toBeUndefined()
      expect(places(), weapon).toBe(before)
    }
  })

  it('keeps the tube, the barrel and the receiver clear over the whole travel of the pump', () => {
    for (const [weapon, id] of HOSTS) {
      const { model, rig } = rigged(weapon, [on(id)])
      const { tube, barrelY, receiverEnd } = model.parts.forend!
      const object = rig.piece(id)!.model.object
      for (const travel of [0, PUMP_TRAVEL / 2, PUMP_TRAVEL]) {
        model.parts.pump!.position.x = travel
        const points = verticesOf(object).map((point) => model.inner.worldToLocal(point))
        expect(Math.min(...points.map((p) => Math.hypot(p.y - tube.y, p.z))), weapon).toBeGreaterThanOrEqual(tube.radius + 0.001)
        expect(Math.min(...points.map((p) => Math.hypot(p.y - barrelY, p.z))), weapon).toBeGreaterThanOrEqual(model.parts.frames!.barrelRadius)
        expect(Math.min(...points.map((p) => p.x)), weapon).toBeGreaterThanOrEqual(receiverEnd)
      }
    }
  })

  it('leaves the light on the tube clear of it', () => {
    for (const [weapon, id] of HOSTS) {
      const { rig, model } = rigged(weapon, [on(id), { id: 'weapon_light', mount: 'rail_right' }])
      model.root.updateMatrixWorld(true)
      const boxOf = (part: string) => new THREE.Box3().setFromObject(rig.piece(part)!.model.object)
      expect(boxOf('weapon_light').intersectsBox(boxOf(id)), weapon).toBe(false)
    }
  })

  it('carries five shells, each hidden on its own, and says where its handle is', () => {
    const { model } = rigged('remington_870', [on('forend_grip_shells')])
    const grip = model.parts.forendGrip!
    expect(grip.shells).toHaveLength(5)
    expect(new Set(grip.shells).size).toBe(5)
    grip.shells[2]!.visible = false
    expect(grip.shells.map((shell) => shell.visible)).toEqual([true, true, false, true, true])
    expect(grip.length).toBeCloseTo(0.102, 3)
    expect(grip.sections.length).toBeGreaterThan(10)
  })

  it('holds the shells from just past the rear of the forend, as the reference photo does', () => {
    for (const [weapon, id] of HOSTS) {
      const { model } = rigged(weapon, [on(id)])
      // the first of the five sleeves is centred half a pitch (12 mm) past the start of the holder
      expect(Math.min(...model.parts.forendGrip!.shells.map((shell) => shell.position.x)), weapon).toBeLessThan(0.025)
    }
  })

  it('keeps its own materials when the stock and finish change under it', () => {
    const { model, rig } = rigged('remington_870', [on('forend_grip_shells')])
    const materials = () => {
      const found: THREE.Material[] = []
      rig.piece('forend_grip_shells')!.model.object.traverse((o) => void ((o as THREE.Mesh).isMesh && found.push((o as THREE.Mesh).material as THREE.Material)))
      return found
    }
    const before = materials()
    rig.sync([on('forend_grip_shells'), { id: 'stock_870_pistol_synthetic', mount: 'stock' }])
    expect(materials()).toEqual(before)
    expect(model.parts.forend!.meshes.every((mesh) => !mesh.visible)).toBe(true)
  })

  it('has no face coinciding with another', () => {
    for (const [weapon, id] of HOSTS) expect(coincidentFacesOf(rigged(weapon, [on(id), SLING]).model.root), weapon).toEqual([])
  })
})
