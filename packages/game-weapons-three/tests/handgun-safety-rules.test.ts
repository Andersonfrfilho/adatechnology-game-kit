import { HANDGUNS } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createBodyGuns } from '../src/fx/body-guns'
import type { SidearmAction } from '../src'

const FRAME = 1 / 60
const levered = Object.keys(HANDGUNS).filter((id) => HANDGUNS[id]!.safety)
const inHands = (weapon: string) => {
  const { tool } = createBodyGuns().create({ THREE, weapon, side: 'R', hands: 2, holster: 'waist', pouch: 'waist' })!
  const done = (action: SidearmAction): boolean => {
    const isStarted = tool.act(action)
    for (let i = 0; i < 400 && (i === 0 || tool.action); i++) tool.update(FRAME, { fired: 0, reloading: false })
    return isStarted
  }
  return { tool, done }
}

// Owner, 2026-12-24: "tbm verifique as travas"
describe('the safety of a handgun holds what the real one holds', () => {
  it.each(levered)('%s: its red marks are seen only when it fires', (weapon) => {
    const { tool, done } = inHands(weapon)
    const red: THREE.Object3D[] = []
    tool.model.traverse((object) => {
      const { material } = object as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>
      if (material?.color?.getHex() === 0xe0201a) red.push(object)
    })
    const isSeen = (): boolean => red.some((object) => {
      for (let node: THREE.Object3D | null = object; node; node = node.parent) if (!node.visible) return false
      return true
    })
    if (red.length) expect(isSeen(), 'ready to fire').toBe(true)
    if (HANDGUNS[weapon]!.safesOnlyCocked && !tool.cocked) done('cock')
    done('safety_on')
    expect(tool.safe).toBe(true)
    expect(isSeen(), 'on safe').toBe(false)
    done('safety_off')
    expect(isSeen()).toBe(red.length > 0)
  })
  it.each(levered)('%s', (weapon) => {
    const { safesOnlyCocked, locksSlide, hammer } = HANDGUNS[weapon]!
    const { tool, done } = inHands(weapon)
    if (hammer === 'exposed') {
      if (tool.cocked) done('decock')
      expect(tool.cocked, 'its hammer is down').toBe(false)
      expect(tool.refuses('safety_on')).toBe(safesOnlyCocked ? 'hammer_down' : null)
      expect(done('safety_on')).toBe(!safesOnlyCocked)
      expect(tool.safe).toBe(!safesOnlyCocked)
      if (tool.safe) done('safety_off')
      expect(done('cock')).toBe(true)
    }
    expect(done('safety_on')).toBe(true)
    expect(tool.safe).toBe(true)
    for (const action of ['rack', 'check'] as const) {
      expect(tool.refuses(action), action).toBe(locksSlide ? 'on_safe' : null)
      expect(done(action), action).toBe(!locksSlide)
    }
    expect(done('safety_off')).toBe(true)
    expect(done('rack')).toBe(true)
  })
})
