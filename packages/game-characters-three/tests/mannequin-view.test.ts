import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { expect, it } from 'vitest'

import { createMannequin } from '../src/mannequin'
import { createMannequinAvatar } from '../src/test-area/mannequin-avatar'
import { mannequinMeasuresOf } from '../src/testing'
import { GRID_ROW } from './helpers/mannequin-row'

it('reduces walking eye oscillation while the view follows body translation immediately', () => {
  const body = GRID_ROW.find((entry) => entry.id === 'average_m')!
  const skeleton = pure.buildSkeleton(mannequinMeasuresOf(body))
  const mannequin = createMannequin(skeleton, { THREE })
  const walk = pure.bodyAnimationsOf(skeleton).find((clip) => clip.id === 'walk')!
  const avatar = createMannequinAvatar({ skeleton, mannequin, THREE, sex: body.sex, animationOf: (id) => id === 'walk' ? walk : undefined })
  const step = () => avatar.update(1 / 60, { speed: avatar.gaits().walk, running: false, crouch: false, down: false })
  for (let i = 0; i < 60; i++) step()
  const raw: number[] = []
  const steady: number[] = []
  for (let i = 0; i < 120; i++) {
    step()
    raw.push(avatar.eye().y)
    steady.push(avatar.viewEye().y)
  }
  const span = (samples: number[]) => Math.max(...samples) - Math.min(...samples)
  expect(span(raw)).toBeGreaterThan(0.005)
  expect(span(steady)).toBeLessThan(span(raw) * 0.8)

  const before = avatar.viewEye()
  avatar.root.position.x += 3
  expect(avatar.viewEye().x - before.x).toBeCloseTo(3, 6)
  mannequin.dispose()
})
