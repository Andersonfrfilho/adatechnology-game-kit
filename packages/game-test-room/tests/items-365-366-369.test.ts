import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import type { TestableModule } from '@adatechnology/game-contracts'
import { createGoodsItems, goodsItemUse, goodsText } from '@adatechnology/game-items-goods'

import { defaultFluidUses } from '../src/hand-item-use'
import { choose, householdRoom, listed, lookAt, menuIsOpen, openAll, press, runFor } from './support/household-room'

function goodsModule(ids: readonly string[]): TestableModule {
  const pack = createGoodsItems()
  return {
    id: 'test_goods',
    name: 'Test goods',
    group: 'Goods',
    items: () =>
      ids.map((id) => {
        const entry = pack.items.get(id)!
        const use = goodsItemUse(entry)
        const [sx, sy, sz] = entry.size
        return {
          id,
          name: entry.name ?? id,
          movable: true,
          ...(entry.fluid ? { fluid: { container: { id, capacity: entry.fluid.liters ?? 1, liters: entry.fluid.liters ?? 1, liquid: entry.fluid.liquid, shape: { kind: 'cylinder' as const, radius: sx / 2, height: sy }, opening: sx / 2 } } } : {}),
          ...(use ? { use } : {}),
          build: () => new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), new THREE.MeshBasicMaterial()),
          spec: { parts: [{ id: 'body', shape: { kind: 'box' as const, size: [sx, sy, sz] as const }, position: [0, sy / 2, 0] as const, material: 'plastic' as const, massKg: entry.weight }], joints: [] },
        }
      }),
    scenarios: () => [],
  }
}

describe('itens 365, 366 e 369: tinta sem beber, controle remoto de TV, saco de lixo na lixeira', () => {
  it('365: líquidos não potáveis (tinta, água sanitária, detergente, ácido, aditivo) não oferecem beber/gole; água e bebidas oferecem', () => {
    for (const liquid of ['paint', 'bleach', 'detergent', 'acid', 'coolant', 'brake_fluid']) {
      expect(defaultFluidUses(liquid), liquid).toEqual(['pour'])
    }
    for (const liquid of ['water', 'coffee', 'tea', 'milk', 'soda', 'juice', 'beer', 'wine', undefined]) {
      expect(defaultFluidUses(liquid), String(liquid)).toEqual(['drink', 'sip', 'pour'])
    }
  })

  it('365 + 366: paint_can na sala não oferece drink/sip; remote_control identifica a TV e alterna a TV próxima', async () => {
    expect(goodsText('item.remote_control', 'pt-BR')).toBe('Controle remoto de TV')
    expect(goodsText('item.remote_control', 'en')).toBe('TV remote control')

    const { room } = await householdRoom()
    room.loadModule(goodsModule(['paint_can', 'remote_control']))
    try {
      room.look([0, 1.55, 0.5], [0, 0.1, -0.5])
      room.spawn('paint_can', [0, 0, -0.5], 0)
      runFor(room, 0.1)
      expect(room.grab()).toBe(true)
      runFor(room, 0.2)
      expect(room.useItem('drink')).toBe(false)
      expect(room.useItem('sip')).toBe(false)
      room.throwHeld(0)
      runFor(room, 0.1)

      const tv = room.spawn('tv', [0, 0, -3], 0)
      runFor(room, 0.1)
      const tvLabel = (): string => {
        lookAt(room, tv.root)
        press('KeyU')
        const m = [...document.querySelectorAll<HTMLElement>('[data-action-menu]')].at(-1)
        const txt = m?.querySelector<HTMLButtonElement>('[data-action="control:object:use_tv"]')?.textContent ?? ''
        if (menuIsOpen()) press('Escape')
        return txt
      }
      const beforeTv = tvLabel()
      room.spawn('remote_control', [0, 0, -0.5], 0)
      runFor(room, 0.1)
      room.look([0, 1.55, 0.5], [0, 0.1, -0.5])
      expect(room.grab()).toBe(true)
      runFor(room, 0.2)
      expect(room.useItem('operate_device')).toBe(true)
      runFor(room, 1.6)
      expect(room.log.entries({ type: 'used_item' }).length).toBeGreaterThanOrEqual(1)
      const afterTv = tvLabel()
      expect(afterTv).not.toBe('')
      expect(afterTv, `logs=${JSON.stringify(room.log.entries().slice(-6))}`).not.toBe(beforeTv)
    } finally {
      room.dispose()
    }
  })

  it('369: saco de lixo (trash_bag e full_trash_bag) cabe e vai para dentro da lixeira (trash_bin)', async () => {
    const { room, items, spawn } = await householdRoom()
    room.loadModule(goodsModule(['trash_bag', 'full_trash_bag']))
    try {
      const binDef = items.find((i) => i.id === 'trash_bin')!
      const bin = spawn(binDef)
      openAll(room, binDef, bin.objectId)
      runFor(room, 0.3)

      for (const bagId of ['trash_bag', 'full_trash_bag'] as const) {
        const box = new THREE.Box3().setFromObject(bin.root)
        const c = box.getCenter(new THREE.Vector3())
        const bag = room.spawn(bagId, [c.x + 0.6, 0, c.z + 0.5], 0)
        runFor(room, 0.1)
        room.look([c.x + 0.6, 1.55, c.z + 1.3], [c.x + 0.6, 0.01, c.z + 0.5])
        expect(room.grab(), bagId).toBe(true)
        runFor(room, 0.2)
        room.look([c.x, 1.55, c.z + 1.0], [c.x, c.y, c.z])
        press('KeyU')
        const open = menuIsOpen()
        const acts = listed()
        const picked = open ? choose('control:use.throw') : false
        runFor(room, 1.0)
        expect(picked, `${bagId}: open=${open} acts=${JSON.stringify(acts)}`).toBe(true)
        expect(room.log.entries({ type: 'control' }).some((e) => e.data?.control === 'use.throw' && e.data?.ok === true), `${bagId}: ${JSON.stringify(room.log.entries({ type: 'control' }))}`).toBe(true)
        const bagBox = new THREE.Box3().setFromObject(bag.root)
        const bagCenter = bagBox.getCenter(new THREE.Vector3())
        expect(Math.hypot(bagCenter.x - c.x, bagCenter.z - c.z), `${bagId} horizontal dist`).toBeLessThan(0.15)
        expect(bagCenter.y, `${bagId} y inside bin`).toBeGreaterThan(box.min.y)
        expect(bagCenter.y, `${bagId} y below rim`).toBeLessThan(box.max.y)
      }
    } finally {
      room.dispose()
    }
  })
})
