import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { cutPlateMesh, plateBoxes, plateFrame, plateGeometry, rectsLeft } from '../src/plate-cut'
import { Visuals } from '../src/visual'
import { builtSolidsOf, collidesAsDrawn } from '../src/built-solids'
import { measureStaticPart } from '../src/static-part-job'
import type { StaticSolid } from '../src/engine-statics'
import { fracturePieces, fracturedGeometry, piecesIn } from '../src/plate-fracture'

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

describe('a ceramic tile a rifle round goes through (cutPlateMesh with its fracture)', () => {
  const tile = () => {
    // one box of one material, as the house draws a tile (three's box comes in a group per face)
    const geometry = new THREE.BoxGeometry(0.6, 0.3, 0.012)
    geometry.clearGroups()
    const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial())
    mesh.updateMatrixWorld(true)
    const mv = new Visuals(THREE, false, 600).makeMeshVis(mesh, 'wall')
    return { mesh, mv }
  }
  const LOOK = { inside: 0xc8a27a, fracture: { spacing: 0.045, seed: 77 } }
  /** A crater a 7.62 round breaks through a ceramic tile (`craterAcross`): 7 cm across, through its 12 mm. */
  const round = (x: number, y: number) => ({ center: new THREE.Vector3(x, y, 0), size: [0.07, 0.07, 0.012], rotation: new THREE.Quaternion() })

  it('loses two or three of the pieces its cracks make round the hit, which fall as those very pieces', () => {
    const { mv } = tile()
    const cut = cutPlateMesh(THREE, mv, round(0.05, 0.02), LOOK)
    expect(cut).not.toBeNull()
    expect(cut!.taken.length).toBeGreaterThanOrEqual(1)
    expect(cut!.taken.length).toBeLessThanOrEqual(4)
    for (const piece of cut!.taken) {
      // the outline of the piece itself, in shares of its own box: a polygon of at least four sides, not a box, and the piece lies round the hit
      expect(piece.outline.length).toBeGreaterThanOrEqual(4)
      for (const [x, y] of piece.outline) expect(Math.max(Math.abs(x), Math.abs(y))).toBeLessThanOrEqual(0.5 + 1e-9)
      expect(Math.hypot(piece.center[0] - 0.05, piece.center[1] - 0.02)).toBeLessThan(0.08)
      expect(piece.size[2]).toBeCloseTo(0.012, 6)
    }
    expect(mv.plateCuts!.gone!.size).toBe(cut!.taken.length)
  })

  it('cracks out from the hole between pieces that stay on the wall: they show the broken material along the crack and do not fall', () => {
    const { mesh, mv } = tile()
    cutPlateMesh(THREE, mv, round(0.05, 0.02), LOOK)
    const cracked = mv.plateCuts!.cracked!
    expect(cracked.size).toBeGreaterThan(2)
    for (const key of cracked) for (const i of key.split(':').map(Number)) expect(mv.plateCuts!.gone!.has(i)).toBe(false)
    // the sides along the cracks are drawn, in the broken material: more of the inside colour than the hole's own sides alone give
    const colors = mesh.geometry.getAttribute('color'), normals = mesh.geometry.getAttribute('normal')
    const inside = new THREE.Color().setHex(0xc8a27a)
    let sides = 0
    for (let i = 0; i < colors.count; i++) if (Math.abs(normals.getZ(i)) < 0.5 && Math.abs(colors.getX(i) - inside.r) < 1e-4) sides++
    const { mv: plain } = tile()
    const noCracks = cutPlateMesh(THREE, plain, round(0.05, 0.02), LOOK)!
    plain.plateCuts!.cracked!.clear()
    const holeOnly = fracturedGeometry(THREE, { min: [-0.3, -0.15, -0.006], max: [0.3, 0.15, 0.006] }, { frame: plateFrame([0.6, 0.3, 0.012]), pieces: plain.plateCuts!.pieces!, gone: plain.plateCuts!.gone! }, { face: () => [1, 1, 1], inside: [inside.r, inside.g, inside.b] })
    let holeSides = 0
    const hc = holeOnly.getAttribute('color'), hn = holeOnly.getAttribute('normal')
    for (let i = 0; i < hc.count; i++) if (Math.abs(hn.getZ(i)) < 0.5 && Math.abs(hc.getX(i) - inside.r) < 1e-4) holeSides++
    expect(noCracks.taken.length).toBeGreaterThan(0)
    expect(sides).toBeGreaterThan(holeSides)
  })

  it('refuses to Voronoi-cut chunky bricks or thick slabs (masonry blocks, hearths), reserving plate fracturing for thin plates', () => {
    for (const [w, h, d] of [[0.23, 0.075, 0.11], [1.6, 0.1, 0.9]] as const) {
      const geometry = new THREE.BoxGeometry(w, h, d)
      geometry.clearGroups()
      const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial())
      mesh.updateMatrixWorld(true)
      const mv = new Visuals(THREE, false, 600).makeMeshVis(mesh, 'masonry')
      expect(cutPlateMesh(THREE, mv, round(0.05, 0.02), LOOK)).toBeNull()
      expect(mv.plateCuts).toBeUndefined()
    }
  })
})

describe('what is left of a ceramic tile a round broke pieces out of, as the engine holds it', () => {
  const tile = () => {
    const geometry = new THREE.BoxGeometry(0.6, 0.3, 0.012)
    geometry.clearGroups()
    const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial())
    mesh.updateMatrixWorld(true)
    return { mesh, mv: new Visuals(THREE, false, 600).makeMeshVis(mesh, 'wall') }
  }
  /** What the engine holds of the tile: the static part measured as `drawn-solids` measures it (vertices, triangles, solids, how it collides). */
  const held = (mesh: THREE.Mesh): StaticSolid[] => {
    const position = mesh.geometry.getAttribute('position')
    const index = mesh.geometry.getIndex()
    const found = index ? Uint32Array.from(index.array as ArrayLike<number>) : Uint32Array.from({ length: position.count }, (_, i) => i)
    const built = builtSolidsOf(mesh)
    return measureStaticPart({
      points: Float64Array.from(position.array as ArrayLike<number>),
      matrix: Float64Array.from(mesh.matrixWorld.elements),
      position: [0, 0, 0], quaternion: [0, 0, 0, 1], scale: [1, 1, 1],
      found, from: 0,
      ...(built ? { solids: built } : {}),
      ...(collidesAsDrawn(mesh) ? { asDrawn: true } : {}),
    })
  }
  /** Whether what the engine holds is at a point of the face: inside a box, or under a triangle of a mesh (a ray across the tile meets it). */
  const holds = (solids: readonly StaticSolid[], u: number, v: number): boolean => {
    const ray = new THREE.Ray(new THREE.Vector3(u, v, 1), new THREE.Vector3(0, 0, -1))
    const hit = new THREE.Vector3()
    for (const solid of solids) {
      if (solid.mesh) {
        const { vertices: p, indices: t } = solid.mesh
        for (let i = 0; i < t.length; i += 3) {
          const at = (k: number) => new THREE.Vector3(p[t[i + k]! * 3]!, p[t[i + k]! * 3 + 1]!, p[t[i + k]! * 3 + 2]!)
          if (ray.intersectTriangle(at(0), at(1), at(2), false, hit)) return true
        }
        continue
      }
      if (Math.abs(u - solid.center[0]) <= solid.half[0] && Math.abs(v - solid.center[1]) <= solid.half[1]) return true
    }
    return false
  }

  it('holds the pieces that stay, whatever their shape, and none of those that fell: not the boxes round the fallen ones', () => {
    const { mesh, mv } = tile()
    cutPlateMesh(THREE, mv, { center: new THREE.Vector3(0.05, 0.02, 0), size: [0.07, 0.07, 0.012], rotation: new THREE.Quaternion() }, { inside: 0xc8a27a, fracture: { spacing: 0.045, seed: 77 } })
    const { pieces, gone } = mv.plateCuts!
    const solids = held(mesh)
    const missing: string[] = []
    const extra: string[] = []
    // points across the face round the hole, each in one piece: held where its piece stays, not held where its piece fell
    for (let u = -0.1; u <= 0.2; u += 0.004) {
      for (let v = -0.08; v <= 0.12; v += 0.004) {
        const piece = pieces!.findIndex((p) => inside(p.outline, u, v))
        if (piece < 0 || nearEdge(pieces![piece]!.outline, u, v)) continue
        const isHeld = holds(solids, u, v)
        if (gone!.has(piece) && isHeld) extra.push(`${u.toFixed(3)},${v.toFixed(3)}`)
        if (!gone!.has(piece) && !isHeld) missing.push(`${u.toFixed(3)},${v.toFixed(3)}`)
      }
    }
    expect(gone!.size).toBeGreaterThan(0)
    expect(extra.slice(0, 5)).toEqual([])
    expect(missing.slice(0, 5), `${missing.length} points of pieces that stay on the wall hold nothing`).toEqual([])
  })
})

/** Whether a point is inside a polygon (even-odd). */
function inside(outline: readonly (readonly [number, number])[], u: number, v: number): boolean {
  let isIn = false
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [ui, vi] = outline[i]!
    const [uj, vj] = outline[j]!
    if (vi > v !== vj > v && u < ((uj - ui) * (v - vi)) / (vj - vi) + ui) isIn = !isIn
  }
  return isIn
}

/** Whether a point lies within 2 mm of a polygon's edge (where the crack's gap or a rounding makes it either side). */
function nearEdge(outline: readonly (readonly [number, number])[], u: number, v: number): boolean {
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [ax, ay] = outline[j]!
    const [bx, by] = outline[i]!
    const dx = bx - ax, dy = by - ay
    const t = Math.max(0, Math.min(1, ((u - ax) * dx + (v - ay) * dy) / (dx * dx + dy * dy || 1)))
    if (Math.hypot(u - (ax + t * dx), v - (ay + t * dy)) < 0.002) return true
  }
  return false
}
