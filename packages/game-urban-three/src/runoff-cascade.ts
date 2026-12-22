import type * as THREE_NS from 'three'

type Three = typeof THREE_NS

/** Particles at each grate: foam carried in along the gutter that drops between the bars, and drops thrown up off the lip. */
const INFLOW = 36
const LIP = 18
/** Drops a downspout throws where it lands on the sidewalk. */
const SPOUT = 16

export type CascadeParams = {
  /** Each grate: its middle (x, z), the height of the road it lies in (`y`, default 0) and the ends of the gutter the water arrives from (-1 from smaller x, +1 from larger, both, or none). */
  readonly inlets: readonly { readonly x: number; readonly y?: number; readonly z: number; readonly from: readonly (-1 | 1)[] }[]
  readonly downspouts: readonly (readonly [number, number])[]
}

export type Cascade = {
  readonly points: THREE_NS.Points
  readonly material: THREE_NS.ShaderMaterial
  readonly geometry: THREE_NS.BufferGeometry
  /** How much water each grate takes and each downspout throws, 0..1: written into the particles of each, nothing allocated. */
  write(inlets: Float32Array, spouts: Float32Array): void
}

const VERTEX = `
attribute vec4 aSeed;
attribute float aAmount;
uniform float uClock;
uniform float uLight;
varying float vAlpha;
varying float vFoam;
void main() {
  vec3 p = position;
  float kind = aSeed.w;
  float size;
  if (kind < 0.5) {
    // foam riding the stream into the grate: in along the gutter, then down through the bars
    float life = fract(uClock * (0.9 + 0.5 * aSeed.y) + aSeed.z * 13.0);
    float run = 1.0 - life;
    p.x += aSeed.x * (0.15 + 0.75 * run * run);
    p.z += (aSeed.y - 0.5) * 0.3;
    p.y = 0.02 - 0.25 * max(0.0, life - 0.75);
    size = 0.014 + 0.012 * aSeed.y;
    vAlpha = aAmount * smoothstep(0.0, 0.15, life) * (1.0 - smoothstep(0.85, 1.0, life));
    vFoam = 1.0;
  } else {
    // a drop thrown up where the water falls (the lip of a grate, the foot of a downspout)
    float life = fract(uClock * (1.8 + aSeed.y) + aSeed.z * 17.0);
    float angle = aSeed.x * 6.2832;
    float reach = (kind < 1.5 ? 0.18 : 0.3) * (0.4 + 0.6 * aSeed.y);
    float tt = life * 0.32;
    p.x += cos(angle) * reach * life;
    p.z += sin(angle) * reach * life;
    p.y = 0.01 + (1.1 + 0.9 * aSeed.y) * tt - 4.9 * tt * tt;
    size = 0.006 + 0.006 * aSeed.y;
    vAlpha = aAmount * (1.0 - life) * step(0.0, p.y);
    vFoam = 0.0;
  }
  vec4 view = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * view;
  gl_PointSize = aAmount > 0.0 ? 700.0 * size / max(0.1, -view.z) : 0.0;
}`

const FRAGMENT = `
uniform float uLight;
varying float vAlpha;
varying float vFoam;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float r = length(c);
  if (r > 0.5) discard;
  float soft = 1.0 - smoothstep(0.2, 0.5, r);
  gl_FragColor = vec4(mix(vec3(0.78, 0.86, 0.92), vec3(0.95, 0.96, 0.97), vFoam) * uLight, vAlpha * soft * mix(0.7, 0.85, vFoam));
}`

/** The water pouring into each grate and splashing at each downspout, as one cloud of points moved on the GPU by the shared clock. */
/** `light`: how lit the drops are, 0..1 (the daylight; at night only what the lamps give, so they stay dim). */
export function createCascade(THREE: Three, params: CascadeParams, clock: { value: number }, light: { value: number }): Cascade {
  const total = params.inlets.reduce((sum, inlet) => sum + (inlet.from.length > 0 ? INFLOW : 0) + LIP, 0) + params.downspouts.length * SPOUT
  const position = new Float32Array(total * 3)
  const seed = new Float32Array(total * 4)
  const amount = new Float32Array(total)
  const owner = new Int32Array(total)
  let at = 0
  let seedValue = 1
  // a fixed sequence (no Math.random) so the same street throws the same drops
  const next = (): number => {
    seedValue = (seedValue * 16807) % 2147483647
    return (seedValue - 1) / 2147483646
  }
  const add = (x: number, z: number, kind: number, along: number, index: number, y = 0): void => {
    position.set([x, y, z], at * 3)
    seed.set([along, next(), next(), kind], at * 4)
    owner[at] = index
    at++
  }
  params.inlets.forEach((inlet, index) => {
    if (inlet.from.length > 0) for (let n = 0; n < INFLOW; n++) add(inlet.x, inlet.z, 0, inlet.from[n % inlet.from.length]!, index, inlet.y)
    for (let n = 0; n < LIP; n++) add(inlet.x, inlet.z, 1, next(), index, inlet.y)
  })
  const spoutBase = params.inlets.length
  params.downspouts.forEach(([x, z], index) => {
    for (let n = 0; n < SPOUT; n++) add(x, z, 2, next(), spoutBase + index)
  })
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3))
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4))
  const amountAttribute = new THREE.BufferAttribute(amount, 1)
  amountAttribute.setUsage(THREE.DynamicDrawUsage)
  geometry.setAttribute('aAmount', amountAttribute)
  const material = new THREE.ShaderMaterial({ uniforms: { uClock: clock, uLight: light }, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false })
  const points = new THREE.Points(geometry, material)
  points.name = 'street:runoff-cascade'
  points.frustumCulled = false
  points.renderOrder = 3
  return {
    points,
    material,
    geometry,
    write(inlets, spouts) {
      for (let n = 0; n < total; n++) {
        const index = owner[n]!
        amount[n] = index < spoutBase ? inlets[index]! : spouts[index - spoutBase]!
      }
      amountAttribute.needsUpdate = true
    },
  }
}
