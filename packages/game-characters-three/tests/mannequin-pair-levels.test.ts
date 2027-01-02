import { createTestRoom } from '@adatechnology/game-test-room'
import * as THREE from 'three'
import { beforeAll, describe, expect, it } from 'vitest'

import { BODY_LEVELS } from '../src/mannequin'
import { MANNEQUIN_AREA_ID, createMannequinTestModule } from '../src/testing'
import { CHILD_PRESET } from './helpers/mannequin-row'
import { roomPhysics, suiteRoomPhysics } from './support/room-physics'

const stubRenderer = (): THREE.WebGLRenderer => {
  const dom = document.createElement('canvas')
  return { domElement: dom, shadowMap: { enabled: false, type: 0 }, setSize: () => undefined, setPixelRatio: () => undefined, render: () => undefined, dispose: () => undefined } as unknown as THREE.WebGLRenderer
}

/** What a body shows: its level id, the opacity of its skin and how many of its meshes are drawn (visible with a visible material). */
const shown = (body: { level: string; root: THREE.Object3D }): { level: string; drawn: number } => {
  let drawn = 0
  body.root.traverse((object) => {
    const mesh = object as THREE.Mesh
    if (!mesh.isMesh) return
    let visible = true
    for (let node: THREE.Object3D | null = mesh; node && node !== body.root; node = node.parent) visible &&= node.visible
    const material = mesh.material as THREE.Material
    if (visible && material.visible) drawn++
  })
  return { level: body.level, drawn }
}

/** The level of the bench's slider on the two bodies of an interaction (spec 027): set before or after the interaction is picked, on every level, it reaches both bodies. */
describe('body level in the interactions category', () => {
  const open = (physics: ReturnType<typeof roomPhysics> = roomPhysics()) => {
    const module = createMannequinTestModule({ child: CHILD_PRESET })
    const room = createTestRoom({ physics, THREE, container: document.body.appendChild(document.createElement('div')), locale: 'pt-BR', catalog: [], renderer: stubRenderer(), ui: false })
    expect(room.loadModule(module as never).problems).toEqual([])
    room.openArea(MANNEQUIN_AREA_ID)
    return { module, room }
  }
  /** The slider's first value (0 or 1 depending on how the bench numbers it). */
  const firstOf = (module: ReturnType<typeof open>['module']): number => (module.controls!('pt-BR').find((c) => c.id === 'level') as { min: number }).min
  const everyBody = (module: ReturnType<typeof open>['module']) => [module.stage!, ...module.row, ...(module.pair?.bodies ?? [])]

  /**
   * One room and one pair for every level, set in order as the slider goes: a test per level (the whole run held the worker past the 60 s vitest gives its own RPC on CI,
   * "Timeout calling onTaskUpdate"). The room outlives each test, so its world is the suite's (`suiteRoomPhysics`), freed after the last one.
   */
  describe('every level reaches both bodies of the pair, set after picking the interaction', () => {
    let opened: ReturnType<typeof open>
    let first = 0
    beforeAll(async () => {
      opened = open(suiteRoomPhysics())
      first = firstOf(opened.module)
      opened.module.selectInteraction('handshake', 'average_m', 'average_m')
      await opened.module.ready()
      // (the room, its world and two whole bodies: past the 10 s of a hook on a loaded runner)
    }, 60_000)

    it.each([...BODY_LEVELS.entries()].map(([index, level]) => [level.id, index, level] as const))('%s', async (_id, index, level) => {
      const { module, room } = opened
      room.bench()!.set('level', first + index)
      await Promise.all(everyBody(module).map((body) => body.levelReady()))
      room.update(1 / 60)
      expect(module.pair!.bodies.map((body) => body.level), level.id).toEqual([level.id, level.id])
      const [a, b] = module.pair!.bodies.map(shown)
      expect(a!.drawn, `${level.id}: bodies A and B draw the same`).toBe(b!.drawn)
      for (const body of module.pair!.bodies) {
        body.root.updateWorldMatrix(true, true)
        const where = new THREE.Vector3()
        body.root.getWorldPosition(where)
        const box = new THREE.Box3()
        body.root.traverse((object) => {
          const mesh = object as THREE.Mesh
          if (!mesh.isMesh || !mesh.visible || !(mesh.material as THREE.Material).visible) return
          box.union(new THREE.Box3().setFromObject(mesh))
        })
        const size = box.getSize(new THREE.Vector3())
        const centre = box.getCenter(new THREE.Vector3())
        // the pieces the level shows are on the body, not left at the origin or scaled away
        expect(size.y, `${level.id}: height`).toBeGreaterThan(1)
        expect(Math.hypot(centre.x - where.x, centre.z - where.z), `${level.id}: placed on its body`).toBeLessThan(0.4)
      }
      expect(a!.drawn, level.id).toBeGreaterThan(0)
      // the pair bodies draw what the stage body of the same build draws at that level (hidden or not)
      expect(shown(module.stage!).drawn, level.id).toBe(a!.drawn)
    }, 600_000)
  })

  it('a level set before picking the interaction, and a pair rebuilt by another interaction, keep it', async () => {
    const { module, room } = open()
    room.bench()!.set('level', firstOf(module) + BODY_LEVELS.length - 1)
    module.selectInteraction('embrace', 'average_m', 'average_m')
    await module.ready()
    await Promise.all(module.pair!.bodies.map((body) => body.levelReady()))
    expect(module.pair!.bodies.map((body) => body.level)).toEqual([BODY_LEVELS.at(-1)!.id, BODY_LEVELS.at(-1)!.id])
    module.selectInteraction('wave')
    await module.ready()
    await Promise.all(module.pair!.bodies.map((body) => body.levelReady()))
    expect(module.pair!.bodies.map((body) => body.level)).toEqual([BODY_LEVELS.at(-1)!.id, BODY_LEVELS.at(-1)!.id])
    room.update(1 / 60)
    const [a, b] = module.pair!.bodies.map(shown)
    expect(a!.drawn).toBe(b!.drawn)
  }, 600_000)
})
