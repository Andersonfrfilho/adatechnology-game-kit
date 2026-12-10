import { describe, expect, it } from 'vitest'

import { describeTipsOutsideGun, thumbSeenAimed } from './support/held-fingers'

// Every gun of the catalogue in first person, right-handed, at the hip and aimed: no thumb or finger tip ends inside it (tests/support/held-fingers.ts)
describeTipsOutsideGun('first', 'R')

// The defect as the owner saw it (2026-12-03, "o polegar some ao mirar"): aimed, the thumb along the frame of a pistol and of a revolver is in the view and in front of the gun.
describe('aimed in first person, the thumb on the grip is seen: in the view, no face of the gun between the eye and its tip', () => {
  it.each(['glock_17', 'colt_python'])('%s', (id) => {
    expect(thumbSeenAimed(id)).toEqual({ inView: true, hiddenBy: '' })
  }, 120000)
})
