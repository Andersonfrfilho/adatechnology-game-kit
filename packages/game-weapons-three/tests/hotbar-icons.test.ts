import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createTestRoom } from '@adatechnology/game-test-room'
import { createArsenal } from '@adatechnology/game-weapons'
import { createWeaponsTestModule, weaponThumbnailUrl } from '../src'
import { roomPhysics } from './support/room-physics'

const stubRenderer = (): THREE.WebGLRenderer => ({ domElement: document.createElement('canvas'), shadowMap: { enabled: false, type: 0 }, setSize: () => undefined, setPixelRatio: () => undefined, render: () => undefined, dispose: () => undefined }) as unknown as THREE.WebGLRenderer

const arsenal = createArsenal({ seed: 1, rules: { faults: false } })
const ids = [...arsenal.weapons.keys()]
const SLOTS_PER_PAGE = 10
const pages = Array.from({ length: Math.ceil(ids.length / SLOTS_PER_PAGE) }, (_, page) => page)

describe('the weapon bar shows the picture of every tool of the arsenal', () => {
  // the bar holds the whole arsenal, ten tools a page; a room per page (the physics of one room is freed after each test)
  it.each(pages)('page %i: each slot draws the thumbnail of its tool', (page) => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: true, arsenal, loadout: ids })
    expect(room.loadModule(createWeaponsTestModule({ locale: 'en', sound: false, arsenal })).problems).toEqual([])
    const onPage = ids.slice(page * SLOTS_PER_PAGE, (page + 1) * SLOTS_PER_PAGE)
    room.setTool(onPage[0] as string)
    room.update(0.11)
    const slots = [...container.querySelectorAll<HTMLElement>('.tr-slot:not(.tr-menu-btn)')]
    expect(slots.length).toBe(onPage.length)
    onPage.forEach((id, index) => {
      const picture = slots[index]?.querySelector<HTMLElement>('.tr-thumb')
      expect(picture, `${id} has no picture in the bar`).not.toBeNull()
      expect(picture?.style.getPropertyValue('--tr-thumb'), id).toContain(weaponThumbnailUrl(id) as string)
    })
  })
})
