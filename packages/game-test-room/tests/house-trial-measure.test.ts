// What the whole-house trials (`?area=house_complete`) measure of a piece after a blow (examples/interactables-test-area/src/house-trial-measure.ts): where the blow lands, what counts as
// broken, what the material rightly resists and which meshes came back. Each case also computes the measure the trials had before and shows it said otherwise.
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { MATERIALS, bluntBlowDamage, partMass } from '@adatechnology/game-destruction'
import type { MaterialDef, PartSpec } from '@adatechnology/game-destruction'
import { withoutGuardOnly } from '../../../examples/interactables-test-area/src/house-guard-only'
import { drawnAgain, hiddenMeshes, holdOf, isBroken, resistsBlows, surfaceHitOf } from '../../../examples/interactables-test-area/src/house-trial-measure'
import { householdRoom } from './support/household-room'

type Room = Parameters<typeof isBroken>[0]
type Rules = { materialOf: (id: string) => MaterialDef | undefined; damageOf: typeof bluntBlowDamage }
type State = { parts: Array<{ id: string; status: string; maxHp: number }>; joints: Array<{ open: boolean; openedBy?: string }>; groups: string[][] }

const roomOf = (state: State, extra: Record<string, unknown> = {}): Room =>
  ({ spawned: () => [{ objectId: 'piece' }], world: { state: () => state, ...extra } }) as unknown as Room

/** The measure the trials had: only the original object's part statuses. */
const oldIsBroken = (state: State): boolean => state.parts.some((part) => ['broken', 'collapsed', 'melted', 'ashes'].includes(part.status))

describe('what counts as broken', () => {
  const whole: State = { parts: [{ id: 'body', status: 'intact', maxHp: 100 }], joints: [{ open: false }, { open: false }], groups: [['body']] }

  it('a piece whose joints opened is broken though no part is marked broken', () => {
    const state: State = { ...whole, joints: [{ open: true, openedBy: 'break' }, { open: false }] }
    expect(oldIsBroken(state)).toBe(false)
    expect(isBroken(roomOf(state), 'piece', holdOf(roomOf(whole), 'piece'))).toBe(true)
  })

  it('a piece that split in two is broken', () => {
    const state: State = { ...whole, groups: [['body'], ['door']] }
    expect(oldIsBroken(state)).toBe(false)
    expect(isBroken(roomOf(state), 'piece', holdOf(roomOf(whole), 'piece'))).toBe(true)
  })

  it('a joint a tool undid, or a piece that was in two to begin with, is not a break', () => {
    const undone: State = { ...whole, joints: [{ open: true, openedBy: 'tool' }, { open: false }] }
    expect(isBroken(roomOf(undone), 'piece', holdOf(roomOf(whole), 'piece'))).toBe(false)
    const apart: State = { ...whole, groups: [['a'], ['b']] }
    expect(isBroken(roomOf(apart), 'piece', holdOf(roomOf(apart), 'piece'))).toBe(false)
  })

  it('a piece that is gone from the room is broken', () => {
    const gone = { spawned: () => [], world: { state: () => whole } } as unknown as Room
    expect(isBroken(gone, 'piece', holdOf(roomOf(whole), 'piece'))).toBe(true)
  })
})

describe('what the material resists', () => {
  const rules: Rules = { materialOf: (id) => MATERIALS.find((material: MaterialDef) => material.id === id), damageOf: bluntBlowDamage }
  const part = (id: string, material: string, size: [number, number, number]): PartSpec => ({ id, material, shape: { kind: 'box', size }, position: [0, 0, 0] }) as PartSpec
  const roomOfParts = (parts: PartSpec[]): Room => {
    const maxHp = (spec: PartSpec): number => Math.max(1, partMass(spec, rules.materialOf(spec.material) as MaterialDef) * (rules.materialOf(spec.material) as MaterialDef).hpPerKg)
    return roomOf({ parts: parts.map((spec) => ({ id: spec.id, status: 'intact', maxHp: maxHp(spec) })), joints: [], groups: [] }, { serializeObject: () => ({ spec: { parts } }) })
  }
  const resists = (parts: PartSpec[]): boolean => resistsBlows({ room: roomOfParts(parts), objectId: 'piece', rules, energy: 4000, blows: 16 })

  it('a thick concrete slab and a steel plate hold out against 16 blows of 4 kJ', () => {
    expect(resists([part('slab', 'concrete', [2, 0.4, 2])])).toBe(true)
    expect(resists([part('plate', 'steel', [1, 0.05, 1])])).toBe(true)
  })

  it('a board, a pane and a plastic shell do not: failing to break them is a defect', () => {
    expect(resists([part('board', 'wood_soft', [0.6, 0.02, 0.4])])).toBe(false)
    expect(resists([part('pane', 'glass', [0.5, 0.004, 0.5])])).toBe(false)
    expect(resists([part('shell', 'plastic', [0.5, 0.004, 0.5])])).toBe(false)
  })

  it('one weak part is enough for the piece to be breakable', () => {
    expect(resists([part('slab', 'concrete', [2, 0.4, 2]), part('board', 'wood_soft', [0.6, 0.02, 0.4])])).toBe(false)
  })

  it('a world that does not know the piece excuses nothing', () => {
    const unknown = { spawned: () => [], world: { state: () => null, serializeObject: () => null } } as unknown as Room
    expect(resistsBlows({ room: unknown, objectId: 'piece', rules, energy: 4000, blows: 16 })).toBe(false)
  })
})

describe('meshes that came back', () => {
  const mesh = (geometry: THREE.BufferGeometry): THREE.Mesh => new THREE.Mesh(geometry, new THREE.MeshBasicMaterial())
  const countDrawn = (root: THREE.Object3D): number => {
    let drawn = 0
    root.traverse((node) => {
      if ((node as THREE.Mesh).isMesh && node.visible) drawn++
    })
    return drawn
  }

  it('an impact decal laid on a damaged part is not a mesh that came back', () => {
    const root = new THREE.Group()
    const door = mesh(new THREE.BoxGeometry(1, 1, 1))
    root.add(door)
    const hidden = hiddenMeshes(root)
    const before = countDrawn(root)
    root.add(mesh(new THREE.CircleGeometry(0.1, 8)), mesh(new THREE.RingGeometry(0.1, 0.2, 8)))
    expect(countDrawn(root) - before).toBe(2)
    expect(drawnAgain(hidden)).toBe(0)
  })

  it('a hidden decal shown again is not one either, a hidden pane shown again is', () => {
    const root = new THREE.Group()
    const decal = mesh(new THREE.CircleGeometry(0.1, 8))
    const pane = mesh(new THREE.BoxGeometry(1, 1, 0.01))
    decal.visible = false
    pane.visible = false
    root.add(decal, pane)
    const hidden = hiddenMeshes(root)
    decal.visible = true
    expect(drawnAgain(hidden)).toBe(0)
    pane.visible = true
    expect(drawnAgain(hidden)).toBe(1)
  })

  it('a mesh that goes while another comes back is still one that came back (the old count said 0)', () => {
    const root = new THREE.Group()
    const gone = mesh(new THREE.BoxGeometry(1, 1, 1))
    const pane = mesh(new THREE.BoxGeometry(1, 1, 0.01))
    pane.visible = false
    root.add(gone, pane)
    const hidden = hiddenMeshes(root)
    const before = countDrawn(root)
    gone.visible = false
    pane.visible = true
    expect(Math.max(0, countDrawn(root) - before)).toBe(0)
    expect(drawnAgain(hidden)).toBe(1)
  })
})

describe('what the house lays', () => {
  it('leaves out the ids the guards run and the room must not lay', () => {
    expect(withoutGuardOnly(['bathroom_cabinet', 'furniture_washbasin', 'furniture_ac_condenser'], new Set(['furniture_washbasin']))).toEqual(['bathroom_cabinet', 'furniture_ac_condenser'])
  })
})

describe('where a blow lands on a hollow piece', () => {
  it('the aim ray meets the surface, the centre of its box is air', async () => {
    const { room, items, spawn } = await householdRoom()
    const piece = spawn(items.find((item) => item.id === 'outhouse') as { id: string })
    piece.root.updateMatrixWorld(true)
    const box = new THREE.Box3().setFromObject(piece.root)
    const centre = box.getCenter(new THREE.Vector3())
    const eye: [number, number, number] = [centre.x, centre.y, box.max.z + 2]
    const target: [number, number, number] = [centre.x, centre.y, centre.z]
    const { point } = surfaceHitOf(room as unknown as Room, piece.objectId, eye, target)
    expect(point[2]).toBeGreaterThan(centre.z + 0.1)
    expect(point[2]).toBeLessThanOrEqual(box.max.z + 0.01)
    const lost = (at: [number, number, number]): number => {
      const before = (room.world.state(piece.objectId)?.parts ?? []).reduce((sum, state) => sum + state.hp, 0)
      room.world.hit(piece.objectId, { type: 'blunt', point: at, direction: [0, 0, -1], energy: 4000, radius: 0.25, source: 'test' })
      return before - (room.world.state(piece.objectId)?.parts ?? []).reduce((sum, state) => sum + state.hp, 0)
    }
    expect(lost(point)).toBeGreaterThan(lost(target))
  })
})
