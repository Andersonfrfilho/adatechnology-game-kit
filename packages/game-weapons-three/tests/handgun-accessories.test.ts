import { skeleton as pure } from '@adatechnology/game-characters'
import { mannequinMeasuresOf, mannequinRowOf } from '@adatechnology/game-characters-three/testing'
import { ATTACHMENTS, CALIBERS, HANDGUNS, WEAPONS, canFit } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createBodyGuns } from '../src'
import { FITS, seating, type AccessoryPlace } from '../src/fx/sidearm-accessories'
import { posedWith } from './support/thumb-on-gun'

/** The hands with every accessory of every handgun that takes one: put on, turned on and off, taken off, the arm posed frame by frame, for both hands and from both cameras. */
const FRAME = 1 / 60
const SECONDS = 2
const skeleton = pure.buildSkeleton(mannequinMeasuresOf(mannequinRowOf().find((entry) => entry.id === 'average_m')!))
const VIEWS = [false, true]
const catalogue = new Map(ATTACHMENTS.map((def) => [def.id, def]))
const cases = Object.keys(HANDGUNS).flatMap((id) => {
  const def = WEAPONS.find((weapon) => weapon.id === id)!
  const action = def.action
  const caliber = (action.kind === 'firearm' ? CALIBERS.find((each) => each.id === action.caliber) : null) ?? null
  return ATTACHMENTS.flatMap((part) => {
    const fits = canFit(def, part, [], { caliber, catalogue })
    return fits.ok && fits.mount !== 'magazine' ? (['R', 'L'] as const).flatMap((side) => VIEWS.map((inView) => ({ id, part: part.id, mount: fits.mount, side, inView }))) : []
  })
})

/** How far the support hand may be from where it holds the piece, metres and radians, and its thumb from the switch. */
const HELD = { off: 0.012, turned: 0.35, thumb: 0.009 } as const

describe('a handgun’s accessories in the hands', () => {
  it.each(cases)('$id, $part, $side hand (own eyes: $inView)', ({ id, part, mount, side, inView }) => {
    const gun = createBodyGuns().create({ THREE, weapon: id, side, hands: 2, holster: 'waist', pouch: 'waist' })!
    const { rig, step, thumbOff, handOff } = posedWith(skeleton, gun, FRAME, inView)
    for (let i = 0; i < 30; i++) step()
    const { tool } = gun
    const support = side === 'R' ? 'L' : 'R'
    const run = (action: 'fit' | 'remove'): { off: number; turned: number; at: number } => {
      const worst = { off: 0, turned: 0, at: 0 }
      expect(tool.accessory({ action, id: part, mount, seconds: SECONDS })).toBe(true)
      for (let i = 1; i < 200 && tool.action; i++) {
        step()
        const t = action === 'fit' ? i * FRAME : SECONDS - i * FRAME
        if (t < FITS.on + FRAME || t > 1.48) continue
        // on its way the piece is where the hand has it; on the gun the hand is where the piece is
        const { off: positionError, turned: angleError } = t < FITS.before ? handOff(tool.model.getObjectByName(`attachment:${part}`)!, `piece_${name}`, seating(name, t).hand - seating(name, t).turn) : { off: rig.reach[support].positionError, turned: rig.reach[support].angleError }
        if (positionError > worst.off) Object.assign(worst, { off: positionError, at: t })
        worst.turned = Math.max(worst.turned, angleError)
      }
      return worst
    }
    const name = { rail_bottom: 'rail', rail_top: 'optic', muzzle: 'muzzle' }[mount as 'muzzle'] as AccessoryPlace
    const on = run('fit')
    tool.fitted([{ id: part, mount }])
    let thumb = 0
    if (name !== 'muzzle') {
      expect(tool.accessory({ action: 'press', id: part, mount })).toBe(true)
      for (let i = 1; i < 90 && tool.action; i++) {
        step()
        if (i === 19) thumb = thumbOff(`press_${name}`)
      }
    }
    const back = run('remove')
    if (process.env.PART_REPORT) console.log('REP', id, part, side, inView, 'fit', (on.off * 1000).toFixed(0), on.turned.toFixed(2), on.at.toFixed(2), 'remove', (back.off * 1000).toFixed(0), back.turned.toFixed(2), back.at.toFixed(2), 'thumb', (thumb * 1000).toFixed(1), rig.misses.filter(({ hold }) => hold?.startsWith('press')).map(({ gap }) => (gap * 1000).toFixed(1)).join())
    for (const [what, { off, turned }] of [['fit', on], ['remove', back]] as const) {
      expect(off, `${what}: the hand off the piece`).toBeLessThan(HELD.off)
      expect(turned, `${what}: the hand turned on the piece`).toBeLessThan(HELD.turned)
    }
    expect(thumb, 'the thumb off the switch').toBeLessThan(HELD.thumb)
  })
})
