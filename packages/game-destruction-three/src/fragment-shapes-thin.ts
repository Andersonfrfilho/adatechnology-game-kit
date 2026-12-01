/**
 * How the thin materials come apart, drawn in the unit box (CLAUDE.md §6, criterion 2: the response of the material): rigid plastic cracks into flat plates with straight sharp
 * edges, cloth and leather tear into ribbons frayed at their ends that sag, a sheet of metal tears into a jagged piece bent along a fold. Each is a handful of shared shapes,
 * as the wood and the MDF are (`fragment-shapes.ts`), taken by the hash of the fragment's id.
 */
import type * as THREE_NS from 'three'

import { createRng } from './math'

const extruded = (THREE: typeof THREE_NS, outline: ReadonlyArray<readonly [number, number]>): THREE_NS.BufferGeometry => {
  const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)))
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false })
  geometry.translate(0, 0, -0.5)
  return geometry
}

/** Corners of a plate of plastic (at least, at most): a crack runs straight, so a piece has few corners and long straight edges. */
const PLATE_CORNERS: readonly [number, number] = [4, 7]

/**
 * A piece of rigid plastic broken off (a bucket's wall, a chair's seat, a bin): a flat plate in the unit box, thin along z, outlined by a few straight cracks meeting at sharp
 * corners (some of them acute), extruded to its thickness. Never rounded, never torn.
 */
export function buildPlateGeometry(THREE: typeof THREE_NS, seed: number): THREE_NS.BufferGeometry {
  const rnd = createRng(11000 + seed)
  const corners = PLATE_CORNERS[0] + Math.floor(rnd() * (PLATE_CORNERS[1] - PLATE_CORNERS[0] + 1))
  // the corners go round in turn at uneven angles and reach out to the edge of the box or short of it: a convex plate of straight cracks
  const steps = Array.from({ length: corners }, () => 0.4 + rnd())
  const total = steps.reduce((sum, step) => sum + step, 0)
  let angle = rnd() * Math.PI * 2
  const outline: Array<[number, number]> = []
  for (const step of steps) {
    angle += (step / total) * Math.PI * 2
    const reach = 0.5 * (0.7 + 0.3 * rnd())
    const x = Math.cos(angle)
    const y = Math.sin(angle)
    const scale = reach / Math.max(Math.abs(x), Math.abs(y))
    outline.push([x * scale, y * scale])
  }
  return extruded(THREE, outline)
}

/** Stations along a ribbon of cloth and how far its edge frays in at the torn ends. */
const STRIP_STATIONS = 8
const STRIP_FRAY = 0.35

/**
 * A ribbon of cloth or leather torn off (a curtain, a sofa's cover, a coat): long along x in the unit box, its two edges ragged where the threads gave, its ends frayed into
 * points, the whole ribbon sagging in a wave across its thickness (cloth never lies flat as a board). About 60 triangles.
 */
export function buildStripGeometry(THREE: typeof THREE_NS, seed: number): THREE_NS.BufferGeometry {
  const rnd = createRng(12000 + seed)
  const phase = rnd() * Math.PI * 2
  const positions: number[] = []
  const top: number[][] = []
  const bottom: number[][] = []
  for (let i = 0; i <= STRIP_STATIONS; i++) {
    const t = i / STRIP_STATIONS
    const x = -0.5 + t
    // narrower toward the frayed ends, ragged along the edges
    const end = Math.min(t, 1 - t) < 0.15 ? STRIP_FRAY * (1 - Math.min(t, 1 - t) / 0.15) : 0
    const half = 0.5 * (1 - end) * (0.8 + 0.2 * rnd())
    const sag = 0.35 * Math.sin(phase + t * Math.PI * 2)
    top.push([x, half, sag])
    bottom.push([x, -half * (0.8 + 0.2 * rnd()), sag])
  }
  const thick = 0.5
  for (let i = 0; i < STRIP_STATIONS; i++) {
    const [a, b, c, d] = [top[i]!, top[i + 1]!, bottom[i + 1]!, bottom[i]!]
    for (const side of [thick, -thick]) {
      const lift = (p: number[]): number[] => [p[0]!, p[1]!, Math.max(-0.5, Math.min(0.5, p[2]! + side * 0.3))]
      const [p, q, r, s] = [lift(a), lift(b), lift(c), lift(d)]
      if (side > 0) positions.push(...p, ...s, ...q, ...q, ...s, ...r)
      else positions.push(...p, ...q, ...s, ...q, ...r, ...s)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.computeVertexNormals()
  return geometry
}

/**
 * A piece of sheet metal torn off (a cabinet's side, a bin's lid, a mailbox): a jagged outline of short tears, thin along z in the unit box, bent along a fold across it so the
 * two halves meet at an angle (metal bends before it tears, it never breaks flat).
 */
export function buildBentSheetGeometry(THREE: typeof THREE_NS, seed: number): THREE_NS.BufferGeometry {
  const rnd = createRng(13000 + seed)
  const teeth = 9
  const outline: Array<[number, number]> = []
  // round the box in short tears: each corner of the outline a little in from the edge
  for (let i = 0; i < teeth * 4; i++) {
    const t = (i % teeth) / teeth
    const inward = 0.08 * rnd()
    const side = Math.floor(i / teeth)
    const along = -0.5 + t
    outline.push(side === 0 ? [along, -0.5 + inward] : side === 1 ? [0.5 - inward, along] : side === 2 ? [-along, 0.5 - inward] : [-0.5 + inward, -along])
  }
  const geometry = extruded(THREE, outline)
  // the fold: one half turned about the y axis at x = fold, by an angle that keeps the piece inside the unit box
  const fold = -0.15 + 0.3 * rnd()
  const bend = 0.6 + 0.5 * rnd()
  const position = geometry.getAttribute('position')
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i)
    if (x <= fold) continue
    const dx = x - fold
    position.setXYZ(i, fold + dx * Math.cos(bend), position.getY(i), position.getZ(i) * Math.cos(bend) + dx * Math.sin(bend) * 0.9)
  }
  geometry.computeBoundingBox()
  const box = geometry.boundingBox as THREE_NS.Box3
  const center = box.getCenter(new THREE.Vector3())
  const size = box.getSize(new THREE.Vector3())
  geometry.translate(-center.x, -center.y, -center.z)
  geometry.scale(1 / Math.max(size.x, 1e-6), 1 / Math.max(size.y, 1e-6), 1 / Math.max(size.z, 1e-6))
  geometry.computeVertexNormals()
  return geometry
}

/** The thinnest side of a piece that is a plate, a ribbon or a sheet, as a share of its longest: a 4 mm skin of a 20 cm piece is, a 8 cm lump of a 10 cm block is not. */
const THIN_SHARE = 0.25
/** A fragment thin enough to be a plate, a ribbon or a sheet of its material. */
export const isThinFragment = (size: readonly number[]): boolean => Math.min(size[0], size[1], size[2]) <= THIN_SHARE * Math.max(size[0], size[1], size[2])
