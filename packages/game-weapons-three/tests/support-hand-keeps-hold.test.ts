import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'

import { buildWeaponModelById, hasWeaponModel } from '../src/models'
import { feedSourceOf } from '../src/fx/reload-feed'
import { holdOfModel } from '../src/fx/hand-hold'
import { arsenal, disposeRooms, keyR, setupWithBody, step } from './support/reload-room'

afterEach(disposeRooms)

// A gun the shooting hand loads round by round (a pump or a lever shotgun, a bolt rifle, the MGL, a double barrel): the supporting hand keeps its hold on the forend, the pump or the fore
// grip while the other goes to the belt for each round, as a real shooter's does. Owner, 2026-12-03, CBC Pump: "na recarga as duas mãos somem por um momento"; the supporting hand was pulled
// toward the hand at the belt by the reach kept between the two (`limitSupportSpan`), and dropped 20 cm off the pump at every shell.

/** How far (m) the supporting hand may move, in the gun's own frame, while the other is at the body. */
const KEEPS_HOLD = 0.01
/** The shooting hand is away from the grip (fetching a round) once this far (m) from where it holds it. */
const AWAY = 0.05
const FRAMES = 60 * 3

const FED_BY_SHOOTING_HAND = [...arsenal.weapons.values()]
  .filter((def) => hasWeaponModel(def.id))
  .map((def) => def.id)
  .filter((id) => {
    const model = buildWeaponModelById(THREE, id)!
    new THREE.Group().add(model.root)
    const source = feedSourceOf(model, id)
    return source?.hand === 'R' && source.item === 'round' && holdOfModel(THREE, model, 1).left !== null
  })

const viewmodelRoot = (scene: THREE.Object3D): THREE.Object3D | undefined => scene.getObjectByName('weapon-viewmodel')?.children.find((child) => child.children.length > 0)?.children[0]

describe('the supporting hand keeps its hold while the shooting hand loads round by round', () => {
  it('the catalogue has such guns', () => expect(FED_BY_SHOOTING_HAND.length).toBeGreaterThan(8))
  for (const view of ['first', 'third'] as const) {
    it.each(FED_BY_SHOOTING_HAND)(`${view} person, %s: the supporting hand stays where it holds the gun`, (id) => {
      const { room, last } = setupWithBody(view)
      room.setTool(id)
      step(room, 40)
      for (let n = 0; room.tool.ammo > 0 && n < 120; n++) {
        room.use()
        step(room, 12)
      }
      step(room, 90)
      const local = (root: THREE.Object3D, position: readonly number[]): THREE.Vector3 => root.worldToLocal(new THREE.Vector3(position[0], position[1], position[2]))
      const rootAtRest = viewmodelRoot(room.scene)!
      rootAtRest.updateWorldMatrix(true, false)
      const rest = last().targets!
      const restR = local(rootAtRest, rest.R!.position)
      const restL = local(rootAtRest, rest.L!.position)
      keyR()
      let worst = 0
      let away = 0
      for (let frame = 0; frame < FRAMES; frame++) {
        room.update(1 / 60)
        const targets = last().targets
        const root = viewmodelRoot(room.scene)
        if (!targets?.R || !targets.L || !root) continue
        root.updateWorldMatrix(true, false)
        if (local(root, targets.R.position).distanceTo(restR) < AWAY) continue
        away++
        worst = Math.max(worst, local(root, targets.L.position).distanceTo(restL))
      }
      expect(away, `${id}: the shooting hand never left the grip for a round`).toBeGreaterThan(0)
      expect(worst, `${id}: the supporting hand moved ${(worst * 100).toFixed(1)} cm off its hold while the other loaded`).toBeLessThanOrEqual(KEEPS_HOLD)
    }, 120_000)
  }
})
