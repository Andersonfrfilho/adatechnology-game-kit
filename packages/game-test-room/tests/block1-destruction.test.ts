import * as THREE from 'three'
import { defaultFurnitureCatalog } from '@adatechnology/game-kit-defaults'
import { describe, expect, it } from 'vitest'

import type { TestRoom } from '../src'
import { makeRoom } from './helpers'
import { fakeDocument } from './support/fake-document'
import { householdArea, runFor } from './support/household-room'

const FLOORPLAN = '../../../examples/floorplan-test-area/src/entry.js'
type FloorplanEntry = { createModule(options: Record<string, unknown>): Parameters<TestRoom['loadModule']>[0] }

function shootAcross(room: ReturnType<typeof makeRoom>, origin: [number, number, number], direction: [number, number, number], shots: number, energy = 2045, caliber = 7.62): void {
  for (let i = 0; i < shots; i++) {
    room.world.shoot(origin, direction, energy, caliber)
    runFor(room, 1 / 60)
  }
  runFor(room, 0.25)
}

function detonate(room: ReturnType<typeof makeRoom>, point: [number, number, number], charge: 'm67' | 'c4'): void {
  const def = room.arsenal.explosives.get(charge)!
  room.world.explode(point, def.energy ?? 200000, Math.max(def.lethalRadius ?? 5, def.injuryRadius ?? 10), 'player', {
    ...room.blast(),
    charge: { tnt: def.tnt ?? (charge === 'c4' ? 0.57 : 0.18) },
  })
  runFor(room, 0.8)
}

describe('Bloco 1 destruction regressions across household and yard items', () => {
  it('camp_stove: rifle shots and blasts tear thin non-explosive steel sheet parts instead of failing to break', async () => {
    const area = await householdArea()

    const shotRoom = makeRoom({ scenery: { target_wall: null, table: null, shelf: null } })
    shotRoom.loadModule(area)
    const s = shotRoom.spawn('camp_stove', [0, 0, -8], 0)
    runFor(shotRoom, 0.1)
    const wp = new THREE.Vector3()
    for (let i = 0; i < 22; i++) {
      s.root.getWorldPosition(wp)
      shootAcross(shotRoom, [wp.x, wp.y + 1, wp.z], [0, -1, 0], 1)
    }
    const brokenOnShot = shotRoom.world.ids().flatMap((id) => shotRoom.world.state(id)?.parts ?? []).filter((p) => p.status === 'broken')
    expect(brokenOnShot.length).toBeGreaterThan(0)
    shotRoom.dispose()

    const blastRoom = makeRoom({ scenery: { target_wall: null, table: null, shelf: null } })
    blastRoom.loadModule(area)
    const sb = blastRoom.spawn('camp_stove', [0, 0, -8], 0)
    runFor(blastRoom, 0.1)
    const bBox = new THREE.Box3().setFromObject(sb.root)
    const bCenter = bBox.getCenter(new THREE.Vector3())
    const pieces: Array<{ part: string; size: [number, number, number] }> = []
    blastRoom.world.on('fracture', (ev) => {
      if (ev.type === 'fracture') for (const f of ev.fragments) pieces.push({ part: f.part, size: f.size })
    })
    detonate(blastRoom, [bCenter.x, 0.25, bBox.max.z + 0.5], 'm67')
    const brokenOnBlast = blastRoom.world.ids().flatMap((id) => blastRoom.world.state(id)?.parts ?? []).filter((p) => p.status === 'broken')
    expect(brokenOnBlast.length).toBeGreaterThanOrEqual(3)
    // what the eye sees of a casing of sheet that broke: thin scraps, not solid red slabs as deep as the tray is drawn (the pieces of the steel the renderer draws as bent sheet)
    expect(pieces.length).toBeGreaterThanOrEqual(6)
    expect(pieces.filter((f) => Math.min(...f.size) > 0.01)).toEqual([])
    blastRoom.dispose()
  }, 30000)

  it('camp_table: tabletop breaks cleanly as brittle MDF without grey metallic dents', async () => {
    const area = await householdArea()
    const r = makeRoom({ scenery: { target_wall: null, table: null, shelf: null } })
    r.loadModule(area)
    const s = r.spawn('camp_table', [0, 0, -8], 0)
    runFor(r, 0.1)
    const dents: string[] = []
    r.world.on('dent', (ev) => {
      if (ev.type === 'dent') dents.push(ev.part)
    })
    const top = r.world.state(s.objectId)!.parts.find((p) => p.material === 'mdf')!
    expect(top).toBeDefined()
    const box = new THREE.Box3().setFromObject(s.root)
    const center = box.getCenter(new THREE.Vector3())
    shootAcross(r, [center.x, box.max.y + 1, center.z], [0, -1, 0], 6)
    expect(dents).not.toContain(top.id)
    expect(r.world.part(s.objectId, top.id)?.status).toBe('broken')
    r.dispose()
  }, 30000)

  it('well: M67 and C4 break mortar joints, detach stone curb blocks', async () => {
    const area = await householdArea()
    for (const [charge, minDetached] of [['m67', 4], ['c4', 6]] as const) {
      const r = makeRoom({ scenery: { target_wall: null, table: null, shelf: null } })
      r.loadModule(area)
      const s = r.spawn('well', [0, 0, -8], 0)
      runFor(r, 0.1)
      const box = new THREE.Box3().setFromObject(s.root)
      const center = box.getCenter(new THREE.Vector3())
      detonate(r, [center.x, 0.35, box.max.z + 0.55], charge)
      const detachedStone = r.world.ids().filter((id) => id !== s.objectId && (r.world.state(id)?.parts.some((p) => p.material === 'stone') ?? false))
      expect(detachedStone.length, `${charge} detached stone curb pieces`).toBeGreaterThanOrEqual(minDetached)
      r.dispose()
    }
  }, 30000)

  it('bbq: rotated 90 degrees keeps backed 4mm masonry linings intact under 5 m M67 blast', async () => {
    const area = await householdArea()
    const r = makeRoom({ scenery: { target_wall: null, table: null, shelf: null } })
    r.loadModule(area)
    r.spawn('bbq', [0, 0, -8], Math.PI / 2)
    runFor(r, 0.2)
    detonate(r, [5, 0.3, -8], 'm67')
    const broken = r.world.ids().flatMap((id) => blastParts(r, id)).filter((p) => p.status === 'broken')
    expect(broken).toEqual([])
    r.dispose()
  }, 30000)

  it.each([
    { type: 'bbq', blastPoint: (box: THREE.Box3, c: THREE.Vector3): [number, number, number] => [c.x, 0.5, box.max.z + 0.35] },
    { type: 'fireplace', blastPoint: (box: THREE.Box3, c: THREE.Vector3): [number, number, number] => [c.x, 0.55, c.z + 0.25] },
    { type: 'gourmet_counter', blastPoint: (box: THREE.Box3, c: THREE.Vector3): [number, number, number] => [c.x, 0.45, box.max.z + 0.35] },
  ])('$type: C4 breaches nearby brickwork and opens mortar joints locally instead of staying frozen or vaporizing whole', async ({ type, blastPoint }) => {
    const area = await householdArea()
    const r = makeRoom({ scenery: { target_wall: null, table: null, shelf: null } })
    r.loadModule(area)
    const s = r.spawn(type, [0, 0, -8], 0)
    runFor(r, 0.1)
    const total = r.world.state(s.objectId)!.parts.length
    const box = new THREE.Box3().setFromObject(s.root)
    const center = box.getCenter(new THREE.Vector3())
    detonate(r, blastPoint(box, center), 'c4')
    const broken = r.world.ids().flatMap((id) => blastParts(r, id)).filter((p) => p.status === 'broken')
    expect(broken.length).toBeGreaterThanOrEqual(8)
    expect(broken.length).toBeLessThan(total * 0.5)
    expect(r.world.ids().length).toBeGreaterThan(20)
    r.dispose()
  }, 45000)

  it.each(['furniture_gourmet_table', 'furniture_gourmet_table_small'])('%s: tabletop planks shatter under grenades and break individually when shot', async (type) => {
    const area = await householdArea()
    const { createModule: createFloorplanModule } = (await import(/* @vite-ignore */ FLOORPLAN)) as FloorplanEntry
    const origGetContext = HTMLCanvasElement.prototype.getContext
    const ctx2d = (fakeDocument.createElement('canvas') as { getContext(): unknown }).getContext() as CanvasRenderingContext2D
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...args: unknown[]) {
      return kind === '2d' ? ctx2d : origGetContext.apply(this, [kind, ...args] as never)
    } as typeof origGetContext
    try {
      const blastRoom = makeRoom({ scenery: { target_wall: null, table: null, shelf: null } })
      blastRoom.loadModule(area)
      blastRoom.loadModule(createFloorplanModule({ world: blastRoom.world, renderer: blastRoom.renderer, locale: 'pt-BR', furniture: ['gourmet_table', 'gourmet_table_small'], catalog: defaultFurnitureCatalog() }))
      const sb = blastRoom.spawn(type, [0, 0, -8], 0)
      runFor(blastRoom, 0.1)
      const box = new THREE.Box3().setFromObject(sb.root)
      const center = box.getCenter(new THREE.Vector3())
      detonate(blastRoom, [center.x, 0.4, box.max.z + 0.5], 'm67')
      const brokenBlast = blastRoom.world.ids().flatMap((id) => blastParts(blastRoom, id)).filter((p) => p.status === 'broken')
      expect(brokenBlast.length).toBeGreaterThanOrEqual(1)
      blastRoom.dispose()

      const shotRoom = makeRoom({ scenery: { target_wall: null, table: null, shelf: null } })
      shotRoom.loadModule(area)
      shotRoom.loadModule(createFloorplanModule({ world: shotRoom.world, renderer: shotRoom.renderer, locale: 'pt-BR', furniture: ['gourmet_table', 'gourmet_table_small'], catalog: defaultFurnitureCatalog() }))
      const ss = shotRoom.spawn(type, [0, 0, -8], 0)
      runFor(shotRoom, 0.1)
      const board = shotRoom.world.state(ss.objectId)!.parts.find((p) => /_b\d+$/.test(p.id))!
      expect(board).toBeDefined()
      const sBox = new THREE.Box3().setFromObject(ss.root)
      const sCenter = sBox.getCenter(new THREE.Vector3())
      shootAcross(shotRoom, [sCenter.x, sBox.max.y + 1, sCenter.z + 0.15], [0, -1, 0], 10)
      const brokenShot = shotRoom.world.ids().flatMap((id) => blastParts(shotRoom, id)).filter((p) => p.status === 'broken')
      expect(brokenShot.length).toBeGreaterThanOrEqual(1)
      shotRoom.dispose()
    } finally {
      HTMLCanvasElement.prototype.getContext = origGetContext
    }
  }, 30000)
})

function blastParts(room: ReturnType<typeof makeRoom>, id: string) {
  return room.world.state(id)?.parts ?? []
}
