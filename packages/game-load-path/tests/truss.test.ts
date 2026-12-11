import { describe, it, expect } from 'vitest'
import { checkTrussStability } from '../src/truss'

describe('truss and portal stability analysis', () => {
  it('intact 4-leg lattice tower is stable', () => {
    const result = checkTrussStability({
      legs: [
        { id: 'l1', at: [0, 0], anchored: true, active: true },
        { id: 'l2', at: [10, 0], anchored: true, active: true },
        { id: 'l3', at: [10, 10], anchored: true, active: true },
        { id: 'l4', at: [0, 10], anchored: true, active: true },
      ],
      bays: [
        {
          id: 'bay1',
          legs: ['l1', 'l2', 'l3', 'l4'],
          diagonals: ['d1', 'd2'],
          activeDiagonals: ['d1', 'd2'],
          minDiagonals: 1,
          upperParts: ['deck1'],
        },
      ],
      centerOfMass: [5, 5],
      minSupportLegs: 3,
    })

    expect(result.stable).toBe(true)
    expect(result.overturning).toBe(false)
    expect(result.buckledBays).toHaveLength(0)
    expect(result.collapsedParts).toHaveLength(0)
    expect(result.activeLegs).toBe(4)
  })

  it('losing 1 redundant diagonal in a bay keeps stability (stable: true)', () => {
    const result = checkTrussStability({
      legs: [
        { id: 'l1', at: [0, 0], anchored: true, active: true },
        { id: 'l2', at: [10, 0], anchored: true, active: true },
        { id: 'l3', at: [10, 10], anchored: true, active: true },
        { id: 'l4', at: [0, 10], anchored: true, active: true },
      ],
      bays: [
        {
          id: 'bay1',
          legs: ['l1', 'l2', 'l3', 'l4'],
          diagonals: ['d1', 'd2'],
          activeDiagonals: ['d1'], // lost d2, but minDiagonals is 1
          minDiagonals: 1,
          upperParts: ['deck1'],
        },
      ],
      centerOfMass: [5, 5],
      minSupportLegs: 3,
    })

    expect(result.stable).toBe(true)
    expect(result.overturning).toBe(false)
    expect(result.buckledBays).toHaveLength(0)
  })

  it('losing bracing across consecutive bays causes buckling collapse (buckledBays + collapsedParts)', () => {
    const result = checkTrussStability({
      legs: [
        { id: 'l1', at: [0, 0], anchored: true, active: true },
        { id: 'l2', at: [10, 0], anchored: true, active: true },
        { id: 'l3', at: [10, 10], anchored: true, active: true },
        { id: 'l4', at: [0, 10], anchored: true, active: true },
      ],
      bays: [
        {
          id: 'bay1',
          legs: ['l1', 'l2', 'l3', 'l4'],
          diagonals: ['d1'],
          activeDiagonals: [], // unbraced
          minDiagonals: 1,
          upperParts: ['deck1'],
        },
        {
          id: 'bay2',
          legs: ['l1', 'l2', 'l3', 'l4'],
          diagonals: ['d2'],
          activeDiagonals: [], // unbraced consecutive
          minDiagonals: 1,
          upperParts: ['deck2'],
        },
      ],
      centerOfMass: [5, 5],
      maxUnbracedBays: 2,
    })

    expect(result.stable).toBe(false)
    expect(result.buckledBays).toContain('bay1')
    expect(result.buckledBays).toContain('bay2')
    expect(result.collapsedParts).toContain('deck1')
    expect(result.collapsedParts).toContain('deck2')
  })

  it('losing 2 legs on the same side of a 4-leg tower causes overturning: true', () => {
    const result = checkTrussStability({
      legs: [
        { id: 'l1', at: [0, 0], anchored: true, active: false }, // lost
        { id: 'l2', at: [10, 0], anchored: true, active: true },
        { id: 'l3', at: [10, 10], anchored: true, active: true },
        { id: 'l4', at: [0, 10], anchored: true, active: false }, // lost
      ],
      bays: [
        {
          id: 'bay1',
          legs: ['l1', 'l2', 'l3', 'l4'],
          diagonals: ['d1', 'd2'],
          activeDiagonals: ['d1', 'd2'],
          upperParts: ['towerTop'],
        },
      ],
      centerOfMass: [5, 5], // Mass is centered, but support base is only on the right side (x=10 line)
      minSupportLegs: 3,
    })

    expect(result.overturning).toBe(true)
    expect(result.stable).toBe(false)
    expect(result.collapsedParts).toContain('towerTop')
  })

  it('2-leg H-frame portal stands with 2 active legs + X-brace and overturns if 1 leg is lost', () => {
    // 2 legs active initially
    const stablePortal = checkTrussStability({
      legs: [
        { id: 'leftLeg', at: [0, 0], anchored: true, active: true },
        { id: 'rightLeg', at: [6, 0], anchored: true, active: true },
      ],
      bays: [
        {
          id: 'portalBay',
          legs: ['leftLeg', 'rightLeg'],
          diagonals: ['xBrace'],
          activeDiagonals: ['xBrace'],
          minDiagonals: 1,
          upperParts: ['crossbeam'],
        },
      ],
      centerOfMass: [3, 0],
      minSupportLegs: 2,
    })

    expect(stablePortal.stable).toBe(true)
    expect(stablePortal.overturning).toBe(false)
    expect(stablePortal.activeLegs).toBe(2)

    const rotatedPortal = checkTrussStability({
      legs: [
        { id: 'leftLeg', at: [0, -3], anchored: true, active: true },
        { id: 'rightLeg', at: [0, 3], anchored: true, active: true },
      ],
      bays: stablePortal.activeLegs ? [{ id: 'portalBay', legs: ['leftLeg', 'rightLeg'], diagonals: ['xBrace'], activeDiagonals: ['xBrace'], minDiagonals: 1, upperParts: ['crossbeam'] }] : [],
      centerOfMass: [0, 0],
      minSupportLegs: 2,
    })
    expect(rotatedPortal.stable).toBe(true)

    // Lose one leg
    const overturnedPortal = checkTrussStability({
      legs: [
        { id: 'leftLeg', at: [0, 0], anchored: true, active: false }, // lost
        { id: 'rightLeg', at: [6, 0], anchored: true, active: true },
      ],
      bays: [
        {
          id: 'portalBay',
          legs: ['leftLeg', 'rightLeg'],
          diagonals: ['xBrace'],
          activeDiagonals: ['xBrace'],
          minDiagonals: 1,
          upperParts: ['crossbeam'],
        },
      ],
      centerOfMass: [3, 2],
      minSupportLegs: 2,
    })

    expect(overturnedPortal.overturning).toBe(true)
    expect(overturnedPortal.stable).toBe(false)
    expect(overturnedPortal.collapsedParts).toContain('crossbeam')
  })
})
