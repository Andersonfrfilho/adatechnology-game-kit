import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { neckSharesOf } from '../src/mannequin/anatomy/neck-base'
import { restSkinOf } from '../src/mannequin/anatomy/rest-skin'
import { applyPose, drawnPieces, isInside, mannequinAt, REST, skinSurfaces } from './helpers/anatomy'
import type { PoseAt } from './helpers/anatomy'

/** The neck reaching back over a leaning trunk, and turned to the side. */
const POSES: readonly PoseAt[] = [{ sequence: 'sneak_walk', share: 0.25 }, { sequence: 'stand_to_crouch', share: 0.75 }, { sequence: 'trunk_twist', share: 0.25 }]

describe('anatomy: the base of the neck bends with the skin (neck-base.ts)', () => {
  it.each(['child', 'average_m', 'thin_f'])('%s: the shares are the ones the trunk\'s skin takes, vertex by vertex', async (id) => {
    const { skeleton, mannequin } = await mannequinAt(id, 'skeleton')
    const shares = neckSharesOf(skeleton, restSkinOf(mannequin.root))!
    let trunk!: THREE.Mesh
    mannequin.root.traverse((o) => {
      if (o.name === 'skin:thoracic') trunk = o as THREE.Mesh
    })
    const position = trunk.geometry.getAttribute('position')
    // the seam's ring is the neck's, copied to the trunk as the first pose is applied
    applyPose(skeleton, mannequin, REST)
    const rest = Float32Array.from(position.array)
    const at = (joint: string): THREE.Vector3 => new THREE.Vector3().fromArray(skeleton.reference, skeleton.index.get(joint)! * 3)
    const thorax = at('thoracic')
    for (const pose of POSES) {
      applyPose(skeleton, mannequin, pose)
      const taken = (joint: string): THREE.Matrix4 =>
        mannequin.nodes.get('thoracic')!.matrix.clone().invert().multiply(mannequin.nodes.get(joint)!.matrix).multiply(new THREE.Matrix4().makeTranslation(thorax.clone().sub(at(joint))))
      const neck = taken('neck')
      const head = taken('head')
      let worst = 0
      for (let v = 0; v < position.count; v++) {
        const p = new THREE.Vector3().fromArray(rest, v * 3)
        const height = p.y + thorax.y
        const expected = p.clone().lerp(p.clone().applyMatrix4(neck), shares.neck(height)).lerp(p.clone().applyMatrix4(head), shares.head(height))
        worst = Math.max(worst, expected.distanceTo(new THREE.Vector3().fromBufferAttribute(position, v)))
      }
      expect(worst * 1000, `${pose.sequence}: mm between the law and the skin`).toBeLessThan(0.1)
    }
    mannequin.dispose()
  })

  it('no point of the upper thoracic and lower cervical vertebrae leaves the skin by the neck\'s turn', async () => {
    const { skeleton, mannequin } = await mannequinAt('average_m', 'skeleton')
    const p = new THREE.Vector3()
    for (const pose of POSES) {
      applyPose(skeleton, mannequin, pose)
      const skin = skinSurfaces(mannequin.root)
      for (const piece of drawnPieces(mannequin.root)) {
        if (!['c6', 'c7', 't1', 't2', 't3'].includes(piece.id)) continue
        const position = piece.mesh.geometry.getAttribute('position')
        const out = piece.vertices.filter((v) => !skin.some((s) => isInside(s, p.fromBufferAttribute(position, v).applyMatrix4(piece.mesh.matrixWorld))))
        expect(out, `${piece.id} ${pose.sequence}`).toEqual([])
      }
    }
    mannequin.dispose()
  })
})
