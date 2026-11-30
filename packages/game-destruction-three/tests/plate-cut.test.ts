import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { fracturePieces, fracturedGeometry, piecesIn, plateBoxes, plateFrame, plateGeometry, rectsLeft } from '../src/plate-cut'

/** A baseboard tile: 60 cm along x, 30 cm up, 12 mm thick, centred. */
const TILE = { min: [-0.3, -0.15, -0.006] as const, max: [0.3, 0.15, 0.006] as const }

describe('a plate cut through by the pieces chips broke out of it', () => {
  it('is across its smallest side', () => {
    expect(plateFrame([0.6, 0.3, 0.012])).toEqual({ thin: 2, u: 0, v: 1 })
    expect(plateFrame([1.24, 0.045, 0.6])).toEqual({ thin: 1, u: 0, v: 2 })
  })

  it('keeps all of its face but the hole, in a few rectangles that do not overlap', () => {
    const whole = { u0: -0.3, u1: 0.3, v0: -0.15, v1: 0.15 }
    const cuts = [{ u0: -0.03, u1: 0.03, v0: -0.03, v1: 0.04 }, { u0: 0.02, u1: 0.08, v0: 0, v1: 0.05 }]
    const left = rectsLeft(whole, cuts)
    const area = (r: { u0: number; u1: number; v0: number; v1: number }) => (r.u1 - r.u0) * (r.v1 - r.v0)
    const cutArea = area(cuts[0]!) + area(cuts[1]!) - 0.01 * 0.04
    expect(left.reduce((sum, r) => sum + area(r), 0)).toBeCloseTo(area(whole) - cutArea, 9)
    for (const r of left) for (const k of cuts) expect(r.u1 <= k.u0 + 1e-9 || r.u0 >= k.u1 - 1e-9 || r.v1 <= k.v0 + 1e-9 || r.v0 >= k.v1 - 1e-9).toBe(true)
  })

  it('is drawn with the hole open through it, the sides of the hole in the broken material', () => {
    const frame = plateFrame([0.6, 0.3, 0.012])
    const boxes = plateBoxes(TILE, frame, [{ u0: -0.03, u1: 0.03, v0: -0.03, v1: 0.03 }])
    const geometry = plateGeometry(THREE, TILE, boxes, { face: () => [1, 1, 1], inside: [0.6, 0.4, 0.3] })
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ side: THREE.FrontSide }))
    const ray = (x: number, y: number) => new THREE.Raycaster(new THREE.Vector3(x, y, 1), new THREE.Vector3(0, 0, -1)).intersectObject(mesh, false)
    // through the hole: nothing; beside it: the glazed face, facing out
    expect(ray(0, 0)).toEqual([])
    const face = ray(0.2, 0.1)[0]
    expect(face?.point.z).toBeCloseTo(0.006, 6)
    expect(face?.face?.normal.z).toBeCloseTo(1, 6)
    // a ray along the face into the hole meets its side, in the colour of the inside
    const side = new THREE.Raycaster(new THREE.Vector3(0, 0, 0), new THREE.Vector3(1, 0, 0)).intersectObject(mesh, true)[0]
    expect(side?.point.x).toBeCloseTo(0.03, 6)
    const colors = geometry.getAttribute('color')
    expect([colors.getX(side!.face!.a), colors.getY(side!.face!.a), colors.getZ(side!.face!.a)]).toEqual([expect.closeTo(0.6), expect.closeTo(0.4), expect.closeTo(0.3)])
  })
})

describe('a brittle plate breaking along its cracks (a ceramic tile)', () => {
  const face = { u0: -0.3, u1: 0.3, v0: -0.15, v1: 0.15 }
  const pieces = fracturePieces(face, 0.045, 1234)
  const area = (o: readonly (readonly [number, number])[]) => Math.abs(o.reduce((sum, p, i) => { const q = o[(i + 1) % o.length]!; return sum + p[0] * q[1] - q[0] * p[1] }, 0)) / 2

  it('splits its face into pieces that cover it once', () => {
    expect(pieces.length).toBeGreaterThan(20)
    expect(pieces.reduce((sum, p) => sum + area(p.outline), 0)).toBeCloseTo(0.6 * 0.3, 6)
  })

  it('loses the pieces a chip took, with a broken edge that runs every way, not along a grid', () => {
    const gone = new Set(piecesIn(pieces, { u0: -0.06, u1: 0.06, v0: -0.06, v1: 0.06 }))
    expect(gone.size).toBeGreaterThan(2)
    // the edges of the hole: the sides of the pieces left that face a piece that came out
    const angles: number[] = []
    pieces.forEach((piece, i) => {
      if (gone.has(i)) return
      piece.outline.forEach((q, k) => {
        if (!gone.has(piece.across[k]!)) return
        const r = piece.outline[(k + 1) % piece.outline.length]!
        angles.push(((Math.atan2(r[1] - q[1], r[0] - q[0]) * 180) / Math.PI + 180) % 90)
      })
    })
    expect(angles.length).toBeGreaterThan(4)
    // an edge on a grid is at 0 or 90 degrees: most of these are not
    const offGrid = angles.filter((a) => a > 8 && a < 82)
    expect(offGrid.length / angles.length).toBeGreaterThan(0.5)
    const geometry = fracturedGeometry(THREE, TILE, { frame: plateFrame([0.6, 0.3, 0.012]), pieces, gone }, { face: () => [1, 1, 1], inside: [0.6, 0.4, 0.3] })
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial())
    const through = (x: number, y: number) => new THREE.Raycaster(new THREE.Vector3(x, y, 1), new THREE.Vector3(0, 0, -1)).intersectObject(mesh, false).length === 0
    const gonePiece = pieces[[...gone][0]!]!
    expect(through(gonePiece.seed[0], gonePiece.seed[1])).toBe(true)
    expect(through(0.25, 0.12)).toBe(false)
  })
})
