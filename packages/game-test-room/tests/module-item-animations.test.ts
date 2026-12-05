import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import type { AnimationClipSpec, TestableItem } from '@adatechnology/game-contracts'

import { roomItemOf } from '../src/module-item'

describe('the catalogue entry of a module item keeps its animations live', () => {
  it('clips an item only knows once drawn (the lid of a hamper) reach the entry after build', () => {
    let clips: AnimationClipSpec[] = []
    const item = {
      id: 'furniture_hamper',
      name: 'Hamper',
      get animations(): AnimationClipSpec[] {
        return clips
      },
      build: () => {
        clips = [{ id: 'open_lid', duration: 0.6, keys: [{ t: 0, parts: {} }, { t: 0.6, parts: {} }] }]
        return new THREE.Group()
      },
      spec: () => ({ parts: [] }),
    } as unknown as TestableItem
    const entry = roomItemOf(item, 'group')
    expect(entry.animations).toEqual([])
    entry.build(THREE)
    expect(entry.animations?.map((clip) => clip.id)).toEqual(['open_lid'])
  })
})
