import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'

import { createMannequin } from '../../src/mannequin'
import { createCarryWear } from '../../src/mannequin/carry-wear'
import { createUniform } from '../../src/mannequin/uniform'
import { bakeMannequin } from '../../src/mannequin-gpu/bake'
import { chestFleshGeometry } from '../../src/mannequin-gpu/chest-flesh'
import { HELD_SIDE, chestRimOf } from '../../src/mannequin-gpu/chest-tear'
import { playerSkeletonOf } from '../../src/runtime/player-mannequin'
import { createCrushedHeads } from '../../src/wounds/crushed-heads'

/** The bodies of the catalog that wear, open or lose something: each piece laid on another is built as the rooms build it. */
export type Sex = 'male' | 'female'

const CLOTHES = { upper: 0x6f7d92, lower: 0x4a5568, boots: 0x121316, sleeves: 'long', gloves: 0x17181b } as const
const LOOK = { cloth: 0x5a677b, head: 'cap', radio: true, beltGear: true, kneePads: true, patch: { text: 'P', field: 0x1a2230, border: 0xd8b13a } } as const

/** A uniformed body at rest, with its vest and belt; `isMouthOpen`: at the widest of the jaw's demo. */
export const uniformedBody = (sex: Sex, isMouthOpen = false): THREE.Group => {
  const skeleton = playerSkeletonOf({ sex })
  const mannequin = createMannequin(skeleton, { THREE, chestProfile: 'auto', hair: 'fade', blink: false, coverJoints: 'all', clothes: CLOTHES })
  const posed = pure.createPosedSkeleton(skeleton)
  const pose = pure.createPose(skeleton)
  pure.poseSkeleton(skeleton, pose, posed)
  mannequin.apply(posed)
  createUniform(THREE, mannequin, LOOK)
  const wear = createCarryWear(THREE, mannequin, { vest: { color: 0x3a3e45, dark: 0x26292e, label: 'POL' } })
  wear.vest()
  wear.belt()
  // drawn once more with everything on, as a frame does: what is worn follows the skin
  mannequin.apply(posed)
  if (isMouthOpen) {
    const jaw = pure.compileSequence(skeleton, pure.DEMO_SEQUENCES.find((one) => one.id === 'blink_jaw')!)
    const slot = pure.poseSlot(skeleton, 'jaw', 'flex')
    let widest = 0
    let open = 0
    for (let step = 0; step <= 20; step++) {
      const at = (step / 20) * jaw.sequence.duration
      pure.samplePose(jaw, at, pose)
      if (Math.abs(pose[slot]!) <= widest) continue
      widest = Math.abs(pose[slot]!)
      open = at
    }
    pure.samplePose(jaw, open, pose)
    pure.poseSkeleton(skeleton, pose, posed)
    mannequin.apply(posed)
  }
  mannequin.root.updateMatrixWorld(true)
  return mannequin.root
}

/** A crushed head at rest on the floor. */
export const crushedHead = (): THREE.Group => {
  const scene = new THREE.Group()
  const heads = createCrushedHeads(THREE, scene, 1)
  heads.crush({ x: 0, z: 0, yaw: 0 })
  heads.update(1)
  return scene
}

/** The chest torn open on one side: its flesh and the skin that stays beside it (on the body, or on what came off). */
export const openChest = (sex: Sex, side: 'L' | 'R', isPart: boolean): { readonly root: THREE.Group; readonly flesh: THREE.Mesh; readonly skin: THREE.Mesh } => {
  const baked = bakeMannequin(THREE, playerSkeletonOf({ sex }), { poses: [], levels: [], coverJoints: 'all', chestProfile: 'auto', clothes: { upper: 0x445566, lower: 0x333333 } })
  const index = Array.from(baked.geometry.index!.array)
  const rim = chestRimOf(baked.chest, side, baked.geometry, index)!
  const cut = baked.geometry.getAttribute('gCut').array
  const part = baked.geometry.getAttribute('gPart').array
  const kept: number[] = []
  for (let k = 0; k < index.length; k += 3) {
    const face = index.slice(k, k + 3)
    const isHeld = face.some((v) => part[v] === HELD_SIDE[side])
    if (isHeld ? face.some((v) => cut[v * 3]! > 0 === isPart) : !isPart) kept.push(...face)
  }
  const skinGeometry = new THREE.BufferGeometry()
  skinGeometry.setAttribute('position', baked.geometry.getAttribute('position'))
  skinGeometry.setIndex(kept)
  const skin = new THREE.Mesh(skinGeometry, new THREE.MeshStandardMaterial({ color: 0x445566 }))
  skin.name = 'kept-skin'
  const flesh = new THREE.Mesh(chestFleshGeometry(THREE, baked.chest, rim, baked.geometry, side, isPart), new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide }))
  flesh.name = 'chest-flesh'
  const root = new THREE.Group()
  root.add(flesh, skin)
  return { root, flesh, skin }
}
