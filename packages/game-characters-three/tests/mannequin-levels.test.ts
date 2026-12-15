import { skeleton as pure } from '@adatechnology/game-characters'
import { createTestRoom } from '@adatechnology/game-test-room'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { BODY_LEVELS, createMannequin } from '../src/mannequin'
import type { BoneInfo } from '../src/mannequin'
import { MANNEQUIN_AREA_ID, createMannequinTestModule } from '../src/testing'
import { CHILD_PRESET, MANNEQUIN_ROW } from './helpers/mannequin-row'
import { roomPhysics } from './support/room-physics'

const stubRenderer = (): THREE.WebGLRenderer => {
  const dom = document.createElement('canvas')
  return { domElement: dom, shadowMap: { enabled: false, type: 0 }, setSize: () => undefined, setPixelRatio: () => undefined, render: () => undefined, dispose: () => undefined } as unknown as THREE.WebGLRenderer
}

/**
 * The levels of the body (spec 027, niveis-musculos-orgaos.md): skin, translucent skin, skeleton. The bones are drawn from the pure skeleton only: one for each segment a joint carries and for
 * each link that is not a main child, the skull; each is a child of the node of the joint it starts at.
 */
const { bodyMeasuresOf, buildSkeleton, createPosedSkeleton, createPose, poseSkeleton } = pure
const skeletonOf = (id: string): pure.Skeleton => {
  const body = MANNEQUIN_ROW.find((b) => b.id === id)!
  return buildSkeleton(bodyMeasuresOf({ stature: body.stature, sex: body.sex, age: body.age, build: body.build, muscularity: body.muscularity }))
}
const restOf = (skeleton: pure.Skeleton) => {
  const posed = createPosedSkeleton(skeleton)
  poseSkeleton(skeleton, createPose(skeleton), posed)
  return posed
}
const bonesOf = (root: THREE.Object3D): THREE.Mesh[] => {
  const found: THREE.Mesh[] = []
  root.traverse((object) => {
    if ((object as THREE.Mesh).isMesh && object.userData.bone) found.push(object as THREE.Mesh)
  })
  return found
}

describe('body levels', () => {
  it('are skin, translucent skin and skeleton, from opaque to bare', () => {
    expect(BODY_LEVELS.map((level) => level.id)).toEqual(['skin', 'skin_translucent', 'skeleton'])
    const opacities = BODY_LEVELS.map((level) => level.skin)
    expect(opacities).toEqual([...opacities].sort((a, b) => b - a))
    expect(opacities[0]).toBe(1)
    expect(opacities.at(-1)).toBe(0)
    expect(BODY_LEVELS.map((level) => level.bones)).toEqual([false, true, true])
  })

  it('the bench slider walks them in order, on the stage and on the row', () => {
    const module = createMannequinTestModule({ child: CHILD_PRESET })
    const control = module.controls!('pt-BR').find((c) => c.id === 'level')!
    const room = createTestRoom({ physics: roomPhysics(), THREE, container: document.body.appendChild(document.createElement('div')), locale: 'pt-BR', catalog: [], renderer: stubRenderer(), ui: false })
    expect(room.loadModule(module as never).problems).toEqual([])
    room.openArea(MANNEQUIN_AREA_ID)
    const ids = BODY_LEVELS.map((level) => level.id)
    for (const [index, id] of ids.entries()) {
      room.bench()!.set('level', index)
      expect([module.stage!.level, ...module.row.map((m) => m.level)], id).toEqual(Array(1 + module.row.length).fill(id))
    }
    room.bench()!.set('level', 0)
    module.select('run')
    expect(module.stage!.level, 'a rebuilt stage keeps the level').toBe('skin')
    room.bench()!.set('level', 2)
    module.setBody('thin_f')
    expect(module.stage!.level, 'a rebuilt stage keeps the level').toBe('skeleton')
    expect(control).toMatchObject({ kind: 'number', min: 0, max: BODY_LEVELS.length - 1, step: 1, default: 0 })
  })

  it('the bones follow the pose: each main bone stays between the two joints it joins, in the walk', () => {
    const skeleton = skeletonOf('average_m')
    const mannequin = createMannequin(skeleton, { THREE })
    mannequin.setLevel('skeleton')
    const compiled = pure.compileSequence(skeleton, pure.DEMO_SEQUENCES.find((s) => s.id === 'walk')!)
    const pose = createPose(skeleton)
    const posed = createPosedSkeleton(skeleton)
    pure.sampleSequence(compiled, 0.37 * compiled.sequence.duration, pose)
    poseSkeleton(skeleton, pose, posed)
    mannequin.apply(posed)
    mannequin.root.updateMatrixWorld(true)
    const between = bonesOf(mannequin.root).filter((bone) => (bone.userData.bone as BoneInfo).to !== null && !/toes|ankle>/.test(bone.name))
    expect(between.length).toBeGreaterThan(40)
    const a = new THREE.Vector3()
    const b = new THREE.Vector3()
    const centre = new THREE.Vector3()
    for (const bone of between) {
      const info = bone.userData.bone as BoneInfo
      mannequin.nodes.get(info.joint)!.getWorldPosition(a)
      mannequin.nodes.get(info.to!)!.getWorldPosition(b)
      bone.getWorldPosition(centre)
      expect(centre.distanceTo(a.add(b).multiplyScalar(0.5)), bone.name).toBeLessThan(1e-6)
    }
    mannequin.dispose()
  })

  it('at the bones level every joint but the eyes has its bone, drawn from the joint it starts at', () => {
    for (const id of ['child', 'average_f', 'full_m']) {
      const skeleton = skeletonOf(id)
      const mannequin = createMannequin(skeleton, { THREE })
      expect(bonesOf(mannequin.root), 'no bones before a level shows them').toHaveLength(0)
      mannequin.setLevel('skeleton')
      const bones = bonesOf(mannequin.root)
      const named = new Set(bones.flatMap((bone) => [(bone.userData.bone as BoneInfo).joint, (bone.userData.bone as BoneInfo).to]))
      expect(skeleton.defs.map((def) => def.id).filter((joint) => !joint.startsWith('eye') && !named.has(joint)), `${id}: joints without a bone`).toEqual([])
      for (const bone of bones) {
        expect(bone.visible).toBe(true)
        expect(bone.parent, bone.name).toBe(mannequin.nodes.get((bone.userData.bone as BoneInfo).joint))
      }
      mannequin.setLevel('skin')
      expect(bones.every((bone) => !bone.visible)).toBe(true)
      mannequin.dispose()
    }
  })

  it('the bones stay inside the skin at rest, at the skin and the joints of the build', () => {
    const direction = new THREE.Vector3(0.31, 0.77, 0.55).normalize()
    for (const id of ['child', 'thin_m', 'average_f', 'full_m']) {
      const skeleton = skeletonOf(id)
      const mannequin = createMannequin(skeleton, { THREE })
      mannequin.setLevel('skeleton')
      mannequin.apply(restOf(skeleton))
      mannequin.root.updateMatrixWorld(true)
      // what encloses space: the skin and the joint pieces, every piece a closed surface (counted from both faces)
      // (the two halves of the head are one surface cut open: counted together; so are the trunk's pieces and the upper arms, whose sleeves close the thoracic piece's armholes)
      const enclosing: THREE.Mesh[][] = []
      const head: THREE.Mesh[] = []
      const trunk: THREE.Mesh[] = []
      mannequin.root.traverse((object) => {
        const piece = object as THREE.Mesh
        if (!piece.isMesh || piece.userData.bone || !/^(skin|joint):|^(cranium|jaw)$/.test(piece.name)) return
        const proxy = new THREE.Mesh(piece.geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))
        proxy.matrixWorld.copy(piece.matrixWorld)
        if (/^(cranium|jaw)$/.test(piece.name)) head.push(proxy)
        else if (/^skin:(pelvis|thoracic|upperArm)$/.test(piece.name)) trunk.push(proxy)
        else enclosing.push([proxy])
      })
      enclosing.push(head, trunk)
      expect(enclosing.length).toBeGreaterThan(30)
      const raycaster = new THREE.Raycaster()
      const outside: string[] = []
      const point = new THREE.Vector3()
      for (const bone of bonesOf(mannequin.root)) {
        const position = bone.geometry.getAttribute('position')
        let leaks = 0
        for (let v = 0; v < position.count; v++) {
          point.fromBufferAttribute(position, v).multiplyScalar(0.97).applyMatrix4(bone.matrixWorld)
          raycaster.set(point, direction)
          const inside = enclosing.some((pieces) => pieces.reduce((n, piece) => n + raycaster.intersectObject(piece, false).length, 0) % 2 === 1)
          if (!inside) leaks++
        }
        if (leaks > 0) outside.push(`${bone.name}: ${leaks}/${position.count}`)
      }
      expect(outside, `${id}: bone vertices outside the skin`).toEqual([])
      mannequin.dispose()
    }
  })
})
