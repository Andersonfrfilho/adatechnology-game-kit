import type * as THREE_NS from 'three'

type Three = typeof THREE_NS

/** The gutter's water lies this far over the ground, metres: over the film of wet on the paving (`runoff.ts`) and clear of it by more than 2 mm. */
const STREAM_LIFT = 0.0045

/** Value noise for the water shaders: a hash and its smoothed lattice, both cheap (no texture). */
export const WATER_NOISE_GLSL = `
float rnHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float rnNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(rnHash(i), rnHash(i + vec2(1.0, 0.0)), u.x), mix(rnHash(i + vec2(0.0, 1.0)), rnHash(i + vec2(1.0, 1.0)), u.x), u.y);
}`

/** Rows along each gutter per metre: the border's noise needs them finer than its waves. */
const ROWS_PER_METRE = 8
/** Where the vertices of a row sit across the water, from the kerb (0) to the edge on the road (1): the edge rounds off over the last fifth. */
const ACROSS = [0, 0.3, 0.6, 0.8, 0.92, 1] as const
/** How far along the gutter the water dips into an inlet's grate, metres either side of its middle. */
const GRATE_HALF = 0.4

export type StreamParams = {
  readonly x0: number
  readonly cell: number
  readonly count: number
  /** z of the kerb's face on each side: the water hugs it and spreads toward the road. */
  readonly kerbZ: readonly [number, number]
  /** Direction of the water along x in each gutter cell (`side * count + cell`), as `drawRunoff` writes it. */
  readonly flow: Float32Array
  /** Grates (x, and the gutter cell they take), to dip the water into them and speed it up there. */
  readonly inlets: readonly { readonly x: number; readonly at: number }[]
}

export type Stream = {
  readonly mesh: THREE_NS.Mesh
  readonly material: THREE_NS.MeshStandardMaterial
  readonly geometry: THREE_NS.BufferGeometry
  /** Writes the water per gutter cell (width and depth in metres, mud and foam 0..1) into the rows, interpolated between cells. Allocates nothing. */
  write(width: Float32Array, depth: Float32Array, mud: Float32Array, foam: Float32Array): void
}

const VERTEX_COMMON = `#include <common>
attribute vec3 aFrame;
attribute vec4 aWater;
attribute float aInlet;
uniform float uClock;
varying vec4 vWater;
varying vec3 vFrame;
varying float vInlet;
varying vec2 vQ;
${WATER_NOISE_GLSL}`

// the border wanders along the gutter (two scales, slowly in time), the edge rounds down to the road, and at a grate the water pours under the bars
const VERTEX_BEGIN = `#include <begin_vertex>
float rnWander = 1.0 + 0.45 * (rnNoise(vec2(position.x * 2.1, uClock * 0.3)) - 0.5) + 0.25 * (rnNoise(vec2(position.x * 6.7 + 11.0, uClock * 0.8)) - 0.5);
float rnAcrossM = aWater.x * aFrame.x * mix(1.0, rnWander, aFrame.x);
transformed.z += aFrame.y * rnAcrossM;
float rnRound = smoothstep(1.0, 0.75, aFrame.x);
transformed.y = ${STREAM_LIFT} + aWater.y * 0.3 * rnRound - 0.06 * aInlet * smoothstep(0.06, 0.14, rnAcrossM);
vWater = aWater;
vFrame = aFrame;
vInlet = aInlet;
float rnSign = aFrame.z == 0.0 ? 1.0 : aFrame.z;
vQ = vec2(position.x * rnSign, rnAcrossM);`

const FRAGMENT_COMMON = `#include <common>
uniform float uClock;
uniform float uSpeed;
uniform float uRain;
uniform vec3 uSky;
varying vec4 vWater;
varying vec3 vFrame;
varying float vInlet;
varying vec2 vQ;
${WATER_NOISE_GLSL}
// a V behind each stone or bump of the gutter: two arms opening downstream, their ridges running with the water
float rnWake(vec2 q, float t, float width) {
  float k = floor(q.x / 0.7);
  float d = q.x - k * 0.7;
  float stone = (0.15 + 0.6 * rnHash(vec2(k, 3.1))) * width;
  float arm = abs(abs(q.y - stone) - d * 0.55);
  return step(0.4, rnHash(vec2(k, 9.7))) * exp(-arm * 70.0) * exp(-d * 3.5) * (0.55 + 0.45 * sin(d * 60.0 - t * 60.0));
}
// a drop of rain landing: a ring that opens and fades, one per cell of a 0.2 m grid at a time, as many cells as the rain is heavy
float rnRing(vec2 q, float clock, float rain) {
  vec2 g = q / 0.2;
  vec2 c = floor(g);
  float h = rnHash(c);
  float phase = clock * 1.7 + h * 7.0;
  float cycle = floor(phase);
  float life = fract(phase);
  vec2 centre = 0.25 + 0.5 * vec2(rnHash(c + cycle * 1.31), rnHash(c + cycle * 2.77 + 5.0));
  float r = length(g - centre) * 0.2;
  float on = step(rnHash(c + cycle * 0.73 + 2.0), clamp(rain / 50.0, 0.0, 0.8));
  return on * (1.0 - life) * exp(-pow((r - life * 0.07) / 0.005, 2.0));
}
// the surface: two layers of ripples carried downstream at different speeds and scales, the wakes and the rings
float rnSurface(vec2 q, float t, float width, float clock, float rain) {
  float a = rnNoise(vec2((q.x - t) * 4.0, q.y * 13.0));
  float b = rnNoise(vec2((q.x - t * 1.7) * 11.0, q.y * 27.0 + 7.0));
  return 0.55 * a + 0.3 * b + 0.6 * rnWake(q, t, width) + 0.5 * rnRing(q, clock, rain);
}`

const FRAGMENT_COLOR = `#include <color_fragment>
float rnFlowing = abs(vFrame.z);
float rnT = uClock * uSpeed * rnFlowing * (0.7 + 0.6 * clamp(vWater.y / 0.02, 0.0, 1.0)) * (1.0 + 1.5 * vInlet);
float rnW = max(vWater.x, 0.01);
float rnH0 = rnSurface(vQ, rnT, rnW, uClock, uRain);
float rnHa = rnSurface(vQ + vec2(0.006, 0.0), rnT, rnW, uClock, uRain);
float rnHc = rnSurface(vQ + vec2(0.0, 0.006), rnT, rnW, uClock, uRain);
float rnSlope = 2.4;
float rnSignX = vFrame.z == 0.0 ? 1.0 : vFrame.z;
vec3 rnN = normalize(vec3(-(rnHa - rnH0) / 0.006 * 0.012 * rnSlope * rnSignX, 1.0, -(rnHc - rnH0) / 0.006 * 0.012 * rnSlope * vFrame.y));
// deeper by the kerb (the gutter's section is a triangle), clear and thin at the edge, brown where a bed ran over
float rnDeep = clamp(vWater.y / 0.025, 0.0, 1.0) * smoothstep(1.0, 0.1, vFrame.x);
vec3 rnWater = mix(vec3(0.12, 0.13, 0.14), vec3(0.07, 0.075, 0.07), rnDeep);
rnWater = mix(rnWater, vec3(0.33, 0.23, 0.13), vWater.z * 0.85);
// foam: streaks drawn out along the flow where it speeds up, at a joint, at a downspout and over the grate, and the crests of the wakes
float rnStreak = rnNoise(vec2((vQ.x - rnT * 1.1) * 2.4, vQ.y * 36.0));
float rnFoamAmount = clamp(vWater.w + vInlet, 0.0, 1.0);
float rnFoam = smoothstep(0.78 - 0.4 * rnFoamAmount, 0.97, rnStreak) * (0.2 + 0.8 * rnFoamAmount);
rnFoam = clamp(rnFoam + 0.7 * rnWake(vQ, rnT, rnW) * (0.4 + rnFoamAmount) + 0.6 * rnRing(vQ, uClock, uRain), 0.0, 1.0);
diffuseColor.rgb = mix(rnWater, vec3(0.92, 0.94, 0.95), rnFoam);
float rnBorder = 1.0 - smoothstep(0.8 + 0.15 * rnNoise(vQ * vec2(14.0, 60.0)), 1.0, vFrame.x);
// the road below shows through the thin water and wobbles with its ripples
float rnWobble = 0.85 + 6.0 * (rnN.x * rnN.x + rnN.z * rnN.z);
diffuseColor.a = clamp((mix(0.6, 0.88, rnDeep) * rnWobble + 0.5 * rnFoam), 0.0, 0.95) * rnBorder * step(0.008, vWater.x);`

const FRAGMENT_NORMAL = `#include <normal_fragment_maps>
normal = normalize((viewMatrix * vec4(rnN, 0.0)).xyz);`

// rough where the ripples are steep, so the sun spreads into glints along them instead of one white disc, and a lamp's highlight stretches along the flow
const FRAGMENT_ROUGHNESS = `#include <roughnessmap_fragment>
roughnessFactor = mix(clamp(0.14 + 1.4 * length(rnN.xz), 0.14, 0.4), 0.7, rnFoam);`

// the sky on the water: more of it at a grazing look (Fresnel), less where it foams; at night `uSky` is near black and the lamps' highlights are what shows
const FRAGMENT_EMISSIVE = `#include <emissivemap_fragment>
float rnFresnel = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 4.0);
// the crests of the ripples catch the sky as they run: the moving light streaks are what reads as flowing water from a standing height
totalEmissiveRadiance += uSky * (0.1 + 1.6 * rnFresnel + 0.9 * smoothstep(0.55, 0.85, rnH0)) * (1.0 - rnFoam);
// the edge on the road catches the light as it wanders: a bright line broken and carried along by the flow
float rnEdge = smoothstep(0.7, 0.9, vFrame.x) * (1.0 - smoothstep(0.93, 1.0, vFrame.x)) * smoothstep(0.45, 0.8, rnNoise(vec2((vQ.x - rnT) * 6.0, 3.0)));
totalEmissiveRadiance += uSky * 2.2 * rnEdge;
diffuseColor.a = max(diffuseColor.a, rnFresnel * 0.6 * rnBorder * step(0.008, vWater.x));`

/**
 * The water in both gutters as one mesh: rows across the stream every 12.5 cm, from the kerb's face to an edge that wanders, as wide and deep as the water the cell carries (`write`).
 * The shader carries two layers of ripples downstream, the V wakes of the gutter's grit, foam where the flow speeds up or pours into a grate, the rings of the rain, and the sky by Fresnel.
 */
export function createStream(THREE: Three, params: StreamParams, uniforms: { readonly uClock: { value: number }; readonly uSpeed: { value: number }; readonly uRain: { value: number }; readonly uSky: { value: THREE_NS.Color } }): Stream {
  const { x0, cell, count } = params
  const rows = Math.max(2, Math.round(count * cell * ROWS_PER_METRE) + 1)
  const across = ACROSS.length
  const vertices = 2 * rows * across
  const position = new Float32Array(vertices * 3)
  const frame = new Float32Array(vertices * 3)
  const inletNear = new Float32Array(vertices)
  const water = new Float32Array(vertices * 4)
  const rowCell = new Float32Array(rows)
  const index: number[] = []
  const span = count * cell
  for (let side = 0; side < 2; side++) {
    const towardRoad = side === 0 ? 1 : -1
    for (let row = 0; row < rows; row++) {
      const x = x0 + (row / (rows - 1)) * span
      const at = side * count + Math.min(count - 1, Math.floor((x - x0) / cell))
      const grate = params.inlets.find((inlet) => inlet.at === at || Math.abs(inlet.x - x) < GRATE_HALF)
      const sameSide = grate && Math.floor(grate.at / count) === side ? grate : undefined
      // in a grate's own cell the water comes from both ends: it runs toward the grate's middle
      const direction = params.flow[at * 2]! !== 0 ? params.flow[at * 2]! : sameSide ? Math.sign(sameSide.x - x) : 0
      const dip = sameSide ? Math.max(0, 1 - Math.abs(sameSide.x - x) / GRATE_HALF) : 0
      if (side === 0) rowCell[row] = (x - x0) / cell - 0.5
      for (let k = 0; k < across; k++) {
        const vertex = (side * rows + row) * across + k
        position.set([x, 0, params.kerbZ[side]! + towardRoad * 0.004], vertex * 3)
        frame.set([ACROSS[k]!, towardRoad, direction], vertex * 3)
        inletNear[vertex] = dip
      }
      if (row === 0) continue
      for (let k = 0; k < across - 1; k++) {
        const a = (side * rows + row - 1) * across + k
        const b = a + across
        // both sides face up: side 1 runs toward smaller z, so its winding flips
        if (side === 0) index.push(a, a + 1, b, a + 1, b + 1, b)
        else index.push(a, b, a + 1, a + 1, b, b + 1)
      }
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3))
  geometry.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(vertices * 3).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
  geometry.setAttribute('aFrame', new THREE.BufferAttribute(frame, 3))
  geometry.setAttribute('aInlet', new THREE.BufferAttribute(inletNear, 1))
  const waterAttribute = new THREE.BufferAttribute(water, 4)
  waterAttribute.setUsage(THREE.DynamicDrawUsage)
  geometry.setAttribute('aWater', waterAttribute)
  geometry.setIndex(index)
  const material = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, roughness: 0.05, metalness: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader.replace('#include <common>', VERTEX_COMMON).replace('#include <begin_vertex>', VERTEX_BEGIN)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', FRAGMENT_COMMON)
      .replace('#include <color_fragment>', FRAGMENT_COLOR)
      .replace('#include <roughnessmap_fragment>', FRAGMENT_ROUGHNESS)
      .replace('#include <normal_fragment_maps>', FRAGMENT_NORMAL)
      .replace('#include <emissivemap_fragment>', FRAGMENT_EMISSIVE)
  }
  material.customProgramCacheKey = () => 'urban-runoff-stream'
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = 'street:runoff-stream'
  mesh.frustumCulled = false
  mesh.renderOrder = 2
  const sample = (values: Float32Array, side: number, at: number): number => values[side * count + Math.max(0, Math.min(count - 1, at))]!
  return {
    mesh,
    material,
    geometry,
    write(width, depth, mud, foam) {
      for (let side = 0; side < 2; side++) {
        for (let row = 0; row < rows; row++) {
          const u = rowCell[row]!
          const low = Math.floor(u)
          const t = u - low
          const lerp = (values: Float32Array): number => sample(values, side, low) * (1 - t) + sample(values, side, low + 1) * t
          const w = lerp(width)
          const d = lerp(depth)
          const m = lerp(mud)
          const f = lerp(foam)
          for (let k = 0; k < across; k++) {
            const at = ((side * rows + row) * across + k) * 4
            water[at] = w
            water[at + 1] = d
            water[at + 2] = m
            water[at + 3] = f
          }
        }
      }
      waterAttribute.needsUpdate = true
    },
  }
}
