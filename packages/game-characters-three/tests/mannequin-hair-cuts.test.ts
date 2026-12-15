import { createTestRoom } from '@adatechnology/game-test-room'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { CHILD_UP_TO_AGE, HAIR_CUTS, HAIR_STYLES, defaultHairOf, hairCutOf, hairCutsFor, wearerOf } from '../src/mannequin'
import { MANNEQUIN_AREA_ID, createMannequinTestModule } from '../src/testing'
import { CHILD_PRESET, MANNEQUIN_ROW } from './helpers/mannequin-row'
import { roomPhysics } from './support/room-physics'

/**
 * The catalogue of hair cuts (spec 027): a typed table in which every cut says who wears it; the area's selector offers a body only the cuts that fit it, and the row's bodies wear the cut
 * of their sex and age.
 */
const WEARERS = ['male', 'female', 'child'] as const

const stubRenderer = (): THREE.WebGLRenderer => {
  const dom = document.createElement('canvas')
  return { domElement: dom, shadowMap: { enabled: false, type: 0 }, setSize: () => undefined, setPixelRatio: () => undefined, render: () => undefined, dispose: () => undefined } as unknown as THREE.WebGLRenderer
}

describe('hair cut catalogue', () => {
  it('has the cuts of the brief, each with at least one group that wears it and a name in both languages', () => {
    for (const id of ['fade', 'long_loose', 'ponytail', 'bun', 'bob', 'child_short', 'pigtails', 'afro', 'none']) expect(HAIR_STYLES, id).toContain(id)
    expect(HAIR_STYLES.some((id) => id.startsWith('norwood'))).toBe(true)
    expect(new Set(HAIR_STYLES).size, 'ids are unique').toBe(HAIR_STYLES.length)
    for (const cut of HAIR_CUTS) {
      expect(cut.wearers.length, `${cut.id} lists who wears it`).toBeGreaterThan(0)
      for (const wearer of cut.wearers) expect(['male', 'female', 'child', 'any'], `${cut.id}: ${wearer}`).toContain(wearer)
      expect(cut.name.en.length, cut.id).toBeGreaterThan(0)
      expect(cut.name['pt-BR'].length, cut.id).toBeGreaterThan(0)
      // a cut with no shell is the bare head, for anyone
      if (cut.shape === null) expect(cut.wearers, cut.id).toContain('any')
    }
  })

  it('filters by who wears the cut: a man, a woman and a child are offered only theirs (and the cuts for anyone)', () => {
    const male = hairCutsFor('male')
    const female = hairCutsFor('female')
    const child = hairCutsFor('child')
    expect(male).toContain('fade')
    expect(male).not.toContain('long_loose')
    expect(male).not.toContain('pigtails')
    expect(male.some((id) => id.startsWith('norwood'))).toBe(true)
    expect(female).toContain('long_loose')
    expect(female).toContain('bun')
    expect(female).toContain('bob')
    expect(female).not.toContain('fade')
    expect(female.some((id) => id.startsWith('norwood'))).toBe(false)
    expect(child).toEqual(expect.arrayContaining(['child_short', 'pigtails']))
    expect(child).not.toContain('fade')
    expect(child).not.toContain('bun')
    expect(child.some((id) => id.startsWith('norwood'))).toBe(false)
    for (const list of [male, female, child]) {
      expect(list, 'the bare head and the afro are for anyone').toEqual(expect.arrayContaining(['none', 'afro']))
      expect(list.length).toBeGreaterThan(3)
    }
    // the filter is the table's: a cut is offered to a group exactly when it lists the group or anyone
    for (const wearer of WEARERS) {
      for (const cut of HAIR_CUTS) {
        const lists = (cut.wearers as readonly string[]).includes(wearer) || (cut.wearers as readonly string[]).includes('any')
        expect(hairCutsFor(wearer).includes(cut.id), `${cut.id} for ${wearer}`).toBe(lists)
      }
    }
  })

  it('reads the group of a body by sex and age', () => {
    expect(wearerOf({ sex: 'male', age: 30 })).toBe('male')
    expect(wearerOf({ sex: 'female', age: 30 })).toBe('female')
    expect(wearerOf({ sex: 'male', age: 6 })).toBe('child')
    expect(wearerOf({ sex: 'female', age: CHILD_UP_TO_AGE })).toBe('child')
    expect(wearerOf({ sex: 'female', age: CHILD_UP_TO_AGE + 1 })).toBe('female')
  })

  it('gives every body of the row a cut it may wear, following its sex and age', () => {
    for (const body of MANNEQUIN_ROW) {
      const wears = defaultHairOf(body)
      expect(hairCutsFor(wearerOf(body)), `${body.id}: ${wears}`).toContain(wears)
      expect(hairCutOf(wears).shape, `${body.id} is not bare by default`).not.toBeNull()
    }
    expect(defaultHairOf({ sex: 'male', age: 30 })).toBe('fade')
    expect(defaultHairOf({ sex: 'female', age: 30 })).toBe('long_loose')
    expect(defaultHairOf({ sex: 'male', age: 6 })).toBe('child_short')
    expect(defaultHairOf({ sex: 'female', age: 6 })).toBe('pigtails')
  })

  it('the area dresses the row by body and its selector follows the body on the stage', () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false })
    const module = createMannequinTestModule({ locale: 'en', child: CHILD_PRESET })
    expect(room.loadModule(module as never).problems).toEqual([])
    room.openArea(MANNEQUIN_AREA_ID)
    for (let i = 0; i < 3; i++) room.update(1 / 60)
    // every body of the row wears the cut of its sex and age
    module.rowIds.forEach((id, i) => {
      const body = MANNEQUIN_ROW.find((entry) => entry.id === id)!
      expect(module.row[i]!.root.getObjectByName('hair')!.children[0]?.name, id).toBe(`hair:${defaultHairOf(body)}`)
    })
    const bench = room.bench(MANNEQUIN_AREA_ID)!
    const offered = (): string[] => (bench.controls().find((control) => control.id === 'hair') as unknown as { options: { id: string }[] }).options.map((option) => option.id)
    for (const id of module.rowIds) {
      expect(bench.set('body', id), id).toBe(true)
      const body = MANNEQUIN_ROW.find((entry) => entry.id === id)!
      expect(offered(), `the selector of ${id}`).toEqual([...hairCutsFor(wearerOf(body))])
      // the stage body wears a cut that fits it, and the selector refuses one that does not
      const worn = bench.value('hair') as string
      expect(hairCutsFor(wearerOf(body)), `${id} wears ${worn}`).toContain(worn)
      const stranger = HAIR_CUTS.find((cut) => !hairCutsFor(wearerOf(body)).includes(cut.id))!.id
      expect(bench.set('hair', stranger), `${stranger} on ${id}`).toBe(false)
      const stageHair = module.stage!.nodes.get('head')!.getObjectByName('hair')!.children[0]?.name
      expect(stageHair, id).toBe(`hair:${worn}`)
    }
    // a cut that fits both stays when the body changes
    bench.set('body', 'average_f')
    expect(bench.set('hair', 'ponytail')).toBe(true)
    bench.set('body', 'average_m')
    expect(bench.value('hair')).toBe('ponytail')
    // one that does not is replaced by the body's own
    bench.set('body', 'average_f')
    expect(bench.set('hair', 'long_loose')).toBe(true)
    bench.set('body', 'average_m')
    expect(bench.value('hair')).toBe('fade')
  })
})
