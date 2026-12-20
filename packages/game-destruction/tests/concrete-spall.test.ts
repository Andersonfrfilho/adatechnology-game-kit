import { describe, expect, it } from 'vitest'

import { concreteSpall } from '../src'

// UFC 3-340-02 (2008) §4-55, Eq. 4-178 to 4-181a, worked by hand for C25 (f'c = 25 MPa = 3626 psi) and a charge in free air (Bf = 0.5), its range R the radius of a
// sphere of cast TNT (1600 kg/m3) when it lies on the face:
// C4, 0.76 kg = 1.676 lb: Wadj 0.838 lb, R 0.0484 m = 0.159 ft, Ψ = 0.527 · 0.159^0.972 · 3626^0.308 · 0.838^-0.341 = 1.17; breach to h = R / (0.0282 + 0.1443 Ψ
// + 0.0493 Ψ²) = 0.60 ft = 0.18 m, spall to h = R / (-0.0251 + 0.0100 Ψ^2.5 + 0.1361 Ψ^0.5) = 1.16 ft = 0.35 m.
// M67, 0.24 kg = 0.529 lb: Wadj 0.265 lb, R 0.0330 m = 0.108 ft, Ψ = 1.19; breach to 0.40 ft = 0.12 m, spall to 0.78 ft = 0.24 m.
// C4 20 cm off: Ψ = 0.656^0.926 · 3626^0.266 · 0.838^-0.353 = 6.4, breach to 0.07 m, spall to 0.15 m.
const C25 = 25
describe('the far face of a concrete slab under a charge: UFC 3-340-02 §4-55 spall and breach thresholds (concreteSpall)', () => {
  it('a block of C4 on the face breaches up to 0.18 m and spalls up to 0.35 m', () => {
    const c4 = concreteSpall({ tnt: 0.76, standoff: 0, compressiveMPa: C25 })
    expect(c4.breach).toBeCloseTo(0.18, 2)
    expect(c4.spall).toBeCloseTo(0.35, 2)
  })

  it('an M67 on the face breaches up to 0.12 m and spalls up to 0.24 m: a 26 cm pole keeps its far face', () => {
    const m67 = concreteSpall({ tnt: 0.24, standoff: 0, compressiveMPa: C25 })
    expect(m67.breach).toBeCloseTo(0.12, 2)
    expect(m67.spall).toBeCloseTo(0.24, 2)
  })

  it('a charge off the face spalls less than on it, and past the fitted span of the spall parameter (Ψ > 14) nothing is concluded: no spall', () => {
    const off = concreteSpall({ tnt: 0.76, standoff: 0.2, compressiveMPa: C25 })
    expect(off.breach).toBeCloseTo(0.07, 2)
    expect(off.spall).toBeCloseTo(0.15, 2)
    // 2 m off, Ψ = 54
    expect(concreteSpall({ tnt: 0.76, standoff: 2, compressiveMPa: C25 })).toEqual({ spall: 0, breach: 0 })
    expect(concreteSpall({ tnt: 0, standoff: 0, compressiveMPa: C25 })).toEqual({ spall: 0, breach: 0 })
  })
})
