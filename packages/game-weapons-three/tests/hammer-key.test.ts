import { afterEach, describe, expect, it } from 'vitest'
import { disposeRooms, setup, step } from './support/reload-room'

afterEach(disposeRooms)

const press = (code: string): void => {
  window.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }))
  window.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true }))
}

/** The hammer part of the weapon in hand, as the clips leave it. */
const hammerOf = (room: ReturnType<typeof setup>['room']): number => room.scene.getObjectByName('weapon-viewmodel')?.getObjectByName('hammer')?.rotation.z ?? Number.NaN

describe('the hammer key of the room', () => {
  it('the hammer key thumbs the hammer of a revolver back and, pressed again, lowers it; the cylinder turns a chamber when it is cocked', () => {
    const { room } = setup()
    room.setTool('colt_python')
    step(room, 120)
    const rest = hammerOf(room)
    const cylinderAt = (): number => room.scene.getObjectByName('weapon-viewmodel')?.getObjectByName('cylinder')?.rotation.x ?? Number.NaN
    const before = cylinderAt()
    press('Comma')
    step(room, 30)
    expect(hammerOf(room) - rest).toBeGreaterThan(0.3)
    expect(before - cylinderAt()).toBeCloseTo((2 * Math.PI) / 6, 2)
    press('Comma')
    step(room, 30)
    expect(hammerOf(room)).toBeCloseTo(rest, 2)
    expect(cylinderAt()).toBeCloseTo(before, 2)
  })

  it('a shot from the cocked hammer does not cock it again, and the hammer is down after it', () => {
    const { room } = setup()
    room.setTool('colt_python')
    step(room, 120)
    const rest = hammerOf(room)
    press('Comma')
    step(room, 30)
    room.use()
    step(room, 60)
    expect(hammerOf(room)).toBeCloseTo(rest, 2)
  })

  it('the hammer key does nothing on a pistol', () => {
    const { room } = setup()
    room.setTool('fn_five_seven')
    step(room, 120)
    const rest = hammerOf(room)
    press('Comma')
    step(room, 30)
    expect(hammerOf(room)).toBe(rest)
  })
})
