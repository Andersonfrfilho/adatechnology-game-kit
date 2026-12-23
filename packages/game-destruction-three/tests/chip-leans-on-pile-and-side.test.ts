import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { FragmentSystem } from '../src/fragments'
import type { FragmentSystemOptions } from '../src/fragments'

const STEP = 1 / 60
const SECONDS = 6
/** The chip it lies on (a fragment at rest on the floor) and the built rail beside it, 4 cm higher: the scrap's centre is past the chip's edge and over the rail. */
const CHIP_TOP = 0.055
const RAIL_TOP = 0.098

/** A broken sofa's scrap of foam, as it lay there: its size (m) and how it was turned. */
const SCRAP = [0.049, 0.16, 0.12] as const
const TURNED = [0.1424, 0.3584, 0.5946, 0.7055] as const

/** How the scrap ends, laid with its centre `past` (m) the chip's edge, over a rail whose near side is `gap` (m) from the chip. */
function end({ past, gap }: { readonly past: number; readonly gap: number }): string | null {
  const railEdge = -gap
  const overRail = (z: number): boolean => z <= railEdge && z >= railEdge - 0.3
  const surfaceAt = (_x: number, y: number, z: number): number => (overRail(z) && y >= RAIL_TOP ? RAIL_TOP : 0)
  const scene = new THREE.Scene()
  const options: FragmentSystemOptions = { scene, gravity: 9.8, groundAt: () => 0, max: 100, life: 0, surfaceAt }
  const system = new FragmentSystem(THREE, options)
  const look = system.materialFor('foam', 0xd8c890, false)
  const spawn = (size: readonly [number, number, number], center: readonly [number, number, number], rotation: readonly [number, number, number, number]): THREE.Mesh =>
    system.spawn({ id: 'scrap', shape: 'chunk', center, rotation, velocity: [0, 0, 0], angularVelocity: [0, 0, 0], size, mass: 0.05 } as never, look, 'home', 100) as THREE.Mesh
  spawn([0.3, CHIP_TOP, 0.2], [0, CHIP_TOP / 2, 0.1], [0, 0, 0, 1])
  for (let t = 0; t < 1; t += STEP) system.update(STEP)
  const scrap = spawn(SCRAP, [0, 0.112, -past], TURNED)
  // it slid there off the floor: the floor it keeps was measured further than its own size away, so what is under its centre is asked again (`floorUnder`)
  const live = (system as unknown as { list: { mesh: THREE.Mesh; floor: unknown }[] }).list.find((f) => f.mesh === scrap)
  if (live) live.floor = { x: 0, z: 0.3, y: 0 }
  for (let t = 0; t < SECONDS; t += STEP) system.update(STEP)
  return scrap.matrixAutoUpdate ? `awake after ${SECONDS} s at ${scrap.position.toArray().map((v) => v.toFixed(4)).join(', ')}` : null
}

/**
 * A scrap lying on another with its centre past that one's edge, over the side of something built higher: the pile's rule tipped it off the edge, the side it ran into put it
 * back (`meetSide`), it was laid flat again and tipped again, for good (broken-catalogue-settles, sofa_2seat: 1.4 mm up and down 8 s after the last blow). It leans on the two
 * and rests as it lies.
 */
describe('a scrap across the edge of a pile and the side of something higher comes to rest', () => {
  it.each([0.005, 0.01, 0.015, 0.02, 0.025, 0.03, 0.035, 0.04, 0.05, 0.06])('its centre %d m past the edge', (past) => {
    expect([0, 0.002, 0.004].map((gap) => end({ past, gap }))).toEqual([null, null, null])
  })
})
