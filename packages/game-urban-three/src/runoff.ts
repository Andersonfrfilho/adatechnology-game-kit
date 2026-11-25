import type * as THREE_NS from 'three'
import { GUTTER_SPEED, GUTTER_WIDTH, POND_AREA, SHEET_SPEED } from '@adatechnology/game-urban/networks'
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
  /** Where each downspout discharges (x, z) and on which side (0 or 1), in the order of the state's downspouts: a splash shows there while it rains. */
  readonly downspouts?: readonly (readonly [number, number])[]
}

export type DrawnRunoff = {
  readonly root: THREE_NS.Object3D
  /** Shows the state: the film in each gutter cell, the sheet on the sidewalk, the puddles, the soaked beds, the wet of the paving (`wetness` 0..1). */
  update(wetness: number): void
  /** One frame: the shared clock the flow ripples and the splashes read (seconds). Writes one uniform and a few scales; nothing is allocated. */
  animate(seconds: number): void
  /** The direction each strip's water runs, `x, z` per instance (gutter cells then sidewalk cells, by side): zero where it ends (an inlet). */
  readonly flow: { readonly film: Float32Array; readonly sheet: Float32Array }
  dispose(): void
}

/** Ripples a metre apart on the water, so a speed in metres per second is a phase of this many radians per metre. */
const RIPPLE = 4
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
  const clock = { value: 0 }
  const flowFilm = new Float32Array(total * 2)
  const flowSheet = new Float32Array(total * 2)
  for (let side = 0; side < 2; side++) {
    for (let cell = 0; cell < state.count; cell++) {
      const at = side * state.count + cell
      flowFilm[at * 2] = Math.sign(state.downhill[at]! - at)
      // the sidewalk falls to the kerb: the kerb is at the far z of side 0's sidewalk and the near z of side 1's
      flowSheet[at * 2 + 1] = side === 0 ? 1 : -1
    }
  }
  const flowing = (made: THREE_NS.MeshStandardMaterial, speed: number): THREE_NS.MeshStandardMaterial => {
    made.onBeforeCompile = (shader) => {
      shader.uniforms.uClock = clock
      shader.uniforms.uSpeed = { value: speed }
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec2 aFlow;\nvarying vec2 vFlow;\nvarying vec2 vFlowXZ;\nvarying float vFlowH;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFlow = aFlow;\nvFlowH = instanceMatrix[1][1];\nvFlowXZ = (instanceMatrix * vec4(position, 1.0)).xz;')
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uClock;\nuniform float uSpeed;\nvarying vec2 vFlow;\nvarying vec2 vFlowXZ;\nvarying float vFlowH;')
        .replace('#include <color_fragment>', `#include <color_fragment>
float moving = step(0.001, length(vFlow));
float run = uSpeed * (0.6 + 0.4 * min(1.0, vFlowH / 0.012));
float ripple = 0.5 + 0.5 * sin(dot(vFlowXZ, vFlow) * ${RIPPLE.toFixed(1)} - uClock * run * ${RIPPLE.toFixed(1)});
float cross = 0.6 + 0.4 * sin(dot(vFlowXZ, vec2(-vFlow.y, vFlow.x)) * 11.0 + 1.3);
float glint = ripple * cross * moving;
diffuseColor.rgb = mix(diffuseColor.rgb * 0.7, vec3(0.92, 0.97, 1.0), 0.9 * glint);
diffuseColor.a *= 0.45 + 0.55 * glint;`)
    }
    made.customProgramCacheKey = () => 'urban-runoff-flow'
    return made
  }
  const filmBox = box.clone()
  const sheetBox = box.clone()
  geometries.push(filmBox, sheetBox)
  filmBox.setAttribute('aFlow', new THREE.InstancedBufferAttribute(flowFilm, 2))
  sheetBox.setAttribute('aFlow', new THREE.InstancedBufferAttribute(flowSheet, 2))
  const film = new THREE.InstancedMesh(filmBox, flowing(material(WATER, 0.7), GUTTER_SPEED), total)
  const sheet = new THREE.InstancedMesh(sheetBox, flowing(material(WATER, 0.35), SHEET_SPEED), total)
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
  // a swirl where the gutter goes down the grate, a splash where a downspout discharges: rings that breathe while there is water there
  const ring = new THREE.RingGeometry(0.6, 1, 18)
  ring.rotateX(-Math.PI / 2)
  geometries.push(ring)
  const swirls = params.inlets.map(([x, z]) => {
    const mesh = new THREE.Mesh(ring, material(0xdfeeff, 0.6))
    mesh.position.set(x, 0.02, z)
    mesh.visible = false
    return mesh
  })
  const spouts = (params.downspouts ?? []).map(([x, z]) => {
    const mesh = new THREE.Mesh(ring, material(0xdfeeff, 0.65))
    mesh.position.set(x, 0.02, z)
    mesh.visible = false
    return mesh
  })
  const inletCell = params.inlets.map(([x, z], index) => {
    const side = z < (params.road[1] + params.road[3]) / 2 ? 0 : 1
    void index
    return side * state.count + Math.max(0, Math.min(state.count - 1, Math.floor((x - params.x0) / state.cell)))
  })
  const spoutCell = (params.downspouts ?? []).map(([x, z]) => {
    const side = z < (params.road[1] + params.road[3]) / 2 ? 0 : 1
    return side * state.count + Math.max(0, Math.min(state.count - 1, Math.floor((x - params.x0) / state.cell)))
  })
  root.add(planes, film, sheet, ...mud, ...puddles, ...swirls, ...spouts)

  return {
    root,
    flow: { film: flowFilm, sheet: flowSheet },
    animate(seconds) {
      clock.value = seconds
      swirls.forEach((swirl, index) => {
        const water = state.gutter[inletCell[index]!]! + state.pond[index]!
        swirl.visible = water > 0.05
        if (swirl.visible) swirl.scale.setScalar(0.22 + 0.06 * Math.sin(seconds * 9 + index) + Math.min(0.25, water * 0.01))
      })
      spouts.forEach((splash, index) => {
        splash.visible = state.gutter[spoutCell[index]!]! > 0.05
        if (splash.visible) splash.scale.setScalar(0.18 + 0.07 * Math.abs(Math.sin(seconds * 7 + index)))
      })
    },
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
            const width = litres < 0.01 ? 0 : Math.min(1.4, GUTTER_WIDTH * 0.8 + litres / (LITRES_PER_CUBIC_METRE * state.cell * FILM))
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
