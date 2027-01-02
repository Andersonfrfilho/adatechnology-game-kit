import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createStreetParking, createStreetRunoff } from '../src'

const FRAME = { x0: 0, x1: 80, axisZ: 0, halfRoad: 5, sidewalk: 1.8 } as const

describe('a street composed from its parts', () => {
  it('lays what stands on the road at the road\'s level when the street says it lies under its sidewalks (`roadLevel`)', () => {
    const level = -0.12
    const frame = { ...FRAME, roadLevel: level }
    const vehicles = { build: () => ({ group: new THREE.Group() }) }
    const parking = createStreetParking({ THREE, scene: new THREE.Group(), frame, inlets: [], driveways: [], vehicles, mix: [{ ref: 'a', weight: 1 }], share: 1, seed: 4 })
    expect(parking.drawn.root.position.y).toBe(level)
    expect(parking.cars.length).toBeGreaterThan(0)
    for (const car of parking.carsRoot!.children) expect(car.position.y).toBe(level)
    // the rain: the gutters' water, the inlets' falls, the wet of the road and the puddles on the road, the sheet of the sidewalks on theirs
    const scene = new THREE.Group()
    const run = createStreetRunoff({ THREE, scene, frame, inlets: [[20.5, -5.2]], downspouts: [{ at: [30, -6], area: 70 }], wet: { value: 0 }, sky: { value: 1 } })
    const meshes: THREE.Mesh[] = []
    run.drawn.root.traverse((object) => { if ((object as THREE.Mesh).isMesh) meshes.push(object as THREE.Mesh) })
    const planes = meshes.filter((mesh) => mesh.geometry.type === 'BoxGeometry' && mesh.scale.x === 80)
    const roadPlane = planes.find((mesh) => Math.abs(mesh.position.z) < 1)!
    expect(roadPlane.position.y).toBeLessThan(level + 0.01)
    for (const plane of planes.filter((mesh) => Math.abs(mesh.position.z) > 1)) expect(plane.position.y).toBeGreaterThan(0)
    expect(run.drawn.root.children.filter((child) => child.position.y === level).length).toBeGreaterThan(0)
    run.dispose()
  })

  it('runs the rain of one street: no water while dry, every litre accounted for, the ground wet and mirroring what the weather says', () => {
    const wet = { value: 0 }
    const sky = { value: 1 }
    const run = createStreetRunoff({ THREE, scene: new THREE.Group(), frame: FRAME, inlets: [[20.5, -5.2], [60.5, 5.2]], downspouts: [{ at: [30, -6], area: 70 }], wet, sky })
    for (let t = 0; t < 30; t += 0.25) run.step(0.25, 0, 0, 1)
    expect(run.state.balance()).toEqual({ fallen: 0, taken: 0, stored: 0, evaporated: 0 })
    for (let t = 0; t < 120; t += 0.25) run.step(0.25, 40, 0.8, 0.3)
    const { fallen, taken, stored, evaporated } = run.state.balance()
    expect(taken).toBeGreaterThan(0)
    expect(taken + stored + evaporated).toBeCloseTo(fallen, 0)
    expect(wet.value).toBe(0.8)
    expect(sky.value).toBe(0.3)
    run.dispose()
  })

  it('parks along one street: bays that break no rule, none across a driveway, cars by seed from the lent vehicles', () => {
    const built: string[] = []
    const params = {
      THREE,
      scene: new THREE.Group(),
      frame: FRAME,
      inlets: [[20.5, -5.2]] as const,
      driveways: [{ x0: 40, x1: 43.6, side: 0 as const }],
      vehicles: { build: (ref: string) => (built.push(ref), { group: new THREE.Group() }) },
      mix: [{ ref: 'a', weight: 3 }, { ref: 'b', weight: 1 }],
      seed: 4,
    }
    const parking = createStreetParking(params)
    expect(parking.bays.length).toBeGreaterThan(4)
    expect(parking.violations).toEqual([])
    expect(parking.bays.some((bay) => bay.side === 0 && bay.x0 < 43.6 && bay.x1 > 40)).toBe(false)
    expect(parking.carsRoot?.children.length).toBe(parking.cars.length)
    expect(built.every((ref) => ref === 'a' || ref === 'b')).toBe(true)
    expect(createStreetParking({ ...params, scene: new THREE.Group() }).cars).toEqual(parking.cars)
    expect(createStreetParking({ THREE, scene: new THREE.Group(), frame: FRAME, inlets: [], driveways: [], seed: 4 }).cars).toEqual([])
  })

  it('stands bikes across the kerb in the moto bays, the rear wheel to it, and paints the bay with its word', () => {
    const placed: { ref: string; x: number; z: number; yaw: number }[] = []
    const vehicles = { build: (ref: string) => { const group = new THREE.Group(); placed.push({ ref, x: 0, z: 0, yaw: 0 }); const entry = placed[placed.length - 1]!; Object.defineProperty(group, 'position', { value: { set: (x: number, _y: number, z: number) => Object.assign(entry, { x, z }) } }); return { group } } }
    const parking = createStreetParking({ THREE, scene: new THREE.Group(), frame: FRAME, inlets: [[20.5, -5.2]], driveways: [{ x0: 40, x1: 43.6, side: 0 as const }], vehicles, mix: [{ ref: 'car', weight: 3 }, { ref: 'moto', weight: 3, bike: true }], share: 0.9, seed: 4 })
    expect(parking.violations).toEqual([])
    const motoBays = parking.bays.filter((bay) => bay.kind === 'moto')
    expect(motoBays.length).toBeGreaterThan(0)
    const bikes = parking.cars.filter((car) => car.isBike)
    expect(bikes.length).toBeGreaterThan(motoBays.length)
    expect(placed.filter((entry) => entry.ref === 'moto')).toHaveLength(bikes.length)
    expect(parking.cars.every((car) => car.isBike === (parking.bays.find((bay) => bay.id === car.bay)!.kind === 'moto'))).toBe(true)
    for (const entry of placed.filter((item) => item.ref === 'moto')) {
      const kerb = FRAME.axisZ + (entry.z < FRAME.axisZ ? -FRAME.halfRoad : FRAME.halfRoad)
      expect(Math.abs(entry.z - kerb)).toBeCloseTo(1, 6)
    }
    const painted = parking.drawn.root.children.length
    expect(painted).toBeGreaterThan(14 * motoBays.length)
  })

  it('paints no stroke over another on the same layer: the lines, the bays\' words and their runs lie at 2 mm steps (rule 13)', () => {
    type Quad = { readonly corners: readonly (readonly [number, number])[]; readonly y: number }
    const quadOf = (mesh: THREE.Mesh): Quad => {
      const cos = Math.cos(mesh.rotation.y)
      const sin = Math.sin(mesh.rotation.y)
      const corners = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([cx, cz]): readonly [number, number] => {
        const x = (cx * mesh.scale.x) / 2
        const z = (cz * mesh.scale.z) / 2
        return [mesh.position.x + x * cos + z * sin, mesh.position.z - x * sin + z * cos]
      })
      return { corners, y: mesh.position.y }
    }
    const axesOf = (quad: Quad): readonly (readonly [number, number])[] => [0, 1].map((index): readonly [number, number] => [quad.corners[index + 1]![1] - quad.corners[index]![1], quad.corners[index]![0] - quad.corners[index + 1]![0]])
    const overlaps = (a: Quad, b: Quad): boolean =>
      [...axesOf(a), ...axesOf(b)].every(([ax, az]) => {
        const range = (quad: Quad): readonly [number, number] => {
          const dots = quad.corners.map(([x, z]) => x * ax + z * az)
          return [Math.min(...dots), Math.max(...dots)]
        }
        const [a0, a1] = range(a)
        const [b0, b1] = range(b)
        const length = Math.hypot(ax, az)
        return Math.min(a1, b1) - Math.max(a0, b0) > 1e-4 * length
      })
    for (const seed of [1, 4, 9]) {
      for (const driveways of [[], [{ x0: 40, x1: 43.6, side: 0 as const }], [{ x0: 10, x1: 13.6, side: 1 as const }, { x0: 50, x1: 54, side: 0 as const }]]) {
        const parking = createStreetParking({ THREE, scene: new THREE.Group(), frame: FRAME, inlets: [[20.5, -5.2]], driveways, seed })
        const strokes = parking.drawn.root.children.filter((child): child is THREE.Mesh => (child as THREE.Mesh).isMesh === true && (child as THREE.Mesh).geometry.type === 'PlaneGeometry').map(quadOf)
        expect(strokes.length).toBeGreaterThan(10)
        const clashes: string[] = []
        for (let i = 0; i < strokes.length; i++) {
          for (let j = i + 1; j < strokes.length; j++) if (Math.abs(strokes[i]!.y - strokes[j]!.y) < 0.002 - 1e-9 && overlaps(strokes[i]!, strokes[j]!)) clashes.push(`${i}/${j}`)
        }
        expect(clashes, `seed ${seed}, ${driveways.length} driveways`).toEqual([])
      }
    }
  })

  it('lays the film of wet and the mud of a bed at least 2 mm over the ground, each over the one under it (rule 13)', () => {
    const scene = new THREE.Group()
    createStreetRunoff({ THREE, scene, frame: FRAME, inlets: [[20.5, -5.2]], downspouts: [], beds: [[4, -7, 7, -6]], wet: { value: 0 }, sky: { value: 1 } })
    const slabs: { readonly bottom: number; readonly top: number }[] = []
    scene.traverse((object) => {
      const mesh = object as THREE.Mesh
      if (mesh.isMesh && !(mesh as THREE.InstancedMesh).isInstancedMesh && mesh.geometry.type === 'BoxGeometry') slabs.push({ bottom: mesh.position.y - mesh.scale.y / 2, top: mesh.position.y + mesh.scale.y / 2 })
    })
    expect(slabs.length).toBeGreaterThan(3)
    for (const slab of slabs) expect(slab.bottom).toBeGreaterThanOrEqual(0.002 - 1e-9)
    const [wet, mud] = [slabs[0]!, slabs[slabs.length - 1]!]
    expect(mud.bottom - wet.top).toBeGreaterThan(0)
  })
})
