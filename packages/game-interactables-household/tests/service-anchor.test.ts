import { describe, expect, it } from 'vitest'

import { cornersOf, serviceDropAnchorOf } from '../src'
import { bbox, boxes, build, localPrims } from './helpers'

describe('serviceDropAnchorOf', () => {
  it('matches default service_entrance insulator anchor and aluminium conductor', () => {
    const built = build('service_entrance', { house: [0, 3, 10] })
    const drop = built.spec.wires!.find((w) => w.id === 'drop')!
    const anchor = serviceDropAnchorOf('service_entrance')

    expect(anchor.material).toBe('aluminium')
    expect(anchor.section).toBe(2e-5)
    expect(anchor.anchor).toEqual(drop.points[0])

    const tall = build('service_entrance', { h: 7.5, house: [0, 3, 10] })
    const tallDrop = tall.spec.wires!.find((w) => w.id === 'drop')!
    expect(serviceDropAnchorOf('service_entrance', { h: 7.5 }).anchor).toEqual(tallDrop.points[0])
  })

  it('matches service_entrance network variant bracket on -z street face', () => {
    const built = build('service_entrance', { variant: 'network', h: 6 })
    const bracket = boxes(localPrims(built)).find((b) => b.material === 'metal')!
    const box = bbox(cornersOf(bracket))
    const info = serviceDropAnchorOf('service_entrance', { variant: 'network', h: 6 })

    expect(info.material).toBe('aluminium')
    expect(info.section).toBe(2e-5)
    expect(info.anchor[0]).toBe(0)
    expect(info.anchor[1]).toBeCloseTo((box.min[1] + box.max[1]) / 2 + 0.01, 6)
    expect(info.anchor[2]).toBeCloseTo(box.min[2], 6)
  })

  it('matches service_entrance gato variant insulator anchor and 4 mm² copper pair', () => {
    const built = build('service_entrance', { variant: 'gato', h: 7, house: [0, 3, 8] })
    const drop = built.spec.wires!.find((w) => w.id === 'drop')!
    const info = serviceDropAnchorOf('service_entrance', { variant: 'gato', h: 7 })

    expect(info.material).toBe('copper')
    expect(info.section).toBe(8e-6)
    expect(info.anchor).toEqual(drop.points[0])
  })

  it('matches service_mast default weatherhead end point and custom points', () => {
    const plain = localPrims(build('service_mast'))
    const cap = plain[plain.length - 1] as { x: number; y: number; z: number; h: number }
    const defaultInfo = serviceDropAnchorOf('service_mast')

    expect(defaultInfo.material).toBe('aluminium')
    expect(defaultInfo.section).toBe(2e-5)
    expect(defaultInfo.anchor[0]).toBeCloseTo(cap.x, 6)
    expect(defaultInfo.anchor[1]).toBeCloseTo(cap.y + cap.h, 6)
    expect(defaultInfo.anchor[2]).toBeCloseTo(cap.z, 6)

    const customPoints: readonly [number, number, number][] = [
      [0, 1.65, 0],
      [0, 5.85, 0],
      [0, 5.93, 0.08],
      [0, 5.85, 0.16],
    ]
    const customInfo = serviceDropAnchorOf('service_mast', { points: customPoints })
    expect(customInfo.material).toBe('aluminium')
    expect(customInfo.section).toBe(2e-5)
    expect(customInfo.anchor).toEqual([0, 5.85, 0.16])
  })
})
