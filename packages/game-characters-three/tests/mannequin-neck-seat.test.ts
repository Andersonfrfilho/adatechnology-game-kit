import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createMannequin } from '../src/mannequin'
import { MANNEQUIN_ROW } from './helpers/mannequin-row'

/**
 * The neck comes out of the trunk without a collar (owner's print dono-boca-preta.png, 2026-12-15: "olha esse pescoço", a thick ring at the neck's base). The body's outer
 * surface (the neck's skin and the trunk's, whichever is outside) is read from four sides away from the throat (beside the throat, the side, behind it, the back) by rays down
 * the neck every 2 mm, from under the chin plate to 4 cm under the sternal notch, and the profile may not turn more than `MAX_TURN` between two samples: before, the trapezius'
 * rings ran into a section 8 % inside the neck by a share flat at both ends and crossed the neck's surface still at 60 degrees (63 on the average man at the side), and three
 * of the trunk's rings 2 mm apart at the shoulders' level made a band all round. The throat in front is the neck's (it moves with the head) and is not read here; the child's
 * short neck, where the trunk is drawn in under the face (`insideHead`) and still folds over the neck's side, is the open debt in `OPEN`.
 */
const { bodyMeasuresOf, buildSkeleton, createPose, createPosedSkeleton, poseSkeleton } = pure
/** The largest turn of the profile between two samples 2 mm apart (degrees). */
const MAX_TURN = 50
const STEP = 0.002
const SIDES = { beside: 45, side: 90, behind: 135, back: 180 } as const
/** Open debt, only goes down: the bodies whose neck still folds where it meets the trunk, and why (see the header). */
const OPEN: Readonly<Record<string, string>> = { child: 'the trunk drawn in under the low face (insideHead) folds over the short neck at the side, 155 degrees at C7' }

const skeletonOf = (id: string) => {
  const body = MANNEQUIN_ROW.find((entry) => entry.id === id)!
  return buildSkeleton(bodyMeasuresOf({ stature: body.stature, sex: body.sex, age: body.age, build: body.build, muscularity: body.muscularity }))
}

describe('the neck comes out of the trunk without a collar', () => {
  it.each(MANNEQUIN_ROW.filter((body) => !OPEN[body.id]).map((body) => [body.id] as const))('on "%s", at rest', (id) => {
    const skeleton = skeletonOf(id)
    const mannequin = createMannequin(skeleton, { THREE })
    const posed = createPosedSkeleton(skeleton)
    poseSkeleton(skeleton, createPose(skeleton), posed)
    mannequin.apply(posed)
    mannequin.root.updateMatrixWorld(true)
    const skins: THREE.Mesh[] = []
    mannequin.root.traverse((object) => {
      const mesh = object as THREE.Mesh
      if (!mesh.isMesh || !/^skin:(neck|thoracic)$/.test(mesh.name)) return
      const copy = new THREE.Mesh(mesh.geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))
      copy.matrixAutoUpdate = false
      copy.matrixWorld.copy(mesh.matrixWorld)
      skins.push(copy)
    })
    const at = (joint: string, k: number): number => skeleton.reference[skeleton.index.get(joint)! * 3 + k]!
    const { neckBase } = skeleton.measures.sections.torso
    // from under the chin plate (the face's lowest row, gnathion: above it the head is what shows), down
    const chin = (mannequin.nodes.get('head')!.getObjectByName('cranium') as THREE.Mesh).userData.landmarks.gn as number
    const from = at('head', 1) + chin - 0.005
    const to = neckBase.frontHeight! - 0.04
    const centre = at('neck', 2)
    const ray = new THREE.Raycaster()
    const found: string[] = []
    for (const [name, degrees] of Object.entries(SIDES)) {
      const a = (degrees * Math.PI) / 180
      const profile: { y: number; r: number }[] = []
      for (let y = from; y > to; y -= STEP) {
        ray.set(new THREE.Vector3(Math.sin(a), y, centre + Math.cos(a)), new THREE.Vector3(-Math.sin(a), 0, -Math.cos(a)))
        const hit = ray.intersectObjects(skins, false)[0]
        if (hit) profile.push({ y, r: 1 - hit.distance })
      }
      let worst = { turn: 0, y: 0 }
      for (let i = 1; i < profile.length - 1; i++) {
        const above = Math.atan2(profile[i - 1]!.r - profile[i]!.r, STEP)
        const below = Math.atan2(profile[i]!.r - profile[i + 1]!.r, STEP)
        const turn = (Math.abs(above - below) * 180) / Math.PI
        if (turn > worst.turn) worst = { turn, y: profile[i]!.y }
      }
      if (worst.turn > MAX_TURN) found.push(`${name}: ${worst.turn.toFixed(0)} degrees at ${((worst.y - at('neck', 1)) * 1000).toFixed(0)} mm from C7`)
    }
    mannequin.dispose()
    expect(found).toEqual([])
  })
})
