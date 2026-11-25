import * as THREE from 'three'
import { createTerrain } from '@adatechnology/game-terrain'
import { describe, expect, it } from 'vitest'

import { createTerrainRenderer } from '../src'

const CAMERA = { x: 0, y: 2, z: 0 }
const TRENCH = [4, -3, 5, 3] as const
const CELL = 0.1

/** Every vertex of every mesh the ground draws: where it lies and the colour it shows. */
function vertices(group: THREE.Object3D): { x: number; y: number; z: number; color: readonly [number, number, number] }[] {
  const out: { x: number; y: number; z: number; color: readonly [number, number, number] }[] = []
  group.updateMatrixWorld(true)
  group.traverse((object) => {
    const geometry = (object as THREE.Mesh).geometry as THREE.BufferGeometry | undefined
    const base = geometry?.getAttribute('aBase')
    const position = geometry?.getAttribute('position')
    if (!base || !position) return
    for (let i = 0; i < position.count; i++) out.push({ x: position.getX(i), y: position.getY(i), z: position.getZ(i), color: [base.getX(i), base.getY(i), base.getZ(i)] })
  })
  return out
}

const insideTrench = (v: { x: number; z: number }, margin: number): boolean => v.x > TRENCH[0] - margin && v.x < TRENCH[2] + margin && v.z > TRENCH[1] - margin && v.z < TRENCH[3] + margin

describe('an open trench is a clean cut in the lawn', () => {
  const build = (excavations: readonly { rect: readonly [number, number, number, number]; depth: number }[]) => {
    const terrain = createTerrain({ bounds: [-20, -20, 20, 20], layout: { surface: 'lawn', excavations } })
    const view = createTerrainRenderer(THREE, { terrain })
    view.sync(CAMERA)
    return { terrain, view, turf: terrain.material('turf').color }
  }
  const isTurf = (color: readonly [number, number, number], turf: readonly number[]): boolean => Math.abs(color[0] - turf[0]!) + Math.abs(color[1] - turf[1]!) + Math.abs(color[2] - turf[2]!) < 1e-4

  it('no vertex of the wall or the bottom, nor the lip it falls from, shows turf', () => {
    const { view, turf } = build([{ rect: TRENCH, depth: 0.5 }])
    const cut = vertices(view.group).filter((v) => insideTrench(v, CELL * 1.01))
    expect(cut.some((v) => v.y < -0.4)).toBe(true)
    expect(cut.filter((v) => isTurf(v.color, turf))).toEqual([])
  })

  it('the lawn is untouched a cell past the lip, and back whole once the trench is backfilled', () => {
    const { terrain, view, turf } = build([{ rect: TRENCH, depth: 0.5 }])
    const past = vertices(view.group).filter((v) => insideTrench(v, CELL * 3) && !insideTrench(v, CELL * 1.5))
    expect(past.length).toBeGreaterThan(0)
    expect(past.every((v) => isTurf(v.color, turf))).toBe(true)
    terrain.setLayout({ surface: 'lawn' })
    view.sync(CAMERA)
    const filled = vertices(view.group).filter((v) => insideTrench(v, CELL * 2))
    expect(filled.every((v) => Math.abs(v.y) < 1e-6 && isTurf(v.color, turf))).toBe(true)
  })
})
