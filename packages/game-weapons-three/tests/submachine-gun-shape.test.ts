import { SUBMACHINE_GUNS, WEAPONS } from '@adatechnology/game-weapons'
import { coincidentFacesOf, describeCoincidentFaces } from '@adatechnology/game-shapes-three'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { buildWeaponModelById, rigStock } from '../src'
import { MODEL_ENTRIES } from '../src/models'
import { boreOf } from '../src/models/muzzle-bore'
import { strayParts, surfaceOf } from './support/connected-parts'

/** Drawn by a builder of their own before the contract, without its moving pieces: the list only shrinks, as each is redrawn. */
const NOT_REDRAWN: ReadonlySet<string> = new Set(['bt_mp9', 'mp40', 'ppsh_41', 'fn_p90', 'fn_ps90'])
const ownBuilder = Object.keys(SUBMACHINE_GUNS).filter((id) => MODEL_ENTRIES[id] && !['rifle', 'pistol'].includes(MODEL_ENTRIES[id]!.builder))
const redrawn = ownBuilder.filter((id) => !NOT_REDRAWN.has(id))
const METRE = 0.001

const shown = (object: THREE.Object3D | null): boolean => !object || (object.visible && shown(object.parent))
const boxOf = (object: THREE.Object3D): THREE.Box3 => new THREE.Box3().setFromObject(object)

describe('the submachine guns drawn by their own builders', () => {
  it('there are some, and every one not yet redrawn still has a builder of its own', () => {
    expect(redrawn.length).toBeGreaterThan(0)
    expect([...NOT_REDRAWN].filter((id) => !ownBuilder.includes(id))).toEqual([])
  })
})

describe.each(redrawn)('the shape of the %s', (id) => {
  const contract = SUBMACHINE_GUNS[id]!
  const def = WEAPONS.find((weapon) => weapon.id === id)!
  const make = () => {
    const model = buildWeaponModelById(THREE, id, { apart: true })!
    model.root.updateMatrixWorld(true)
    return model
  }

  it('has nothing in the air and no coincident faces', () => {
    const model = buildWeaponModelById(THREE, id)!
    expect(strayParts(model.root)).toEqual([])
    const hits = coincidentFacesOf(model.root as never, { maxHits: Number.POSITIVE_INFINITY })
    expect(hits, describeCoincidentFaces(hits, 6)).toEqual([])
  })

  it('has the length of the weapon, stock out and in', () => {
    const model = make()
    const size = (): number => boxOf(model.root).getSize(new THREE.Vector3()).x
    expect(Math.abs(size() - def.dimensions!.length)).toBeLessThan(2 * METRE)
    expect(Math.abs(model.inner.scale.x - 1)).toBeLessThan(0.01)
    rigStock(THREE, model, def)
    const move = model.parts.stockMove
    if (def.dimensions!.lengthCollapsed === undefined) return expect(move).toBeUndefined()
    expect(move!.kind).toBe(def.stock!.kind === 'retract' ? 'retract' : 'fold')
    model.parts.stock!.position.x += move!.travel
    model.root.updateMatrixWorld(true)
    expect(Math.abs(size() - def.dimensions!.lengthCollapsed)).toBeLessThan(3 * METRE)
  })

  it('has a mouth bored to the calibre and an open ejection port with the bolt behind it', () => {
    const model = make()
    const { muzzle, eject } = model.parts
    const ray = new THREE.Raycaster()
    const mark = muzzle!.getWorldPosition(new THREE.Vector3())
    const radius = Math.min(boreOf(MODEL_ENTRIES[id]!.caliber), model.parts.frames!.barrelRadius - 0.0013)
    expect(model.parts.bore).toBeCloseTo(radius, 5)
    for (const [up, right] of [[0, 0], [radius * 0.8, 0], [-radius * 0.8, 0], [0, radius * 0.8], [0, -radius * 0.8]] as const) {
      ray.set(new THREE.Vector3(mark.x + 0.5, mark.y + up, mark.z + right), new THREE.Vector3(-1, 0, 0))
      const hit = ray.intersectObject(model.root, true).find(({ object }) => shown(object))
      if (hit) expect(mark.x - hit.point.x).toBeGreaterThan(0.022)
    }
    expect(contract.ejects).toBe('right')
    ray.set(eject!.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0, 0.3)), new THREE.Vector3(0, 0, -1))
    const first = ray.intersectObject(model.root, true).find(({ object }) => shown(object))!
    let node: THREE.Object3D | null = first.object
    while (node && node !== model.parts.bolt) node = node.parent
    expect(node).toBe(model.parts.bolt)
  })

  it('has the pieces of its contract, each on its own pivot with its travel', () => {
    const { parts, inner } = make()
    const moving = [parts.mag, parts.trigger, parts.bolt, ...(contract.charging ? [parts.boltHandle] : []), ...(contract.selector ? [parts.selector] : []), ...(contract.release ? [parts.magRelease] : [])]
    for (const part of moving) expect(part).toBeTruthy()
    expect(new Set(moving).size).toBe(moving.length)
    expect(parts.magDrop).toBeGreaterThan(0)
    expect(parts.stroke).toBeGreaterThan(0)
    const sideOf = (part: THREE.Object3D): number => inner.worldToLocal(boxOf(part).getCenter(new THREE.Vector3())).z
    if (contract.charging) {
      expect(contract.charging.side).toBe('left')
      expect(sideOf(parts.boltHandle!)).toBeLessThan(0)
      expect(parts.boltHandlePull!.travel).toBeGreaterThan(0.03)
      expect(parts.boltHandlePull!.turn).toBeGreaterThan(0)
      // pulled back and turned up it is higher and still on the gun
      const low = boxOf(parts.boltHandle!).getCenter(new THREE.Vector3()).y
      parts.boltHandle!.position.x -= parts.boltHandlePull!.travel
      parts.boltHandle!.rotation.x = parts.boltHandlePull!.turn
      inner.updateMatrixWorld(true)
      expect(boxOf(parts.boltHandle!).getCenter(new THREE.Vector3()).y).toBeGreaterThan(low)
    }
    if (contract.selector) {
      expect(sideOf(parts.selector!)).toBeLessThan(contract.selector.place === 'right' ? Infinity : 0)
      if (contract.selector.positions.length === 3) expect(parts.selectorStep).toBeGreaterThan(0)
      // the tail goes down from safe to automatic
      const tail = (turn: number): number => {
        parts.selector!.rotation.z = turn
        inner.updateMatrixWorld(true)
        return boxOf(parts.selector!).getCenter(new THREE.Vector3()).y
      }
      expect(tail(-parts.selectorStep!)).toBeGreaterThan(tail(0))
      expect(tail(0)).toBeGreaterThan(tail(parts.selectorStep!))
    }
    if (contract.release?.kind === 'paddle') {
      const x = (part: THREE.Object3D): number => inner.worldToLocal(boxOf(part).getCenter(new THREE.Vector3())).x
      expect(x(parts.magRelease!)).toBeLessThan(x(parts.mag!))
      expect(parts.magReleaseButton).toBeTruthy()
      expect(sideOf(parts.magReleaseButton!)).toBeGreaterThan(0)
    }
    if (contract.support === 'front_grip') expect(parts.foreGrip).toBeTruthy()
  })

  it('says where the sling goes, on the gun', () => {
    const model = make()
    const sling = model.parts.places!.sling!
    const meshes: THREE.Mesh[] = []
    model.root.traverseVisible((node) => void ((node as THREE.Mesh).isMesh && meshes.push(node as THREE.Mesh)))
    for (const [x, y, z] of [sling.position, sling.secondary!]) {
      const point = model.inner.localToWorld(new THREE.Vector3(x, y, z))
      // a turned shape closes at its axis with triangles of no area, which have no closest point
      const near = Math.min(...meshes.flatMap((mesh) => surfaceOf(mesh).triangles.map((face) => face.closestPointToPoint(point, new THREE.Vector3()).distanceTo(point))).filter(Number.isFinite))
      expect(near).toBeLessThan(0.012)
    }
    expect(sling.position[0]).toBeGreaterThan(sling.secondary![0])
  })
})
