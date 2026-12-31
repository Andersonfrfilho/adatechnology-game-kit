import { coincidentFacesOf } from '@adatechnology/game-shapes-three'
import { createArsenal } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { fitAttachmentModels } from '../src/models/attachments/fit'
import { modelKit } from '../src/models/kit'
import { buildWeaponModelById } from '../src/models'

const kit = modelKit(THREE)
const arsenal = createArsenal()
const catalogue = arsenal.attachments
/** Every accessory of the carbine whose size was read somewhere (`dims` with a `source`; the forends of the 12 gauge have their own tests) and what the drawing may miss it by, metres. */
const SIZED = [...catalogue.values()].filter(({ id, source, dims, kind }) => source !== undefined && dims !== undefined && ['grip', 'optic', 'laser'].includes(kind) && arsenal.canFit('colt_m4a1', id, { fitted: [] }).ok)
const OFF = 0.006

const drawn = (id: string, mount: string, on = false) => {
  const model = buildWeaponModelById(THREE, 'colt_m4a1')!
  // what comes on the gun is off it: the place is this one's
  const rig = fitAttachmentModels(model, [{ id, mount: mount as never, on }], kit, { catalogue })
  model.root.updateMatrixWorld(true)
  const piece = model.root.getObjectByName(`attachment:${id}`)!
  const box = new THREE.Box3()
  piece.traverseVisible((node) => {
    const mesh = node as THREE.Mesh
    if (mesh.isMesh && mesh.castShadow) box.union(new THREE.Box3().setFromObject(mesh))
  })
  return { model, rig, size: box.getSize(new THREE.Vector3()), box }
}

describe('an accessory with its size read somewhere', () => {
  it('the list is not empty', () => expect(SIZED.length).toBeGreaterThanOrEqual(4))

  it.each(SIZED.flatMap(({ id, mounts }) => mounts.map((mount) => [id, mount] as const)))('%s on %s is drawn that big, with no face over another', (id, mount) => {
    const { dims } = catalogue.get(id)!
    const { model, size } = drawn(id, mount)
    // a grip's length is how far it hangs, any other's how far it goes along the gun
    const hangs = catalogue.get(id)!.legs !== undefined
    expect(Math.abs((hangs ? size.y : size.x) - dims!.length)).toBeLessThan(OFF)
    const across = [size.y, size.z].sort((a, b) => a - b), wanted = [dims!.width!, dims!.height ?? size.y].sort((a, b) => a - b)
    if (dims!.height !== undefined) for (const i of [0, 1] as const) expect(Math.abs(across[i]! - wanted[i]!), `${across} for ${wanted}`).toBeLessThan(OFF)
    expect(coincidentFacesOf(model.root as never, { maxHits: 5 }).map(({ point, normal, area }) => `${point.map((n) => n.toFixed(3))} ${normal.map((n) => n.toFixed(1))} ${(area * 1e4).toFixed(2)}`)).toEqual([])
  })

  it('the legs of the grip come out to their height and their width, and go back in', () => {
    const { legs } = catalogue.get('grip_bipod')!
    const { size, rig, model } = drawn('grip_bipod', 'rail_bottom', true)
    expect(Math.abs(size.y - legs!.height!)).toBeLessThan(OFF)
    expect(Math.abs(size.z - legs!.width!)).toBeLessThan(2 * OFF)
    rig.sync([{ id: 'grip_bipod', mount: 'rail_bottom', on: false }])
    const shown: THREE.Object3D[] = []
    model.root.getObjectByName('attachment:grip_bipod')!.traverseVisible((node) => void shown.push(node))
    expect(drawn('grip_bipod', 'rail_bottom').size.y).toBeLessThan(0.16)
    expect(shown.length).toBeGreaterThan(5)
  })
})
