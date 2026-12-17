import { skeleton as pure } from '@adatechnology/game-characters'
import { createTestRoom } from '@adatechnology/game-test-room'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { OBSTACLE_MOVE_ID, drawnFrontOf, obstacleBoxesOf, obstacleMoveIdOf } from '../src/test-area/mannequin-obstacle'
import { MANNEQUIN_AREA_ID, createMannequinTestModule } from '../src/testing'
import { CHILD_PRESET } from './helpers/mannequin-row'
import { roomPhysics } from './support/room-physics'

const stubRenderer = (): THREE.WebGLRenderer => {
  const dom = document.createElement('canvas')
  return { domElement: dom, shadowMap: { enabled: false, type: 0 }, setSize: () => undefined, setPixelRatio: () => undefined, render: () => undefined, dispose: () => undefined } as unknown as THREE.WebGLRenderer
}

/** What the page's drawer stands in for: a box on the ground, each with its own geometry and material, so a leak is counted. */
const drawer = { box: (T: typeof THREE, size: { w: number; h: number; d: number }): THREE.Object3D => {
  const mesh = new T.Mesh(new T.BoxGeometry(size.w, size.h, size.d), new T.MeshBasicMaterial())
  mesh.position.y = size.h / 2
  const group = new T.Group()
  group.add(mesh)
  return group
} }

const open = (obstacles: typeof drawer | undefined) => {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'pt-BR', catalog: [], renderer: stubRenderer(), ui: false })
  const module = createMannequinTestModule({ locale: 'en', child: CHILD_PRESET, ...(obstacles ? { obstacles } : {}) })
  expect(room.loadModule(module as never).problems).toEqual([])
  room.openArea(MANNEQUIN_AREA_ID)
  for (let i = 0; i < 5; i++) room.update(1 / 60)
  return { room, module }
}

describe('the obstacle of the mannequin area', () => {
  it('adds the control "Obstáculo" with none, the low box, the parapet, the ledge, the high wall and the beam, only when the page gives it a drawer', () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'pt-BR', catalog: [], renderer: stubRenderer(), ui: false })
    const withDrawer = createMannequinTestModule({ locale: 'pt-BR', child: CHILD_PRESET, obstacles: drawer })
    const without = createMannequinTestModule({ locale: 'pt-BR', child: CHILD_PRESET })
    expect(room.loadModule(withDrawer as never).problems).toEqual([])
    const control = room.bench()!.controls().find((entry) => entry.id === 'obstacle')
    expect(control).toBeDefined()
    expect(control!.name).toBe('Obstáculo')
    expect(control!.kind === 'choice' && control!.options.map((option) => option.id)).toEqual(['none', 'low_box', 'parapet', 'ledge', 'wall', 'beam'])
    const other = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'pt-BR', catalog: [], renderer: stubRenderer(), ui: false })
    expect(other.loadModule(without as never).problems).toEqual([])
    expect(other.bench()!.controls().some((entry) => entry.id === 'obstacle')).toBe(false)
  })

  it('draws the obstacle in the scene, takes it away for none, and releases every geometry and material of the old drawing when it changes or the area closes', () => {
    const { room, module } = open(drawer)
    const released = new Set<unknown>()
    const watch = (): THREE.Object3D => {
      const group = module.obstacleGroup!
      group.traverse((node) => {
        const mesh = node as THREE.Mesh
        if (mesh.geometry) mesh.geometry.addEventListener('dispose', () => released.add(mesh.geometry))
        if (mesh.material) (mesh.material as THREE.Material).addEventListener('dispose', () => released.add(mesh.material))
      })
      return group
    }
    expect(module.obstacleGroup).toBeNull()
    module.setObstacle('low_box')
    const first = watch()
    expect(first.parent).toBe(room.scene)
    let meshes = 0
    first.traverse((node) => (node as THREE.Mesh).isMesh && meshes++)
    expect(meshes).toBe(1)
    module.setObstacle('beam')
    const second = watch()
    expect(first.parent).toBeNull()
    expect(released.size).toBe(2)
    let beamMeshes = 0
    second.traverse((node) => (node as THREE.Mesh).isMesh && beamMeshes++)
    expect(beamMeshes).toBe(2)
    module.setObstacle('none')
    expect(module.obstacleGroup).toBeNull()
    expect(second.parent).toBeNull()
    expect(released.size).toBe(6)
    module.setObstacle('wall')
    const wall = watch()
    room.openArea('__other__')
    expect(wall.parent).toBeNull()
    expect(released.size).toBe(8)
  })

  it('lists the move that crosses the obstacle, plays it, and says the obstacle is too high for the high wall (no animation made up)', () => {
    const { room, module } = open(drawer)
    module.setObstacle('beam')
    expect(module.sequenceIds).not.toContain(OBSTACLE_MOVE_ID)
    for (const t of [0, 1, 3, 5]) {
      module.seek(t)
      room.update(1 / 60)
    }
    expect(['stand', 'crouched', 'steps', 'under the beam', 'stands up']).toContain(room.metrics().module.caption)
    module.setObstacle('wall')
    room.update(1 / 60)
    expect(room.metrics().module.caption).toBe(pure.OBSTACLE_TOO_HIGH.en)
  })

  it('draws a beam as a lintel on one post and the others as one box, in front of the body, each face once', () => {
    const beam = pure.OBSTACLE_PRESETS.find((entry) => entry.id === 'beam')!.obstacle!
    const boxes = obstacleBoxesOf(beam, 0.7)
    expect(boxes).toHaveLength(2)
    expect(boxes[0]).toMatchObject({ y: 1.1, h: 0.2, d: 0.2 })
    expect(boxes[0]!.z).toBeCloseTo(0.8, 9)
    // the post stands beside the lintel, not in it: no two boxes share a face plane over the same area
    expect(Math.abs(boxes[1]!.x) - boxes[1]!.w / 2).toBeGreaterThanOrEqual(beam.width / 2)
    expect(obstacleBoxesOf(pure.OBSTACLE_PRESETS.find((entry) => entry.id === 'low_box')!.obstacle!, 0.3)).toHaveLength(1)
  })

  it('draws the obstacle ahead of a body the move is refused to, never on its feet', () => {
    const child = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.17, sex: 'male', age: 6 }))
    const lowBox = pure.OBSTACLE_PRESETS.find((entry) => entry.id === 'low_box')!
    expect(pure.obstacleMoveOf(child, 'step_over', lowBox.obstacle!).verdict.ok).toBe(false)
    expect(drawnFrontOf(child, lowBox)).toBeCloseTo(0.6, 9)
  })

  it.each([['low_box', 'Step over'], ['parapet', 'Vault'], ['ledge', 'Climb onto'], ['beam', 'Crouch under']] as const)('lists the move the %s allows with the locomotion, by its name', (id, name) => {
    const { room, module } = open(drawer)
    module.setObstacle(id)
    const sequence = room.bench()!.controls().find((entry) => entry.id === 'sequence')!
    const options = (sequence as { readonly options?: readonly { readonly id: string; readonly name: string }[] }).options ?? []
    expect(options.find((option) => option.id === OBSTACLE_MOVE_ID)?.name).toBe(name)
  })

  it.each([['low_box', ['Step over', 'Climb onto']], ['parapet', ['Vault', 'Climb onto']], ['ledge', ['Climb onto']], ['wall', []], ['beam', ['Crouch under']]] as const)(
    'lists every move the %s offers, the climb onto a top a body can stand on among them',
    (id, names) => {
      const { room, module } = open(drawer)
      module.setObstacle(id)
      const sequence = room.bench()!.controls().find((entry) => entry.id === 'sequence')!
      const options = (sequence as { readonly options?: readonly { readonly id: string; readonly name: string }[] }).options ?? []
      expect(options.filter((option) => option.id.startsWith(OBSTACLE_MOVE_ID)).map((option) => option.name)).toEqual(names)
    },
  )

  it('plays the climb onto the parapet (its second move) with its phase captions (named in both languages)', () => {
    const { room, module } = open(drawer)
    module.setObstacle('parapet')
    const parapet = pure.OBSTACLE_PRESETS.find((entry) => entry.id === 'parapet')!
    const id = obstacleMoveIdOf(parapet, 'mantle')
    expect(id).toBe(`${OBSTACLE_MOVE_ID}:mantle`)
    module.select(id)
    const captions = new Set<string>()
    for (let t = 0; t < 5.2; t += 0.25) {
      module.seek(t)
      room.update(1 / 60)
      captions.add(String(room.metrics().module.caption))
    }
    const english = new Set(Object.values(pure.OBSTACLE_CAPTIONS).map((caption) => caption.en))
    expect([...captions].filter((caption) => english.has(caption)).length).toBeGreaterThanOrEqual(4)
    expect(captions.has(pure.OBSTACLE_CAPTIONS['hands on top']!.en)).toBe(true)
    for (const caption of Object.values(pure.OBSTACLE_CAPTIONS)) expect(caption['pt-BR'].length).toBeGreaterThan(0)
  })
})
