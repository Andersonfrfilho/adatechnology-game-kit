import type { Ctx } from '../ctx'
import { plugged } from '../parts'
import { round3, shade } from '../util'

const WATTS = 900
/** The back plate's thickness against the wall, and the louver's drop under the body (metres). */
const BACK = 0.02
const BODY_FRONT_INSET = 0.012

/**
 * A split air conditioner on the wall: the indoor unit with its air outlet and fins. It is a device on the nearest socket; its power button on the front's right is
 * the control the hand reaches (the unit hangs high, so the interaction is worked with the arm raised).
 */
export function wallAirConditioner(c: Ctx): void {
  const { hw, hd, h, y0 } = c
  const shell = c.main(0xe8eaec)
  const y1 = y0 + h
  c.b('plain', -hw, y0, -hd, hw, y1, -hd + BACK, shade(shell, 0.85)) // back plate on the wall
  c.b('plain', -hw, y0 + 0.03, -hd + BACK, hw, y1, hd - BODY_FRONT_INSET, shell) // casing
  c.b('plain', -hw + 0.01, y0 + 0.03, hd - BODY_FRONT_INSET, hw - 0.01, y1 - 0.01, hd, shade(shell, 1.02)) // front panel, 12 mm proud of the casing's front
  c.b('plain', -hw + 0.04, y0, -hd + BACK, hw - 0.04, y0 + 0.03, hd - 0.04, 0x2a2c30) // air outlet under the casing
  const finCount = 6
  const outletWidth = 2 * (hw - 0.04) - 0.04
  for (let i = 0; i < finCount; i++) {
    const x0 = -hw + 0.06 + (i * outletWidth) / finCount
    c.b('plain', x0, y0 + 0.004, -hd + BACK + 0.02, x0 + 0.004, y0 + 0.026, hd - 0.06, 0x4a4c50) // fins in the outlet
  }
  c.b('plain', -hw + 0.04, y1 - 0.07, hd, -hw + 0.12, y1 - 0.05, hd + 0.002, 0x2f9a5a) // status light
  const buttonX = round3(hw - 0.07)
  const buttonY = round3(y0 + h * 0.5)
  c.part('power', [buttonX, buttonY, hd], { kind: 'rocker', axis: [1, 0, 0], angle: 0.2 }, () => {
    c.b('plain', buttonX - 0.012, buttonY - 0.012, hd, buttonX + 0.012, buttonY + 0.012, hd + 0.008, 0x3a3c40)
  }, { label: 'prompt.ac_power', at: false, noSweep: true, radius: 1.4 })
  plugged(c, 'ac', 'appliance', WATTS, [round3(hw * 0.5), round3(y0 + h * 0.5), -hd], { part: 'power', on: c.M.on, hum: 'ac_hum' })
  c.interact('use_ac', [buttonX, buttonY, round3(hd + 0.03)], { do: 'toggle_device', device: 'ac' }, 'prompt.ac', 1.4)
}
