import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import type { RoomAvatar } from '../src'
import { makeRoom } from './helpers'

/**
 * A shove or a bump of the player (owner, 2026-12-20: "no esbarrão deu uma sensação ruim porque você mexe a câmera; isso em primeira pessoa ok, mas em terceira [...] girando o boneco"): in the first
 * person the view snaps back and sways (the eye is the head that takes it); over the shoulder the camera neither snaps nor turns, since the body shows the push and the sway turned the player's yaw,
 * which the third person's body follows. `view: 'always'` asks for it in both.
 */

const fakeAvatar = (): RoomAvatar => ({ root: new THREE.Group(), update: () => undefined })
const frames = (room: ReturnType<typeof makeRoom>, seconds: number, each?: () => void): void => {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    room.update(1 / 60)
    each?.()
  }
}
/** The most the view turned (degrees) from where it looked before the shove, over the shove's seconds. */
const turnedBy = (mode: 'first' | 'third', view?: 'first' | 'always' | 'none'): { readonly most: number; readonly moved: number } => {
  const room = makeRoom()
  room.setAvatar(fakeAvatar())
  room.setCameraMode(mode)
  room.look([0, 1.6, 0], [0, 1.6, -3])
  frames(room, 0.2)
  const before = room.camera.quaternion.clone()
  const from = [...room.playerPosition]
  // a bump from the player's left that carries it 2 cm, as a walker's jolt does (`MannequinPlay.pushPlayer`)
  room.shovePlayer({ away: [1, 0, 0], distance: 0.02, seconds: 0.8, strength: 0.4, ...(view ? { view } : {}) })
  let most = 0
  frames(room, 1, () => void (most = Math.max(most, (room.camera.quaternion.angleTo(before) * 180) / Math.PI)))
  return { most, moved: Math.hypot(room.playerPosition[0]! - from[0]!, room.playerPosition[2]! - from[2]!) }
}

describe('the view of a shoved player', () => {
  it('snaps and sways in the first person', () => {
    const first = turnedBy('first')
    console.log(`shoved: first person, the view turned up to ${first.most.toFixed(2)} degrees, the player carried ${(first.moved * 100).toFixed(1)} cm`)
    expect(first.most).toBeGreaterThan(5)
  })

  it('does not move the camera over the shoulder: the player is carried, the view keeps its look', () => {
    const third = turnedBy('third')
    console.log(`shoved: third person, the view turned up to ${third.most.toFixed(4)} degrees, the player carried ${(third.moved * 100).toFixed(1)} cm`)
    expect(third.most).toBeLessThan(0.01)
    expect(third.moved).toBeGreaterThan(0.015)
  })

  it('keeps a first-person view steady when a crowd bump only moves the player', () => {
    const bump = turnedBy('first', 'none')
    expect(bump.most).toBeLessThan(0.01)
    expect(bump.moved).toBeGreaterThan(0.015)
  })

  it('snaps in the third person too when the shove asks for it (`view: always`)', () => {
    expect(turnedBy('third', 'always').most).toBeGreaterThan(5)
  })
})

describe('a planted shove', () => {
  // a blow with the butt of a pistol struck with W down walked into who was struck (2026-12-25)
  it.each([[true, 0], [false, 1]] as const)('planted %s: the keys do not walk while it lasts, and do after', (planted, walks) => {
    const room = makeRoom()
    room.look([0, 1.6, 0], [0, 1.6, -3])
    frames(room, 0.2)
    globalThis.window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }))
    room.shovePlayer({ away: [1, 0, 0], distance: 0, seconds: 0.5, strength: 0, planted })
    const from = room.playerPosition[2]!
    frames(room, 0.45)
    const during = Math.abs(room.playerPosition[2]! - from)
    frames(room, 0.5)
    const after = Math.abs(room.playerPosition[2]! - from)
    globalThis.window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' }))
    expect(during > 0.3 ? 1 : 0).toBe(walks)
    if (planted) expect(during).toBeLessThan(0.01)
    expect(after - during).toBeGreaterThan(0.3)
  })
})
