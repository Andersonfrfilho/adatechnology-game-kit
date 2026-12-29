import { createArsenal } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { buildWeaponModelById } from '../src/models'
import { fitAttachmentModels } from '../src/models/attachments/fit'
import { modelKit } from '../src/models/kit'

const kit = modelKit(THREE)
const { attachments: catalogue, weapons } = createArsenal()
/** Every weapon that ships with something on folding legs. */
const GUNS = [...weapons.values()].filter(({ fitted }) => fitted?.some(({ id }) => catalogue.get(id)?.legs))

const legsOf = (root: THREE.Object3D): THREE.Object3D[] => {
  const legs: THREE.Object3D[] = []
  root.traverse((node) => void (node.name === 'bipod-leg' && legs.push(node)))
  return legs
}
/** How far under its hinge each foot is, metres. */
const drops = (root: THREE.Object3D): number[] => {
  root.updateWorldMatrix(true, true)
  return legsOf(root).map((leg) => leg.getWorldPosition(new THREE.Vector3()).y - new THREE.Box3().setFromObject(leg).min.y)
}

/** How far apart the feet are, over how far apart the hinges are, metres. */
const spread = (root: THREE.Object3D): number => {
  root.updateWorldMatrix(true, true)
  const [a, b] = legsOf(root).map((leg) => ({ hinge: leg.getWorldPosition(new THREE.Vector3()).z, foot: new THREE.Box3().setFromObject(leg.children.at(-1)!).getCenter(new THREE.Vector3()).z }))
  return (b!.foot - a!.foot) * Math.sign(b!.hinge - a!.hinge) - Math.abs(b!.hinge - a!.hinge)
}

it('finds the weapons that ship with a bipod', () => expect(GUNS.length).toBeGreaterThan(15))

describe.each(GUNS.map((def) => [def.id, def] as const))('the bipod of the %s', (id, def) => {
  it('is folded until it is put out, two legs that then reach down, and folds again', () => {
    const model = buildWeaponModelById(THREE, id)!
    const { root } = model
    expect(legsOf(root)).toHaveLength(2)
    for (const drop of drops(root)) expect(drop).toBeLessThan(0.05)
    const list = (on: boolean) => def.fitted!.map((part) => (catalogue.get(part.id)?.legs ? { ...part, on } : part))
    const rig = fitAttachmentModels(model, list(false), kit, { catalogue, areBeamsOn: () => false })
    for (const drop of drops(root)) expect(drop).toBeLessThan(0.05)
    rig.sync(list(true))
    for (const drop of drops(root)) expect(drop).toBeGreaterThan(0.12)
    expect(spread(root), 'the legs cross').toBeGreaterThan(0.04)
    rig.sync(list(false))
    for (const drop of drops(root)) expect(drop).toBeLessThan(0.05)
  })
})
