import type * as THREE_NS from 'three'
import { markShared } from '@adatechnology/game-shapes-three'

import type { ModelKit } from './kit'

// triangulating an outline (an extrusion with arcs, splines or holes) is the slow part of a model: each one is built once per kit and shared by every model that uses it
const shared = new WeakMap<ModelKit, Map<string, THREE_NS.BufferGeometry>>()

/** The geometry `key` names for this kit, built by `build` the first time and marked shared (released with the kit, never with a model). */
export function sharedGeometry(kit: ModelKit, key: string, build: () => THREE_NS.BufferGeometry): THREE_NS.BufferGeometry {
  const cache = shared.get(kit) ?? new Map<string, THREE_NS.BufferGeometry>()
  shared.set(kit, cache)
  let geometry = cache.get(key)
  if (!geometry) {
    geometry = build()
    markShared(geometry)
    cache.set(key, geometry)
  }
  return geometry
}

/** The bent wire or hose along a Catmull-Rom curve, made once per kit. */
export const sharedTube = (kit: ModelKit, curve: THREE_NS.CatmullRomCurve3, tubularSegments: number, radius: number, radialSegments: number): THREE_NS.BufferGeometry => {
  const key = JSON.stringify([tubularSegments, radius, radialSegments, curve.closed, curve.curveType, curve.tension, curve.points.map((point) => point.toArray())])
  return sharedGeometry(kit, `tube:${key}`, () => new kit.THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, false))
}

/** Where an extrusion goes once it is cut: turned about x and y, then moved. */
export interface ExtrusionSeat {
  readonly turnX?: number
  readonly turnY?: number
  readonly move?: readonly [number, number, number]
}

const CURVE_DIVISIONS = 12

/** An extrusion, seated and cut once per kit: keyed by every point of its outlines and holes, every option and the seat. */
export const sharedExtrusion = (kit: ModelKit, shapes: THREE_NS.Shape | THREE_NS.Shape[], options: THREE_NS.ExtrudeGeometryOptions, { turnX = 0, turnY = 0, move = [0, 0, 0] }: ExtrusionSeat = {}): THREE_NS.BufferGeometry => {
  const outlines = [shapes].flat().map((shape) => {
    const { shape: outline, holes } = shape.extractPoints(options.curveSegments ?? CURVE_DIVISIONS)
    return [outline, ...holes].map((line) => line.map(({ x, y }) => `${x},${y}`).join(' ')).join('/')
  })
  return sharedGeometry(kit, `extrusion:${JSON.stringify([options, turnX, turnY, move])}:${outlines.join('|')}`, () => {
    const made = new kit.THREE.ExtrudeGeometry(shapes, options)
    if (turnX) made.rotateX(turnX)
    if (turnY) made.rotateY(turnY)
    return made.translate(...move)
  })
}
