import type * as THREE_NS from 'three'
import { GUTTER_WIDTH, POND_AREA } from '@adatechnology/game-urban/networks'
import type { RunoffState } from '@adatechnology/game-urban/networks'

type Three = typeof THREE_NS
type Rect = readonly [x0: number, z0: number, x1: number, z1: number]

export type RunoffDrawParams = {
  /** World x of the first cell. */
  readonly x0: number
  /** z of the middle of each side's gutter, and of each side's sidewalk (z0, z1) and the road between the kerbs. */
  readonly gutterZ: readonly [number, number]
  readonly sidewalkZ: readonly [readonly [number, number], readonly [number, number]]
  readonly road: Rect
  /** Where each planting bed lies (its lawn), in the order of the state's beds. */
  readonly beds: readonly Rect[]
  /** Where each inlet's grate is (x, z), in the order of the state's inlets. */
  readonly inlets: readonly (readonly [number, number])[]
}

export type DrawnRunoff = {
  readonly root: THREE_NS.Object3D
  /** Shows the state: the film in each gutter cell, the sheet on the sidewalk, the puddles, the soaked beds, the wet of the paving (`wetness` 0..1). */
  update(wetness: number): void
  dispose(): void
}

const WATER = 0x5f93b8
const MUD = 0x4a3321
const WET = 0x15181c
const FILM = 0.012
const SHEET = 0.004
const LITRES_PER_CUBIC_METRE = 1000
const PUDDLE_DEPTH = 0.03

/**
 * Draws a street's runoff (`createRunoff`): one instance for each gutter cell and sidewalk cell, scaled to the water on it (a thin film in the gutter, a sheet over the sidewalk), a disc at each inlet that has ponded,
 * a darkening over each planting bed that has soaked and a faint wet over the paving. Everything is made once; an update only writes the matrices of the instances that changed.
 */
export function drawRunoff(THREE: Three, state: RunoffState, params: RunoffDrawParams): DrawnRunoff {
  const root = new THREE.Group()
  root.name = 'street:runoff'
  const geometries: THREE_NS.BufferGeometry[] = []
  const materials: THREE_NS.Material[] = []
  const material = (color: number, opacity: number): THREE_NS.MeshStandardMaterial => {
    const made = new THREE.MeshStandardMaterial({ color, transparent: true, opacity, roughness: 0.15, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
    materials.push(made)
    return made
  }
  const box = new THREE.BoxGeometry(1, 1, 1)
  const disc = new THREE.CylinderGeometry(1, 1, 1, 20)
  geometries.push(box, disc)
  const total = state.count * 2
  const film = new THREE.InstancedMesh(box, material(WATER, 0.7), total)
  const sheet = new THREE.InstancedMesh(box, material(WATER, 0.35), total)
  film.frustumCulled = false
  sheet.frustumCulled = false
  const dummy = new THREE.Object3D()
  const lastFilm = new Float32Array(total).fill(-1)
  const lastSheet = new Float32Array(total).fill(-1)
  const place = (mesh: THREE_NS.InstancedMesh, index: number, x: number, z: number, width: number, height: number, length: number): void => {
    dummy.position.set(x, height / 2, z)
    dummy.scale.set(length, Math.max(height, 1e-5), width)
    dummy.updateMatrix()
    mesh.setMatrixAt(index, dummy.matrix)
  }
  const cellX = (cell: number): number => params.x0 + (cell + 0.5) * state.cell
  const paving = new THREE.MeshStandardMaterial({ color: WET, transparent: true, opacity: 0, roughness: 0.2, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })
  materials.push(paving)
  const planes = new THREE.Group()
  const span = state.count * state.cell
  for (const [z0, z1] of [[params.road[1], params.road[3]], ...params.sidewalkZ]) {
    const plane = new THREE.Mesh(box, paving)
    plane.scale.set(span, 0.001, z1 - z0)
    plane.position.set(params.x0 + span / 2, 0.001, (z0 + z1) / 2)
    planes.add(plane)
  }
  const mud = params.beds.map(([x0, z0, x1, z1]) => {
    const mesh = new THREE.Mesh(box, material(MUD, 0))
    mesh.scale.set(x1 - x0, 0.002, z1 - z0)
    mesh.position.set((x0 + x1) / 2, 0.003, (z0 + z1) / 2)
    return mesh
  })
  const puddles = params.inlets.map(([x, z]) => {
    const mesh = new THREE.Mesh(disc, material(WATER, 0.6))
    mesh.position.set(x, PUDDLE_DEPTH / 2, z)
    mesh.scale.set(1e-4, PUDDLE_DEPTH, 1e-4)
    mesh.visible = false
    return mesh
  })
  dummy.scale.set(0, 0, 0)
  dummy.position.set(0, 0, 0)
  dummy.updateMatrix()
  for (let index = 0; index < total; index++) {
    film.setMatrixAt(index, dummy.matrix)
    sheet.setMatrixAt(index, dummy.matrix)
  }
  root.add(planes, film, sheet, ...mud, ...puddles)

  return {
    root,
    update(wetness) {
      paving.opacity = 0.28 * Math.max(0, Math.min(1, wetness))
      let filmChanged = false
      let sheetChanged = false
      for (let side = 0; side < 2; side++) {
        const z = params.gutterZ[side]!
        const [z0, z1] = params.sidewalkZ[side]!
        for (let cell = 0; cell < state.count; cell++) {
          const index = side * state.count + cell
          const litres = state.gutter[index]!
          if (Math.abs(litres - lastFilm[index]!) > 0.01 * Math.max(1, litres)) {
            lastFilm[index] = litres
            // the film is as wide as the water it carries: a cell's litres over its length, in a gutter that is at most a stride wide
            const width = litres < 0.01 ? 0 : Math.min(1.4, GUTTER_WIDTH * 0.4 + litres / (LITRES_PER_CUBIC_METRE * state.cell * FILM))
            place(film, index, cellX(cell), z, width, litres < 0.01 ? 0 : FILM, state.cell)
            filmChanged = true
          }
          const wet = state.sheet[index]!
          if (Math.abs(wet - lastSheet[index]!) > 0.01 * Math.max(0.5, wet)) {
            lastSheet[index] = wet
            place(sheet, index, cellX(cell), (z0 + z1) / 2, wet < 0.02 ? 0 : z1 - z0, wet < 0.02 ? 0 : SHEET, state.cell)
            sheetChanged = true
          }
        }
      }
      if (filmChanged) film.instanceMatrix.needsUpdate = true
      if (sheetChanged) sheet.instanceMatrix.needsUpdate = true
      state.beds.forEach((_bed, index) => {
        const capacity = state.soilCapacity[index]!
        ;(mud[index]!.material as THREE_NS.MeshStandardMaterial).opacity = capacity > 0 ? 0.75 * Math.min(1, state.soil[index]! / capacity) : 0
      })
      puddles.forEach((puddle, index) => {
        const area = Math.min(POND_AREA * 3, state.pond[index]! / (LITRES_PER_CUBIC_METRE * PUDDLE_DEPTH))
        puddle.visible = area > 0.02
        const radius = Math.sqrt(area / Math.PI)
        puddle.scale.set(Math.max(radius, 1e-4), PUDDLE_DEPTH, Math.max(radius, 1e-4))
      })
    },
    dispose() {
      film.dispose()
      sheet.dispose()
      for (const geometry of geometries) geometry.dispose()
      for (const made of materials) made.dispose()
      root.removeFromParent()
    },
  }
}
