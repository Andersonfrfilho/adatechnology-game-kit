import type * as THREE_NS from 'three'
import { GUTTER_SPEED, POND_AREA, SHEET_SPEED } from '@adatechnology/game-urban/networks'
import type { RunoffState } from '@adatechnology/game-urban/networks'

import { createCascade } from './runoff-cascade'
import { WATER_NOISE_GLSL, createStream } from './runoff-stream'

type Three = typeof THREE_NS
type Rect = readonly [x0: number, z0: number, x1: number, z1: number]

export type RunoffDrawParams = {
  /** World x of the first cell. */
  readonly x0: number
  /** z of the middle of each side's gutter, and of each side's sidewalk (z0, z1) and the road between the kerbs. */
  readonly gutterZ: readonly [number, number]
  readonly sidewalkZ: readonly [readonly [number, number], readonly [number, number]]
  readonly road: Rect
  /** The height of the road's surface, metres (default 0): the water of the gutters and the inlets, the wet of the road and the puddles lie on it, the sidewalk's and the beds' on the sidewalk (0). */
  readonly roadLevel?: number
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
  /** One frame: the shared clock the ripples, the rings of the rain (mm/h) and the splashes read, and the sky the water mirrors (`daylight` 0..1). Writes uniforms only; nothing is allocated. */
  animate(seconds: number, rainMmPerHour?: number, daylight?: number): void
  /** The direction the water runs in each cell, `x, z` (gutter cells then sidewalk cells, by side): zero where it ends (an inlet). */
  readonly flow: { readonly film: Float32Array; readonly sheet: Float32Array }
  dispose(): void
}

const WET = 0x15181c
const MUD = 0x4a3321
const WATER = 0x9cc9ea
const SHEET = 0.004
/** The film of wet on the paving lies this far over the ground and the mud of a bed over that, the stream over both (`STREAM_LIFT` of runoff-stream): each layer at least 2 mm clear of the one under it (rule 13). */
const WET_LIFT = 0.002
const WET_THICKNESS = 0.001
const MUD_LIFT = 0.0035
const MUD_THICKNESS = 0.002
const LITRES_PER_CUBIC_METRE = 1000
const PUDDLE_DEPTH = 0.03
/** The gutter's cross fall to the kerb (sarjeta, about 8 %): its water is a triangle, as deep at the kerb as it is wide times this. */
const GUTTER_FALL = 0.08
const MAX_WIDTH = 1.2
const MAX_DEPTH = 0.035
/** How far from the kerb the water spreads where it pours into a grate: over the whole grate. */
const GRATE_REACH = 0.55
/** Litres in a cell below which the gutter shows no water. */
const DRY = 0.02
/** Of the mud of a cell, what the next one downstream still carries. */
const MUD_CARRIED = 0.96
const SKY_DAY = [0.24, 0.27, 0.3] as const
const SKY_NIGHT = [0.012, 0.014, 0.02] as const

// the sidewalk's sheet: a film that shimmers in tiny glints, with rivulets that wander down the fall to the kerb, brown where a bed runs over
const SHEET_VERTEX_COMMON = `#include <common>
attribute vec2 aFlow;
attribute float aMud;
varying vec2 vFlow;
varying vec2 vFlowXZ;
varying float vMud;`
const SHEET_VERTEX_BEGIN = `#include <begin_vertex>
vFlow = aFlow;
vMud = aMud;
vFlowXZ = (instanceMatrix * vec4(position, 1.0)).xz;`
const SHEET_FRAGMENT_COMMON = `#include <common>
uniform float uClock;
uniform float uSpeed;
varying vec2 vFlow;
varying vec2 vFlowXZ;
varying float vMud;
${WATER_NOISE_GLSL}`
const SHEET_FRAGMENT_COLOR = `#include <color_fragment>
vec2 rnQ = vec2(dot(vFlowXZ, vFlow), dot(vFlowXZ, vec2(-vFlow.y, vFlow.x)));
float rnT = uClock * uSpeed * 2.0;
float rnLine = rnQ.y * 6.0 + 0.9 * rnNoise(vec2(rnQ.x * 2.5, rnQ.y * 6.0));
float rnRivulet = step(0.62, rnHash(vec2(floor(rnLine), 1.7))) * (1.0 - smoothstep(0.0, 0.12, abs(fract(rnLine) - 0.5)));
float rnPulse = 0.55 + 0.45 * sin((rnQ.x - rnT) * 30.0 + rnHash(vec2(floor(rnLine), 4.0)) * 6.0);
float rnGlint = pow(rnNoise(vFlowXZ * 60.0 + uClock * vec2(1.3, -0.9)), 14.0);
vec3 rnTint = mix(diffuseColor.rgb, vec3(0.38, 0.27, 0.16), vMud);
diffuseColor.rgb = mix(rnTint * 0.6, vec3(0.9, 0.95, 1.0), clamp(0.5 * rnRivulet * rnPulse + 1.5 * rnGlint, 0.0, 1.0) * (1.0 - 0.6 * vMud));
diffuseColor.a *= 0.3 + 0.7 * clamp(0.8 * rnRivulet * rnPulse + 1.5 * rnGlint + vMud, 0.0, 1.0);`

/**
 * Draws a street's runoff (`createRunoff`): the water of both gutters as one mesh (`createStream`, as wide and deep as each cell carries, hugging the kerb), the water pouring into each grate
 * and splashing at each downspout as one cloud of points (`createCascade`), the sidewalk's sheet with its rivulets, a puddle at each inlet that has ponded, a darkening over each planting bed that
 * has soaked and a faint wet over the paving. Everything is made once; an update writes the water per cell into the attributes, and a frame writes uniforms.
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
  const { count } = state
  const total = count * 2
  const uniforms = { uClock: { value: 0 }, uSpeed: { value: GUTTER_SPEED }, uRain: { value: 0 }, uSky: { value: new THREE.Color(...SKY_DAY) }, uLight: { value: 1 } }
  const flowFilm = new Float32Array(total * 2)
  const flowSheet = new Float32Array(total * 2)
  for (let side = 0; side < 2; side++) {
    for (let cell = 0; cell < count; cell++) {
      const at = side * count + cell
      flowFilm[at * 2] = Math.sign(state.downhill[at]! - at)
      // the sidewalk falls to the kerb: the kerb is at the far z of side 0's sidewalk and the near z of side 1's
      flowSheet[at * 2 + 1] = side === 0 ? 1 : -1
    }
  }
  const middle = (params.road[1] + params.road[3]) / 2
  const cellOf = (x: number, z: number): number => (z < middle ? 0 : 1) * count + Math.max(0, Math.min(count - 1, Math.floor((x - params.x0) / state.cell)))
  const inletCell = params.inlets.map(([x, z]) => cellOf(x, z))
  const spoutCell = (params.downspouts ?? []).map(([x, z]) => cellOf(x, z))

  const roadLevel = params.roadLevel ?? 0
  const stream = createStream(THREE, { x0: params.x0, cell: state.cell, count, kerbZ: [params.road[1], params.road[3]], flow: flowFilm, inlets: params.inlets.map(([x], index) => ({ x, at: inletCell[index]! })) }, uniforms)
  const cascade = createCascade(THREE, {
    inlets: params.inlets.map(([x, z], index) => {
      const at = inletCell[index]!
      const first = Math.floor(at / count) * count
      const from: (-1 | 1)[] = []
      if (at > first && state.downhill[at - 1] === at) from.push(-1)
      if (at < first + count - 1 && state.downhill[at + 1] === at) from.push(1)
      return { x, y: roadLevel, z, from }
    }),
    downspouts: params.downspouts ?? [],
  }, uniforms.uClock, uniforms.uLight)
  geometries.push(stream.geometry, cascade.geometry)
  materials.push(stream.material, cascade.material)

  const sheetBox = box.clone()
  geometries.push(sheetBox)
  sheetBox.setAttribute('aFlow', new THREE.InstancedBufferAttribute(flowSheet, 2))
  const sheetMud = new Float32Array(total)
  const sheetMudAttribute = new THREE.InstancedBufferAttribute(sheetMud, 1)
  sheetBox.setAttribute('aMud', sheetMudAttribute)
  const sheetMaterial = material(WATER, 0.5)
  // a film over rough paving: its sun highlight spreads instead of whitening a disc of the sidewalk
  sheetMaterial.roughness = 0.4
  sheetMaterial.onBeforeCompile = (shader) => {
    shader.uniforms.uClock = uniforms.uClock
    shader.uniforms.uSpeed = { value: SHEET_SPEED }
    shader.vertexShader = shader.vertexShader.replace('#include <common>', SHEET_VERTEX_COMMON).replace('#include <begin_vertex>', SHEET_VERTEX_BEGIN)
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', SHEET_FRAGMENT_COMMON).replace('#include <color_fragment>', SHEET_FRAGMENT_COLOR)
  }
  sheetMaterial.customProgramCacheKey = () => 'urban-runoff-sheet'
  const sheet = new THREE.InstancedMesh(sheetBox, sheetMaterial, total)
  sheet.frustumCulled = false
  const dummy = new THREE.Object3D()
  const lastSheet = new Float32Array(total).fill(-1)
  const place = (index: number, x: number, z: number, width: number, height: number): void => {
    dummy.position.set(x, height / 2, z)
    dummy.scale.set(state.cell, Math.max(height, 1e-5), width)
    dummy.updateMatrix()
    sheet.setMatrixAt(index, dummy.matrix)
  }
  const cellX = (cell: number): number => params.x0 + (cell + 0.5) * state.cell
  const paving = new THREE.MeshStandardMaterial({ color: WET, transparent: true, opacity: 0, roughness: 0.2, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })
  materials.push(paving)
  const planes = new THREE.Group()
  const span = count * state.cell
  for (const [z0, z1, level] of [[params.road[1], params.road[3], roadLevel], ...params.sidewalkZ.map(([a, b]) => [a, b, 0] as const)] as const) {
    const plane = new THREE.Mesh(box, paving)
    plane.scale.set(span, WET_THICKNESS, z1 - z0)
    plane.position.set(params.x0 + span / 2, level + WET_LIFT + WET_THICKNESS / 2, (z0 + z1) / 2)
    planes.add(plane)
  }
  const mud = params.beds.map(([x0, z0, x1, z1]) => {
    const mesh = new THREE.Mesh(box, material(MUD, 0))
    mesh.scale.set(x1 - x0, MUD_THICKNESS, z1 - z0)
    mesh.position.set((x0 + x1) / 2, MUD_LIFT + MUD_THICKNESS / 2, (z0 + z1) / 2)
    return mesh
  })
  const puddles = params.inlets.map(([x, z]) => {
    const mesh = new THREE.Mesh(disc, material(WATER, 0.6))
    mesh.position.set(x, roadLevel + PUDDLE_DEPTH / 2, z)
    mesh.scale.set(1e-4, PUDDLE_DEPTH, 1e-4)
    mesh.visible = false
    return mesh
  })
  dummy.scale.set(0, 0, 0)
  dummy.position.set(0, 0, 0)
  dummy.updateMatrix()
  for (let index = 0; index < total; index++) sheet.setMatrixAt(index, dummy.matrix)
  stream.mesh.position.y = roadLevel
  root.add(planes, stream.mesh, sheet, cascade.points, ...mud, ...puddles)

  // per gutter cell, written by `update`: the stream's width and depth, its mud and its foam; per grate and downspout, how hard the water falls there
  const width = new Float32Array(total)
  const depth = new Float32Array(total)
  const mudOf = new Float32Array(total)
  const foam = new Float32Array(total)
  const intoInlet = new Float32Array(params.inlets.length)
  const fromSpout = new Float32Array(spoutCell.length)
  const bedOver = new Uint8Array(total)
  const carryMud = (): void => {
    for (let side = 0; side < 2; side++) {
      const first = side * count
      for (let at = first + 1; at < first + count; at++) if (state.downhill[at - 1] === at) mudOf[at] = Math.max(mudOf[at]!, mudOf[at - 1]! * MUD_CARRIED)
      for (let at = first + count - 2; at >= first; at--) if (state.downhill[at + 1] === at) mudOf[at] = Math.max(mudOf[at]!, mudOf[at + 1]! * MUD_CARRIED)
    }
  }

  return {
    root,
    flow: { film: flowFilm, sheet: flowSheet },
    animate(seconds, rainMmPerHour = 0, daylight = 1) {
      uniforms.uClock.value = seconds
      uniforms.uRain.value = rainMmPerHour
      const day = Math.max(0, Math.min(1, daylight))
      uniforms.uLight.value = 0.15 + 0.85 * day
      uniforms.uSky.value.setRGB(SKY_NIGHT[0] + (SKY_DAY[0] - SKY_NIGHT[0]) * day, SKY_NIGHT[1] + (SKY_DAY[1] - SKY_NIGHT[1]) * day, SKY_NIGHT[2] + (SKY_DAY[2] - SKY_NIGHT[2]) * day)
    },
    update(wetness) {
      paving.opacity = 0.28 * Math.max(0, Math.min(1, wetness))
      bedOver.fill(0)
      state.beds.forEach((_bed, index) => {
        const capacity = state.soilCapacity[index]!
        const soaked = capacity > 0 ? Math.min(1, state.soil[index]! / capacity) : 0
        ;(mud[index]!.material as THREE_NS.MeshStandardMaterial).opacity = 0.75 * soaked
        if (soaked > 0.98) for (const at of state.cellsOfBed(index)) bedOver[at] = 1
      })
      let sheetChanged = false
      for (let side = 0; side < 2; side++) {
        const [z0, z1] = params.sidewalkZ[side]!
        for (let cell = 0; cell < count; cell++) {
          const index = side * count + cell
          const litres = state.gutter[index]!
          // the water's section is a triangle against the kerb: area = width² · fall / 2
          const area = litres < DRY ? 0 : litres / (LITRES_PER_CUBIC_METRE * state.cell)
          width[index] = Math.min(MAX_WIDTH, Math.sqrt((2 * area) / GUTTER_FALL))
          depth[index] = Math.min(MAX_DEPTH, width[index]! * GUTTER_FALL)
          const muddy = bedOver[index] === 1 && state.sheet[index]! > 0.01 ? 1 : 0
          mudOf[index] = muddy
          // foam where the flow gathers (more water than the cell upstream), and where a downspout lands
          const upstream = index > side * count && state.downhill[index - 1] === index ? state.gutter[index - 1]! : index < side * count + count - 1 && state.downhill[index + 1] === index ? state.gutter[index + 1]! : litres
          foam[index] = litres < DRY ? 0 : Math.min(1, Math.max(0, (litres - upstream) / Math.max(0.2, litres)) * 3)
          const wet = state.sheet[index]!
          if (Math.abs(wet - lastSheet[index]!) > 0.01 * Math.max(0.5, wet) || sheetMud[index] !== muddy) {
            lastSheet[index] = wet
            sheetMud[index] = muddy
            place(index, cellX(cell), (z0 + z1) / 2, wet < 0.02 ? 0 : z1 - z0, wet < 0.02 ? 0 : SHEET)
            sheetChanged = true
          }
        }
      }
      // the grate's own cell keeps little (the grate takes it): draw there the water arriving from the cells that run into it, spread across the grate
      inletCell.forEach((at, index) => {
        const first = Math.floor(at / count) * count
        let arriving = state.gutter[at]! + state.pond[index]!
        if (at > first && state.downhill[at - 1] === at) arriving += state.gutter[at - 1]!
        if (at < first + count - 1 && state.downhill[at + 1] === at) arriving += state.gutter[at + 1]!
        intoInlet[index] = arriving > 0.05 ? Math.min(1, 0.35 + arriving * 0.15) : 0
        if (arriving > DRY) {
          width[at] = Math.max(width[at]!, GRATE_REACH)
          depth[at] = Math.max(depth[at]!, Math.min(MAX_DEPTH, Math.sqrt((2 * arriving) / (LITRES_PER_CUBIC_METRE * state.cell * GUTTER_FALL)) * GUTTER_FALL))
          foam[at] = 1
        }
      })
      carryMud()
      spoutCell.forEach((at, index) => {
        fromSpout[index] = state.gutter[at]! > 0.05 ? Math.min(1, 0.4 + state.gutter[at]! * 0.2) : 0
        if (fromSpout[index]! > 0) foam[at] = Math.max(foam[at]!, 0.8)
      })
      stream.write(width, depth, mudOf, foam)
      cascade.write(intoInlet, fromSpout)
      if (sheetChanged) {
        sheet.instanceMatrix.needsUpdate = true
        sheetMudAttribute.needsUpdate = true
      }
      puddles.forEach((puddle, index) => {
        const area = Math.min(POND_AREA * 3, state.pond[index]! / (LITRES_PER_CUBIC_METRE * PUDDLE_DEPTH))
        puddle.visible = area > 0.02
        const radius = Math.sqrt(area / Math.PI)
        puddle.scale.set(Math.max(radius, 1e-4), PUDDLE_DEPTH, Math.max(radius, 1e-4))
      })
    },
    dispose() {
      sheet.dispose()
      for (const geometry of geometries) geometry.dispose()
      for (const made of materials) made.dispose()
      root.removeFromParent()
    },
  }
}
