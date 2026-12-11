import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import type { TestableModule } from '@adatechnology/game-contracts'
import { createGoodsItems, goodsItemUse } from '@adatechnology/game-items-goods'
import { choose, householdRoom, listed, lookAt, menuIsOpen, press, runFor } from './support/household-room'

function skilletModule(): TestableModule {
  const pack = createGoodsItems()
  const entry = pack.items.get('cast_iron_skillet')!
  const use = goodsItemUse(entry)
  const [, sy] = entry.size
  return {
    id: 'test_skillet',
    name: 'Test skillet',
    group: 'Goods',
    items: () => [
      {
        id: 'cast_iron_skillet',
        name: entry.name ?? 'Cast iron skillet',
        movable: true,
        weapon: entry.weapon,
        tools: entry.tools,
        ...(use ? { use } : {}),
        build: () => {
          const g = new THREE.CylinderGeometry(0.125, 0.125, sy, 12)
          g.translate(-0.09, sy / 2, 0)
          const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial())
          m.name = 'test_skillet_mesh'
          return m
        },
        spec: {
          parts: [{ id: 'body', shape: { kind: 'cylinder' as const, radius: 0.125, height: sy }, position: [-0.09, sy / 2, 0] as const, material: 'steel' as const, thickness: 0.003 }],
          joints: [],
        },
      },
    ],
    scenarios: () => [],
  }
}

describe('10.1: frigideira de ferro (cast_iron_skillet) é arma e peça de cozinha ao mesmo tempo', () => {
  it('permite golpear como arma e oferece pôr na boca do fogão (4 bocas) e do fogareiro, reta e inclinada, assentando na grelha', async () => {
    const { room } = await householdRoom()
    room.loadModule(skilletModule())
    try {
      const stove = room.spawn('stove', [0, 0, -2.5], 0)
      const campStove = room.spawn('camp_stove', [2.5, 0, -2.5], 0)
      runFor(room, 0.2)

      const targets = [
        { name: 'stove', root: stove.root, x: 0, burnerPrefix: 'control:use.put_on_burner_', checkUpright: true },
        { name: 'camp_stove', root: campStove.root, x: 2.5, burnerPrefix: 'control:use.put_on_', checkUpright: false },
      ]

      for (const target of targets) {
        for (const tilted of [false, true]) {
          const skillet = room.spawn('cast_iron_skillet', [target.x, 0, -0.8], tilted ? 0.6 : 0)
          runFor(room, 0.1)
          lookAt(room, skillet.root)
          expect(room.grab(), `${target.name} tilted=${tilted}: grab skillet`).toBe(true)
          runFor(room, 0.6)

          // Equipped as a melee weapon (can strike)
          expect(room.tool.def.id, `${target.name}: equipped as cast_iron_skillet`).toBe('cast_iron_skillet')
          expect(room.use(), `${target.name}: skillet still strikes as melee`).toBe('ok')
          runFor(room, 1.2)
          if (tilted) press('KeyZ') // tilt while holding

          // Menu on cooker offers put_on burner
          lookAt(room, target.root)
          press('KeyU')
          const open = menuIsOpen()
          const acts = listed()
          const putOns = acts.filter((a) => a.startsWith(target.burnerPrefix))
          expect(open, `${target.name}: menu open`).toBe(true)
          expect(putOns.length, `${target.name}: acts=${JSON.stringify(acts)}`).toBeGreaterThan(0)

          const beforeChildren = new Set(room.scene.children)
          const putOn = putOns[tilted && putOns.length > 3 ? 3 : 0]!
          const picked = choose(putOn)
          expect(picked, `${target.name}: choose ${putOn}`).toBe(true)
          runFor(room, 1.5)

          // Skillet is back in the world, unequipped, and control logged ok
          expect(room.tool.def.id, `${target.name}: unequipped after placing`).toBe('hand')
          expect(room.log.entries({ type: 'control' }).at(-1)?.data?.ok, `${target.name}: control ok`).toBe(true)
          const added = room.scene.children.filter((c) => !beforeChildren.has(c))
          const placed = added.at(-1)
          expect(placed, `${target.name}: skillet placed in world`).toBeDefined()
          if (target.checkUpright) {
            const up = new THREE.Vector3(0, 1, 0).applyQuaternion(placed!.getWorldQuaternion(new THREE.Quaternion()))
            expect(up.y, `${target.name} (${putOn}): upright`).toBeGreaterThan(0.99)
            const cookerBox = new THREE.Box3().setFromObject(target.root)
            const placedBox = new THREE.Box3().setFromObject(placed!)
            expect(placedBox.min.y, `${target.name}: resting on cooker`).toBeGreaterThan(cookerBox.min.y + 0.1)
            expect(placedBox.min.y, `${target.name}: not floating`).toBeLessThanOrEqual(cookerBox.max.y + 0.05)
          }
        }
      }
    } finally {
      room.dispose()
    }
  })

  it('ao colocar 4 frigideiras com parede atrás do fogão, gira os cabos para evitar a parede e as outras panelas', async () => {
    const { room } = await householdRoom()
    room.loadModule(skilletModule())
    room.loadModule({
      id: 'test_wall',
      name: 'Test wall',
      group: 'Props',
      items: () => [
        {
          id: 'back_wall',
          name: 'Back wall',
          movable: false,
          build: () => new THREE.Mesh(new THREE.BoxGeometry(2, 2.5, 0.2), new THREE.MeshBasicMaterial()),
          spec: { parts: [{ id: 'wall', shape: { kind: 'box' as const, size: [2, 2.5, 0.2] as const }, position: [0, 1.25, 0] as const, material: 'concrete' as const, massKg: 0 }], joints: [] },
        },
      ],
      scenarios: () => [],
    })
    try {
      room.spawn('back_wall', [0, 0, -2.95], 0)
      const stove = room.spawn('stove', [0, 0, -2.5], 0)
      runFor(room, 0.2)

      const burnerControls = ['control:use.put_on_burner_1', 'control:use.put_on_burner_2', 'control:use.put_on_burner_3', 'control:use.put_on_burner_4']
      const placedIds: string[] = []
      for (const control of burnerControls) {
        const skillet = room.spawn('cast_iron_skillet', [0, 0, -0.8], 0)
        runFor(room, 0.1)
        lookAt(room, skillet.root)
        expect(room.grab(), control).toBe(true)
        runFor(room, 0.5)
        lookAt(room, stove.root)
        press('KeyU')
        expect(menuIsOpen()).toBe(true)
        expect(choose(control), control).toBe(true)
        runFor(room, 0.4)
        const spawned = room.spawned().filter((s) => s.itemId === 'cast_iron_skillet' && !placedIds.includes(s.objectId))
        expect(spawned.length).toBeGreaterThanOrEqual(1)
        const newest = spawned.at(-1)!
        placedIds.push(newest.objectId)
        expect(newest.root.position.y, `${control}: stays on stove`).toBeGreaterThan(0.75)
        // Handle tip along local +X must not cross into the back wall (z <= -2.85)
        const handleTip = new THREE.Vector3(0.21, 0, 0).applyQuaternion(newest.root.quaternion).add(newest.root.position)
        expect(handleTip.z, `${control}: handle clear of back wall`).toBeGreaterThan(-2.85)
      }
      expect(placedIds).toHaveLength(4)
    } finally {
      room.dispose()
    }
  })
})
