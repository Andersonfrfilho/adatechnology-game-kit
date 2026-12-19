import { coincidentFacesOf } from '@adatechnology/game-shapes-three'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { RebarCages } from '../src/rebar'
import type { RebarLump } from '../src/rebar'
import { GRAIN, drawCages, pillarCut, poleShot } from './rebar-cage-scenes'

/**
 * The lumps of concrete a bar still grips (`expose` lumps) are drawn on bars that a blast bows across the section, onto the next bar's lumps (CLAUDE.md §13). They are
 * drawn as the renderer draws them (`RebarCages`, broken faces from `lumpFaces`), and a lump is carried onto the next one all the way, from where it is to where the
 * other is: at no step do two of them have a face in the same place.
 */
const shifted = (lump: RebarLump, shift: readonly number[]): RebarLump => {
  const move = (p: readonly number[]): [number, number, number] => [p[0]! + shift[0]!, p[1]! + shift[1]!, p[2]! + shift[2]!]
  return { ...lump, center: move(lump.center), ...(lump.bar ? { bar: [move(lump.bar[0]), move(lump.bar[1])] as const } : {}) }
}

describe('the lumps on the bars of a member', () => {
  it('a lump carried across the section onto the lump of the next bar shares no face with it, at any step of the way', () => {
    let pairs = 0
    const look = { material: new THREE.MeshStandardMaterial(), grain: GRAIN }
    for (const seed of [3, 7, 11]) {
      const exposes = pillarCut(seed)
      for (const e of exposes) {
        const lumps = e.lumps ?? []
        for (const a of lumps)
          for (const b of lumps) {
            if (a === b) continue
            // lumps of bars next to each other across one axis of the section, in one band along the member
            const d = [0, 1, 2].map((k) => b.center[k]! - a.center[k]!)
            if (Math.abs(d[1]!) > 0.05) continue
            for (const [push, keep] of [[0, 2], [2, 0]] as const) {
              if (Math.abs(d[keep]!) > 0.01 || Math.abs(Math.abs(d[push]!) - 0.1) > 0.02) continue
              pairs++
              for (const share of [0, 0.25, 0.5, 0.7, 0.9, 1]) {
                const shift = [0, 0, 0]
                shift[push] = d[push]! * share
                const scene = new THREE.Scene()
                const cages = new RebarCages(THREE, scene)
                // each lump on a cage of its own (as two parts' are), the bars taken off: the lumps only are checked here
                cages.set(`c|${e.part}|a`, [[a.center, a.center]], undefined, [shifted(a, shift)], look)
                cages.set(`c|${e.part}|b`, [[b.center, b.center]], undefined, [b], look)
                for (const bar of cages.meshes()) bar.removeFromParent()
                scene.updateMatrixWorld(true)
                expect(coincidentFacesOf(scene), `seed ${seed}: the lump at ${a.center.map((v) => v.toFixed(3))} carried ${share * 100} % of the way onto the one at ${b.center.map((v) => v.toFixed(3))}`).toEqual([])
              }
            }
          }
      }
    }
    expect(pairs, 'no two lumps of bars next to each other in one band').toBeGreaterThan(0)
  }, 240_000)

  it.each([
    ['a pillar cut by rifle rounds (seed 3)', () => pillarCut(3)],
    ['a pillar cut by rifle rounds (seed 7)', () => pillarCut(7)],
    ['a spun pole after 30 rifle rounds', poleShot],
  ])('%s: its whole cage as drawn, bars and lumps, has no two faces in the same place', (_name, run) => {
    const exposes = run()
    expect(exposes.some((e) => (e.lumps ?? []).length > 0), 'no lump on the bars').toBe(true)
    expect(coincidentFacesOf(drawCages(exposes))).toEqual([])
  }, 120_000)
})
