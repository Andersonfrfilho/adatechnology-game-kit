import { doubleActionSecondsOf, CALIBERS, HANDGUNS, WEAPONS, handgunOf } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { buildWeaponModelById } from '../src'
import type { WeaponModel } from '../src'
import { strokeOf } from '../src/animation/context'
import { createSidearmFire } from '../src/fx/sidearm-fire'
import { sightLineOf } from '../src/models/sight-line'

/** Every handgun of the arsenal against its contract (`HANDGUNS`): a new one that breaks any of these does not come in. */
const FRAME = 1 / 240
/** How much of the length of a piece of the slide must touch something else of the gun, and how near is touching, metres. */
const SUPPORTED = 0.7
const RESTS_WITHIN = 0.0015
const SLICES = 10
const handguns = WEAPONS.flatMap((def) => {
  const family = buildWeaponModelById(THREE, def.id)?.parts.family
  return def.action.kind === 'firearm' && (family === 'pistol' || family === 'revolver') ? [{ id: def.id, family, caliber: def.action.caliber }] : []
})
const pistols = handguns.filter(({ family }) => family === 'pistol')
const modelOf = (id: string): WeaponModel => buildWeaponModelById(THREE, id)!
const isUnder = (object: THREE.Object3D | null, root: THREE.Object3D): boolean => object !== null && (object === root || isUnder(object.parent, root))
const meshesOf = (root: THREE.Object3D): THREE.Mesh[] => {
  const found: THREE.Mesh[] = []
  root.traverseVisible((object) => void ((object as THREE.Mesh).isMesh && found.push(object as THREE.Mesh)))
  return found
}

describe('every handgun keeps its contract', () => {
  it('has one, and no contract is of a gun that does not exist', () => {
    expect(handguns.length).toBeGreaterThan(20)
    expect(handguns.filter(({ id }) => !handgunOf(id)).map(({ id }) => id)).toEqual([])
    expect(Object.keys(HANDGUNS).filter((id) => !handguns.some((gun) => gun.id === id))).toEqual([])
  })

  it.each(handguns)('$id: a hammer is drawn if, and only if, it is exposed', ({ id }) => {
    expect(Boolean(modelOf(id).parts.hammer)).toBe(handgunOf(id)!.hammer === 'exposed')
  })

  it.each(handguns)('$id: nothing covers the sights, the hammer down or back', ({ id }) => {
    const model = modelOf(id)
    expect(sightLineOf(THREE, model).slope).toBeLessThan(0.001)
    if (!model.parts.hammer) return
    model.parts.hammer.rotation.z += model.parts.hammerBack ?? 0.85
    expect(sightLineOf(THREE, model).slope, 'cocked').toBeLessThan(0.001)
  })

  // the hands are set by the trigger (`DIGIT`): an origin at its top put the whole hand 9.5 mm too high on one pistol
  it.each(pistols)('$id: its trigger is measured from its middle', ({ id }) => {
    const { root, parts } = modelOf(id)
    root.updateMatrixWorld(true)
    const middle = new THREE.Box3().setFromObject(parts.trigger!).getCenter(new THREE.Vector3())
    expect(middle.distanceTo(parts.trigger!.getWorldPosition(new THREE.Vector3()))).toBeLessThan(0.005)
  })

  // as measured when the still parts were joined: 19 to 23 draw calls; ninety to a hundred and fifty before
  it.each(handguns)('$id: draws in few calls', ({ id }) => {
    expect(meshesOf(modelOf(id).root).length).toBeLessThanOrEqual(30)
  })

  it.each(pistols)('$id: the slide clears the whole round and the barrel stays with the frame', ({ id, caliber }) => {
    const { parts } = modelOf(id)
    const round = CALIBERS.find((entry) => entry.id === caliber)!.cartridge!.overallLength / 1000
    expect(parts.stroke).toBeGreaterThan(round)
    expect(parts.barrel).toBeDefined()
    expect(isUnder(parts.barrel!, parts.slide!)).toBe(false)
  })

  it.each(pistols)('$id: no piece of the slide hangs in the air', ({ id }) => {
    const model = buildWeaponModelById(THREE, id, { apart: true })!
    model.root.updateMatrixWorld(true)
    const boxes = meshesOf(model.root).map((mesh) => ({ mesh, box: new THREE.Box3().setFromObject(mesh) }))
    const point = new THREE.Vector3()
    const loose: string[] = []
    for (const mesh of meshesOf(model.parts.slide!)) {
      const { min, max } = boxes.find((entry) => entry.mesh === mesh)!.box
      const others = boxes.filter((entry) => entry.mesh !== mesh)
      // along the piece, slice by slice: a slice that touches nothing at any height or side is in the air
      let held = 0
      for (let i = 0; i < SLICES; i++) {
        const across = [0, 0.5, 1].flatMap((up) => [0, 0.5, 1].map((side) => point.set(min.x + ((i + 0.5) / SLICES) * (max.x - min.x), min.y + up * (max.y - min.y), min.z + side * (max.z - min.z)).clone()))
        if (across.some((at) => others.some(({ box }) => box.distanceToPoint(at) < RESTS_WITHIN))) held++
      }
      if (held / SLICES < SUPPORTED) loose.push(`x ${min.x.toFixed(3)}..${max.x.toFixed(3)} y ${min.y.toFixed(3)}`)
    }
    expect(loose).toEqual([])
  })

  it.each(handguns)('$id: a shot drops the hammer and works the mechanism', ({ id, family }) => {
    const { parts } = modelOf(id)
    const contract = handgunOf(id)!
    const fire = createSidearmFire(parts, contract)
    const rest = parts.slide?.position.x ?? 0
    const down = parts.hammer?.rotation.z ?? 0
    const step = (fired = 0, last = false): void => fire.update(FRAME, { fired, last, handled: false })
    step()
    if (parts.hammer) expect(parts.hammer.rotation.z > down + 0.5).toBe(contract.ready === 'cocked')
    let farthest = 0, highest = 0, lowest = Infinity
    // a double action has its hammer taken back by the pull, before the shot
    if (doubleActionSecondsOf(contract) > 0) {
      for (let share = 0; share <= 0.8; share += 0.2) {
        fire.update(FRAME, { fired: 0, last: false, handled: false, pulling: share })
        highest = Math.max(highest, (parts.hammer?.rotation.z ?? 0) - down)
      }
    }
    step(1)
    for (let i = 0; i < 60; i++) {
      step()
      farthest = Math.min(farthest, (parts.slide?.position.x ?? 0) - rest)
      highest = Math.max(highest, (parts.hammer?.rotation.z ?? 0) - down)
      if (i > 2 && i < 20) lowest = Math.min(lowest, (parts.hammer?.rotation.z ?? 0) - down)
    }
    if (family === 'pistol') {
      expect(farthest).toBeLessThan(strokeOf(parts) * 0.85)
      expect(parts.slide!.position.x).toBeCloseTo(rest, 6)
    }
    if (parts.hammer) {
      expect(highest).toBeGreaterThan(0.5)
      expect(lowest).toBeLessThan(0.2)
      // the slide has cocked a pistol for the next shot; a revolver's hammer stays down
      expect(fire.cocked).toBe(family === 'pistol')
      expect(parts.hammer.rotation.z - down > 0.5).toBe(family === 'pistol')
    }
    if (family === 'pistol') {
      step(1, true)
      for (let i = 0; i < 60; i++) step()
      expect(parts.slide!.position.x - rest, 'open after the last round').toBeLessThan(strokeOf(parts) * 0.8)
    }
  })
})
