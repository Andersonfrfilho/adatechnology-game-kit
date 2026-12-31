import type { BluntWound } from '@adatechnology/game-characters'
import type { WarmUpProbesSource } from '@adatechnology/game-contracts'

import type { THREE_NS, Three } from '../three'
import type { MannequinShotHit, RestPiece, SkinAnchor } from './shot-ray'

/**
 * Wounds drawn by the shader on the mannequin's skin, bullet holes and the marks of blunt blows (a bruise, the skin split over bone): no geometry is cut. A hole lives in the body's rest frame (`SkinAnchor.restPosition`), every skin vertex carries its
 * as-built position and normal in that frame, so the hole sticks to the skin in any pose and is continuous over the seams between pieces. Nothing is added to the body (no attribute,
 * no patched material) until the first hole; the programs of the patched materials are linked before it, by the host's warm-up (`warmUpProbes`). The materials of a mannequin are its own (`createKit` per body), so a hole never shows on another body.
 */
export type BulletHole = {
  readonly anchor: SkinAnchor
  /** Bullet diameter, metres (9 mm is 0.00901). */
  readonly calibre: number
  readonly kind: 'entry' | 'exit'
  /** Radius of the hole, metres; left out, from the calibre alone. */
  readonly radius?: number
}

export type MannequinBulletHoles = {
  /** At most `MAX_BULLET_HOLES` at once: the next one takes the oldest's place. False for an anchor of another body. */
  add(hole: BulletHole): boolean
  /** The entry and, when the round went through, the exit of one `MannequinShot.ray` hit. */
  addShot(shot: { readonly hit: MannequinShotHit; readonly calibre: number; /** The radii of the two holes, metres (`bulletWoundOf`); `exit` null: the bullet stayed in the body. Left out, both from the calibre alone. */ readonly wound?: { readonly entry: number; readonly exit: number | null } }): void
  /** The marks of one blunt blow (`bluntWoundOf`) at an anchor of the skin: a bruise, red at once and purple in `BRUISES_IN` seconds, and the split over bone, which bleeds as a hole does. They share the places of the holes. */
  addBlow(blow: { readonly anchor: SkinAnchor; readonly wound: BluntWound }): void
  /** Blood that soaks the cloth or wets the skin round a wound that goes on bleeding, out to `radius` metres in `SOAKS_IN` seconds. It shares the places of the holes. */
  addSoak(soak: { readonly anchor: SkinAnchor; readonly radius: number }): void
  readonly count: number
  clear(): void
}

/** A shot that goes through takes two (entry and exit): 32 rounds in one body before the oldest hole gives its place. */
export const MAX_BULLET_HOLES = 64
/** Drawn radius per bullet diameter. Skin stretches and closes back: an entry reads about the calibre across; a handgun exit is torn, about twice as wide (drawing ratios). */
const RADIUS_PER_CALIBRE = { entry: 0.5, exit: 0.9 } as const
/** Round an entry there is only a narrow collar of scraped skin and hardly any smear: where the collar fades from and to, and how far the smear reaches, in radii of the hole. */
export const ENTRY_LOOK = { collarFrom: 1.1, collarTo: 1.5, stainReach: 2 } as const

/**
 * The depth of a bullet hole, no geometry cut: the skin's normal is bent down a funnel `DENT.depth` radii deep that starts `DENT.lip` radii out (the light then falls on one side of
 * the wall and not on the other, seen head on), and the black bottom, `DENT.core` radii across, slides under the near lip when seen at an angle.
 */
export const DENT = { depth: 0.8, floor: 0.35, lip: 1.45, core: 0.6 } as const

/** How far the blood of a wound runs down the skin, metres (entry, exit), and how long it takes to, seconds: a drop that slows as it dries. */
const RUN = { entry: 0.13, exit: 0.24, seconds: 7 } as const
/** The calibre `RUN` was drawn for, metres, and the most a larger hole's run is of it. */
const BLEEDS_AS = 0.009
const MOST_BLOOD = 2
/** A split bleeds down as far as this many times a 9 mm's entry: the scalp and the brow bleed much for their size. */
const SPLIT_BLEEDS = 1.7
/** Seconds a bruise takes from red to purple: hours in a body, CHOSEN short so it is seen. */
const BRUISES_IN = 25
/** `uWoundAxis.w`: what each wound is. */
const KIND = { entry: 0, exit: 1, bruise: 2, split: 3, soak: 4 } as const
/** Seconds blood takes to soak out to its edge. Design value. */
const SOAKS_IN = 5

const VERTEX_DECLARATIONS = `
attribute vec3 woundRest;
attribute vec3 woundNormal;
varying vec3 vWoundRest;
varying vec3 vWoundNormal;
`
const VERTEX_BODY = `
vWoundRest = woundRest;
vWoundNormal = woundNormal;
`
const FRAGMENT_DECLARATIONS = `
uniform vec4 uWoundAt[${MAX_BULLET_HOLES}];
uniform vec4 uWoundAxis[${MAX_BULLET_HOLES}];
uniform float uWoundRun[${MAX_BULLET_HOLES}];
uniform int uWoundCount;
varying vec3 vWoundRest;
varying vec3 vWoundNormal;
// smooth noise around the circle (-1 to 1), periodic so the outline closes on itself
float woundNoise(float angle, float lobes, float seed) {
  float k = (angle / 6.2831853 + 0.5) * lobes;
  float from = fract(sin(mod(floor(k), lobes) * 127.1 + seed * 311.7) * 43758.5453);
  float to = fract(sin(mod(floor(k) + 1.0, lobes) * 127.1 + seed * 311.7) * 43758.5453);
  return mix(from, to, smoothstep(0.0, 1.0, fract(k))) * 2.0 - 1.0;
}
`
/** The colours are linear albedo. A hole is met only where the skin faces the way it did at the hit and lies near its tangent plane: never the far side of a limb, nor the piece beside it. */
const FRAGMENT_COLOR = `
float woundDeep = 0.0;
float woundWet = 0.0;
float woundDent = 0.0;
{
  // the direction to the eye, its part along the skin carried into the rest frame by the screen derivatives (the depth seen into a hole)
  vec3 q0 = dFdx(-vViewPosition);
  vec3 q1 = dFdy(-vViewPosition);
  vec3 r0 = dFdx(vWoundRest);
  vec3 r1 = dFdy(vWoundRest);
  float woundPixel = length(fwidth(vWoundRest));
  vec3 toEye = normalize(vViewPosition);
  float g00 = dot(q0, q0);
  float g01 = dot(q0, q1);
  float g11 = dot(q1, q1);
  float det = g00 * g11 - g01 * g01;
  vec2 along = det > 0.0 ? vec2(g11 * dot(toEye, q0) - g01 * dot(toEye, q1), g00 * dot(toEye, q1) - g01 * dot(toEye, q0)) / det : vec2(0.0);
  vec3 eyeAlong = along.x * r0 + along.y * r1;
  float facing = sqrt(max(1.0 - dot(eyeAlong, eyeAlong), 0.12));
  float stain = 0.0;
  float rim = 0.0;
  float bruise = 0.0;
  float bruiseOld = 0.0;
  float raw = 0.0;
  float collar = 0.0;
  float inside = 0.0;
  float bottom = 0.0;
  float skin = length(vWoundNormal);
  for (int i = 0; i < ${MAX_BULLET_HOLES}; i++) {
    if (i >= uWoundCount) break;
    if (skin == 0.0) break;
    vec3 d = vWoundRest - uWoundAt[i].xyz;
    float radius = uWoundAt[i].w;
    float run = uWoundRun[i];
    float kind = uWoundAxis[i].w;
    float exitSide = kind == 1.0 ? 1.0 : 0.0;
    bool isBruise = kind == 2.0;
    bool isSplit = kind == 3.0;
    bool isEntry = kind == 0.0;
    // the stain of a torn-open wound is not as many times its width as a bullet hole's
    float reach = isEntry ? radius * ${ENTRY_LOOK.stainReach.toFixed(2)} : min(radius * 5.2, 0.034 + radius * 1.3);
    if (isSplit) reach = radius * 1.35;
    if (isBruise) { reach = radius; run = 0.0; }
    if (kind == 4.0) { reach = radius * run; run = 0.0; }
    // most of the skin is far from most holes: left here, before any other work
    float bound = max(reach * 1.6, run * 1.15 + reach);
    if (dot(d, d) > bound * bound) continue;
    vec3 axis = uWoundAxis[i].xyz;
    float turned = dot(vWoundNormal, axis) / skin;
    if (turned < 0.05) continue;
    float out_ = dot(d, axis);
    if (kind == 4.0) {
      // on this part only, never on the one beside it; lower down it goes farther, and its edge follows the threads
      if (reach <= 0.0 || abs(out_) > 0.07) continue;
      vec3 k = vWoundRest * 61.0;
      float uneven = 0.5 * sin(k.x + 1.7 * sin(k.y * 1.3)) + 0.3 * sin(k.y * 2.1 + k.z * 1.9) + 0.2 * sin(k.z * 4.3 - k.x * 3.7);
      float at_ = length(d * vec3(1.0, d.y < 0.0 ? 0.75 : 1.15, 1.0)) / (reach * (0.86 + 0.24 * uneven));
      stain = max(stain, (1.0 - smoothstep(0.72, 1.0, at_)) * smoothstep(0.05, 0.3, turned) * 0.93);
      continue;
    }
    float seed = fract(sin(dot(uWoundAt[i].xyz, vec3(12.9898, 78.233, 37.719))) * 43758.5453) * 6.2831;
    // the blood that runs: down the body's rest frame (the limbs hang in it), a few threads of their own length, each ending in a drop
    if (d.y < 0.0 && abs(out_) < 0.05 && run > 0.0) {
      vec3 level = normalize(cross(axis, vec3(0.0, 1.0, 0.0)) + vec3(1e-5));
      float across = dot(d, level);
      // blood runs in threads, however wide the wound
      float thread = min(radius, isSplit ? 0.0055 : 0.011);
      for (int k = 0; k < 3; k++) {
        float own = fract(sin(seed * 17.3 + float(k) * 5.17) * 9341.7);
        float length_ = run * (k == 0 ? 1.0 : 0.3 + 0.5 * own);
        float down = -d.y / length_;
        if (down > 1.0) continue;
        float at = (float(k) == 0.0 ? 0.0 : (own - 0.5) * thread * 3.4) + 0.0022 * sin(-d.y * 70.0 + seed + float(k) * 2.1) + 0.0012 * sin(-d.y * 191.0 + seed * 2.0);
        float half_ = thread * mix(0.55, 0.34, down) * (0.75 + 0.5 * own) * mix(1.0, 1.35, smoothstep(0.86, 0.95, down)) * sqrt(max(1.0 - smoothstep(0.95, 1.0, down), 0.0));
        stain = max(stain, 1.0 - smoothstep(half_ * 0.6, half_ + woundPixel, abs(across - at)));
      }
    }
    if (turned < 0.3 || abs(out_) > reach * 0.6 + 0.004) continue;
    vec3 t = d - axis * out_;
    float far = length(t);
    if (far > reach * 1.6) continue;
    vec3 t1 = normalize(cross(axis, abs(axis.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
    vec3 t2 = cross(axis, t1);
    if (isBruise) {
      // blotches under the skin: an uneven outline, darker in patches, never a hard edge
      float b = atan(dot(t, t2), dot(t, t1));
      float edge_ = radius * (1.0 + 0.22 * woundNoise(b, 5.0, seed) + 0.1 * woundNoise(b, 11.0, seed + 2.3));
      vec2 s = vec2(dot(t, t1), dot(t, t2));
      float patches = 0.5 + 0.2 * sin(dot(s, vec2(97.0, 41.0)) + seed) + 0.17 * sin(dot(s, vec2(-63.0, 149.0)) + seed * 2.3) + 0.13 * sin(dot(s, vec2(211.0, -167.0)) + seed * 3.1);
      float in_ = (1.0 - smoothstep(edge_ * 0.25, edge_, far)) * (0.6 + 0.4 * patches) * smoothstep(0.3, 0.6, turned);
      if (in_ > bruise) { bruise = in_; bruiseOld = uWoundRun[i]; }
      continue;
    }
    if (isSplit) {
      // a tear, not a round hole: its own way over the skin, a seventh as wide as it is long
      float lie = (fract(seed * 3.7) - 0.5) * 0.7;
      vec3 l1 = t1 * cos(lie) + t2 * sin(lie);
      vec3 l2 = cross(axis, l1);
      t = l1 * dot(t, l1) + l2 * (dot(t, l2) + 0.0012 * sin(dot(t, l1) * 230.0 + seed) + 0.0003 * sin(dot(t, l1) * 1100.0 + seed)) * 7.0;
      t1 = l1;
      t2 = l2;
      far = length(t);
    }
    float a = atan(dot(t, t2), dot(t, t1));
    float jag = mix(0.12 * woundNoise(a, 9.0, seed), 0.38 * woundNoise(a, 5.0, seed) + 0.22 * woundNoise(a, 13.0, seed + 1.7), exitSide);
    float edge = radius * (1.0 + jag);
    float blot = reach * (0.8 + 0.45 * woundNoise(a, 7.0, seed + 3.1) + 0.3 * woundNoise(a, 17.0, seed + 5.3));
    // round the limb it fades before it would be cut
    float seen = smoothstep(0.3, 0.55, turned) * (1.0 - smoothstep(reach * 0.4, reach * 0.6 + 0.004, abs(out_)));
    stain = max(stain, (1.0 - smoothstep(blot * 0.55, blot + woundPixel, far)) * seen);
    rim = max(rim, exitSide * (1.0 - smoothstep(edge * 1.25, edge * 1.7 + woundPixel, far)) * seen);
    collar = max(collar, 1.0 - smoothstep(edge * (isEntry ? ${ENTRY_LOOK.collarFrom.toFixed(2)} : 1.35), edge * (isEntry ? ${ENTRY_LOOK.collarTo.toFixed(2)} : 1.75) + woundPixel, far));
    float hole = 1.0 - smoothstep(edge - woundPixel, edge + woundPixel, far);
    inside = max(inside, hole);
    if (isSplit) raw = max(raw, hole);
    else {
      bottom = max(bottom, hole * (1.0 - smoothstep(${DENT.core.toFixed(2)} - 0.2, ${DENT.core.toFixed(2)} + 0.2, length(t - eyeAlong * (radius * ${DENT.depth.toFixed(2)} / facing)) / edge)));
      woundDent = min(woundDent, -radius * ${DENT.depth.toFixed(2)} * (1.0 - smoothstep(${DENT.floor.toFixed(2)}, ${DENT.lip.toFixed(2)}, far / edge)) * seen);
    }
  }
  // under the skin: the skin's own colour, less of its green and blue, then less of its red
  diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.8, 0.3, 0.27), vec3(0.3, 0.13, 0.27), bruiseOld), bruise * 0.88);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.003, 0.003), stain * 0.96);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.11, 0.022, 0.014), collar * 0.75);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.24, 0.016, 0.012), rim);
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(mix(vec3(0.24, 0.012, 0.01), vec3(0.008, 0.0, 0.0), bottom), vec3(0.17, 0.006, 0.006), raw), inside);
  woundWet = max(stain, rim) * (1.0 - inside);
  woundDeep = inside * mix(0.1 + 0.88 * bottom, 0.3, raw);
}
`
/** The bent normal of `woundDent` (metres under the skin), by its screen derivatives (the bump mapping of three.js). */
const FRAGMENT_NORMAL = `
{
  vec3 sx = dFdx(-vViewPosition);
  vec3 sy = dFdy(-vViewPosition);
  vec3 across = cross(sy, normal);
  vec3 down = cross(normal, sx);
  float area = dot(sx, across);
  vec2 slope = vec2(dFdx(woundDent), dFdy(woundDent));
  if (area != 0.0) normal = normalize(abs(area) * normal - sign(area) * (slope.x * across + slope.y * down));
}
`
const FRAGMENT_ROUGHNESS = `
roughnessFactor = mix(mix(roughnessFactor, 0.28, woundWet), 1.0, woundDeep);
`
const FRAGMENT_LIGHT = `
outgoingLight *= 1.0 - woundDeep;
`

/** `source` with `code` put after (or before) the three.js chunk `chunk`. */
const inject = (source: string, chunk: string, code: string, before = false): string => source.replace(`#include <${chunk}>`, before ? `${code}#include <${chunk}>` : `#include <${chunk}>${code}`)

const createUniforms = (THREE: Three) => ({
  uWoundAt: { value: Array.from({ length: MAX_BULLET_HOLES }, () => new THREE.Vector4()) },
  uWoundAxis: { value: Array.from({ length: MAX_BULLET_HOLES }, () => new THREE.Vector4()) },
  uWoundRun: { value: new Float32Array(MAX_BULLET_HOLES) },
  uWoundCount: { value: 0 },
})

const patch = (THREE: Three, material: THREE_NS.Material, uniforms: ReturnType<typeof createUniforms>): void => {
  // what the material already does is kept and runs first
  const compile = material.onBeforeCompile
  const cacheKey = material.customProgramCacheKey
  const ownKey = cacheKey !== THREE.Material.prototype.customProgramCacheKey
  const compiled = compile.toString()
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer)
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = inject(VERTEX_DECLARATIONS + shader.vertexShader, 'begin_vertex', VERTEX_BODY)
    let fragment = inject(FRAGMENT_DECLARATIONS + shader.fragmentShader, 'color_fragment', FRAGMENT_COLOR)
    fragment = inject(fragment, 'roughnessmap_fragment', FRAGMENT_ROUGHNESS)
    fragment = inject(fragment, 'normal_fragment_maps', FRAGMENT_NORMAL)
    shader.fragmentShader = inject(fragment, 'opaque_fragment', FRAGMENT_LIGHT, true)
  }
  material.customProgramCacheKey = () => `${ownKey ? cacheKey.call(material) : compiled}|bullet-holes`
  material.needsUpdate = true
}

const materialsOf = (mesh: THREE_NS.Mesh): readonly THREE_NS.Material[] => (Array.isArray(mesh.material) ? mesh.material : [mesh.material])

/**
 * The patched programs without a hole: a twin of each skin material, patched like the first hole patches the real one (same program key), on a mesh of the skin's own geometry.
 * The host's warm-up draws them when the body is loaded and keeps a twin per program, so the first shot links nothing. The patch changes no depth or distance program.
 */
const probesOf = (THREE: Three, pieces: readonly RestPiece[]) => {
  const group = new THREE.Group()
  const uniforms = createUniforms(THREE)
  const twins = new Set<THREE_NS.Material>()
  for (const { mesh } of pieces) {
    for (const material of materialsOf(mesh)) {
      if (twins.has(material)) continue
      twins.add(material)
      const twin = material.clone()
      // `clone` leaves the shader hooks behind
      twin.onBeforeCompile = material.onBeforeCompile
      twin.customProgramCacheKey = material.customProgramCacheKey
      patch(THREE, twin, uniforms)
      const probe = new THREE.Mesh(mesh.geometry, twin)
      probe.castShadow = mesh.castShadow
      probe.receiveShadow = mesh.receiveShadow
      group.add(probe)
    }
  }
  // the geometries are the body's own and the materials are the warm-up's to keep or dispose
  return { group, dispose: () => void group.clear() }
}

/** `pieces`: the skin the shot reads, with its as-built vertices (`createMannequinShot`). */
export const createBulletHoles = (THREE: Three, pieces: () => readonly RestPiece[]): MannequinBulletHoles & { readonly warmUpProbes: WarmUpProbesSource } => {
  const uniforms = createUniforms(THREE)
  let next = 0
  const born = new Float64Array(MAX_BULLET_HOLES)
  /** How much farther than a 9 mm hole each one's blood runs. */
  const bleeds = new Float64Array(MAX_BULLET_HOLES)
  /** The runs of blood grow while any of them is younger than `RUN.seconds`; a body whose wounds are old costs one comparison a frame. */
  let runningUntil = 0
  const grow = (): void => {
    const now = performance.now() / 1000
    if (runningUntil === 0) return
    for (let i = 0; i < uniforms.uWoundCount.value; i++) {
      const kind = uniforms.uWoundAxis.value[i]!.w, age = now - born[i]!
      const share = Math.min(1, Math.max(0, age / RUN.seconds))
      // of a bruise it is how far it has darkened
      uniforms.uWoundRun.value[i] = kind === KIND.bruise ? Math.min(1, Math.max(0, age / BRUISES_IN)) : kind === KIND.soak ? 0.3 + 0.7 * Math.sqrt(Math.min(1, Math.max(0, age / SOAKS_IN))) : (kind === KIND.exit ? RUN.exit : RUN.entry) * bleeds[i]! * (1 - (1 - share) ** 3)
    }
    if (now > runningUntil) runningUntil = 0
  }
  let ids: Set<string> | null = null

  /** The first hole: the rest attributes on every piece of skin and the patch on every material they are drawn with. */
  const prepare = (): Set<string> => {
    const materials = new Set<THREE_NS.Material>()
    const found = new Set<string>()
    for (const { id, mesh, positions, matrix } of pieces()) {
      found.add(id)
      const rest = new THREE.BufferGeometry()
      rest.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(positions), 3))
      rest.setIndex(mesh.geometry.index)
      rest.computeVertexNormals()
      rest.applyMatrix4(matrix)
      mesh.geometry.setAttribute('woundRest', rest.getAttribute('position'))
      mesh.geometry.setAttribute('woundNormal', rest.getAttribute('normal'))
      for (const material of materialsOf(mesh)) materials.add(material)
      const before = mesh.onBeforeRender
      mesh.onBeforeRender = function (...args) {
        before.apply(this, args)
        grow()
      }
    }
    for (const material of materials) patch(THREE, material, uniforms)
    return found
  }

  const put = (anchor: SkinAnchor, kind: keyof typeof KIND, radius: number, bleed: number, seconds: number): boolean => {
    ids ??= prepare()
    if (!ids.has(anchor.mesh)) return false
    uniforms.uWoundAt.value[next]!.set(...(anchor.restPosition as [number, number, number]), radius)
    bleeds[next] = bleed
    uniforms.uWoundAxis.value[next]!.set(...(anchor.restNormal as [number, number, number]), KIND[kind])
    born[next] = performance.now() / 1000
    runningUntil = Math.max(runningUntil, born[next]! + seconds)
    uniforms.uWoundRun.value[next] = 0
    next = (next + 1) % MAX_BULLET_HOLES
    uniforms.uWoundCount.value = Math.min(MAX_BULLET_HOLES, uniforms.uWoundCount.value + 1)
    return true
  }
  const add = ({ anchor, calibre, kind, radius = calibre * RADIUS_PER_CALIBRE[kind] }: BulletHole): boolean => put(anchor, kind, radius, Math.min(MOST_BLOOD, Math.sqrt(radius / (BLEEDS_AS * RADIUS_PER_CALIBRE[kind]))), RUN.seconds)

  return {
    add,
    addBlow({ anchor, wound }) {
      if (wound.bruise > 0) put(anchor, 'bruise', wound.bruise, 0, BRUISES_IN)
      if (wound.split !== null) put(anchor, 'split', wound.split, SPLIT_BLEEDS, RUN.seconds)
    },
    addSoak: ({ anchor, radius }) => void put(anchor, 'soak', radius, 0, SOAKS_IN),
    // a body already shot draws its patched materials itself
    warmUpProbes: () => (ids ? null : probesOf(THREE, pieces())),
    addShot({ hit, calibre, wound }) {
      add({ anchor: hit.anchor, calibre, kind: 'entry', ...(wound ? { radius: wound.entry } : {}) })
      if (hit.exit && wound?.exit !== null) add({ anchor: hit.exit.anchor, calibre, kind: 'exit', ...(wound ? { radius: wound.exit! } : {}) })
    },
    get count() {
      return uniforms.uWoundCount.value
    },
    clear() {
      next = 0
      runningUntil = 0
      uniforms.uWoundCount.value = 0
    },
  }
}
