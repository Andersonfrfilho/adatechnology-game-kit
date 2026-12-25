import type * as THREE_NS from 'three'

import type { WarmUpProbes, WarmUpProbesSource } from '@adatechnology/game-contracts'
import { markShared, tubeOf, type TubeCrater, type TubeData } from '@adatechnology/game-shapes-three'

/**
 * The damage mask of a tube (a spun concrete pole, game-shapes-three `tubeGeometry`): what a round does to its wall drawn by the material, not by building the tube again.
 * The mask is the list of the rounds' craters itself (entry cones, exit scabs, the tunnels they crushed, as `TubeCrater` and the tube's kernel have them; and the coats
 * that came off, `spall`: colour and relief only), a few texels each in a small float texture (`MASK_CRATERS` at most, the nearest two fused past it, `fuse`). The
 * fragment shader works out how deep each face is sunk where it draws, crater by crater, as the CPU does (`sunkAt`): the edge is as sharp at a metre as at a hundred,
 * whatever the tube's size. Where the two faces' craters add up to the wall (`MASK_OPEN`, the kernel's own `phiShot`) the wall is open: the material discards there on
 * both faces and in the shadow, a round passes (`openAt`, read by `Visuals.traceMeshes`), and a ring as deep as the wall lines the hole. Elsewhere the face is drawn
 * in the colours of fresh broken concrete, darker as it goes deeper, its normal bent by the slope of the crater.
 *
 * A round costs its crater's `CRATER_TEXELS` texels written and the texture (`MASK_CRATERS · CRATER_TEXELS` RGBA float texels, 3 KiB) uploaded: no face of the tube is
 * read (its shape is `userData.tube`) and no geometry is made. Geometry is made only when the world knocks a block out of the wall (`holeTubeMesh`, the rare path,
 * queued or in a worker as before). Frostbite 2 draws the rounds the same way (Kihl, SIGGRAPH 2010: a destruction mask the shader reads; the mesh changes only when a
 * whole piece goes).
 */

/** The most craters a tube's mask holds: past it the nearest two of a face are fused into one that covers both (`fuse`). Bounds the mask's memory and the shader's loop. */
export const MASK_CRATERS = 64
/** Bands of height the shader splits a pole's craters into (`uTubeMaskBins`): a fragment reads only the craters of its band, `MASK_BAND` at most when they can be spread. */
export const MASK_BINS = 16
export const MASK_BAND = 16
/** Texels (RGBA float) a crater takes in the mask: where it is and how wide; its face, depths and tunnel; whether it is a scab and the phases of its ragged edge. */
export const CRATER_TEXELS = 3
/** The wall is open where the sunk shares of its two faces add up to this (game-shapes `tube.ts`: `phiShot = (out + inn) / wall - 0.98`). */
export const MASK_OPEN = 0.98
/** How much wider than a crater's radius its ragged edge reaches at most (`edgeOf`). */
const EDGE_WANDER = 0.14
/** How far past the measured hole the ring lining it stands (m): its face lies under the wall's faces, never at their edge (CLAUDE.md §13). */
export const RING_RECESS = 0.002
/** Bearings the open hole round a crater is measured on for its ring, the steps it is walked by out to twice its reach, and how fine its edge is found (m). */
const OPEN_BEARINGS = 32
const OPEN_STEPS = 12
const OPEN_FINE = 0.00005
/** How many pairs of craters that open the wall `fuse` tries to prove safe before it gives up (each costs a sampling of the fused disc). */
const FUSE_TRIES = 12
/** Bearings and shares of its reach on which a fused disc is sampled to see it opens nothing the craters did not. */
const FUSE_BEARINGS = 24
const FUSE_SHARES = [0.3, 0.6, 0.9, 1] as const
/** Rings an instanced lining starts with; it doubles when full, up to `MASK_CRATERS` (past it the nearest ring grows to take a new hole). */
const RING_START = 8
/** Sides of the ring lining a hole: drawn round the hole (its flat sides' middles on the circle, `RING_COVER`), never cutting into it. */
export const RING_SIDES = 12
const RING_COVER = 1 / Math.cos(Math.PI / RING_SIDES)

/** A crater on the mask, in the mesh's frame: its bearing round the tube and its height (`y`, the mesh's, not the tube's middle), and as `TubeCrater` has the rest. */
export interface MaskCrater {
  readonly angle: number
  readonly y: number
  readonly radius: number
  readonly depth: number
  readonly face: 1 | -1
  readonly seed: number
  readonly exit: boolean
  readonly caliber?: number
  readonly penetration?: number
  /** A coat off the face (`spall`): drawn in colour and relief, never part of a hole. */
  readonly paint?: boolean
  /** Given to the tube's geometry once a block it lies in was knocked out (`roundsIn`). */
  drawn?: boolean
  /** Made of craters fused (`fused`): its edge is its round disc, never ragged past it. */
  readonly round?: boolean
}

/** The colours a crater shows: fresh broken material at its rim, the shadow of its depth further in (`DestructionRenderer.drawCrater` has the same two). */
export interface MaskLook {
  readonly fresh: number
  readonly deep: number
}

interface MaskUniforms {
  /** The craters (`CRATER_TEXELS` RGBA float texels each, `TubeMask.write`). */
  readonly uTubeMask: { value: THREE_NS.Texture }
  /** The heights (mesh's y) the craters reach between, and the outer radius `a + b·y` of the tube. */
  readonly uTubeMaskWin: { value: THREE_NS.Vector4 }
  /** The craters (their slots, first and one past the last) a fragment in each of the `MASK_BINS` equal bands of the window reads: the craters are kept sorted by height. */
  readonly uTubeMaskBins: { value: THREE_NS.Vector2[] }
  /** How many craters the mask holds and the wall (m). */
  readonly uTubeMaskSize: { value: THREE_NS.Vector2 }
  readonly uTubeMaskFresh: { value: THREE_NS.Color }
  readonly uTubeMaskDeep: { value: THREE_NS.Color }
}

/** three's `main` (the distance shader writes it `void main () {`). */
const MAIN = /void\s+main\s*\(\s*\)\s*\{/
const VERTEX_HEAD = 'varying vec3 vTubeMaskPos;\n'
const TEXELS = MASK_CRATERS * CRATER_TEXELS
// `TubeMask.sinkOf` in GLSL: the same sums on the same float texels, so the drawing opens where a round passes
const FRAGMENT_HEAD = `uniform sampler2D uTubeMask;
uniform vec4 uTubeMaskWin;
uniform vec2 uTubeMaskBins[${MASK_BINS}];
uniform vec2 uTubeMaskSize;
varying vec3 vTubeMaskPos;
vec4 tubeMaskCrater(float texel) {
  return texture2D(uTubeMask, vec2((texel + 0.5) / ${TEXELS.toFixed(1)}, 0.5));
}
vec4 tubeMaskAt() {
  vec4 sunk = vec4(0.0);
  float y = vTubeMaskPos.y;
  if (y < uTubeMaskWin.x || y > uTubeMaskWin.y) return sunk;
  float bearing = atan(vTubeMaskPos.x, vTubeMaskPos.z);
  float outer = uTubeMaskWin.z + uTubeMaskWin.w * y;
  float wall = uTubeMaskSize.y;
  vec2 band = uTubeMaskBins[int(clamp(floor((y - uTubeMaskWin.x) / (uTubeMaskWin.y - uTubeMaskWin.x) * ${MASK_BINS.toFixed(1)}), 0.0, ${(MASK_BINS - 1).toFixed(1)}))];
  for (int i = 0; i < ${MASK_CRATERS}; i++) {
    if (band.x + float(i) >= band.y) break;
    float at = (band.x + float(i)) * ${CRATER_TEXELS.toFixed(1)};
    vec4 where = tubeMaskCrater(at);
    float reach = where.z * (1.0 + where.w);
    float dy = y - where.y;
    if (abs(dy) >= reach) continue;
    vec4 how = tubeMaskCrater(at + 1.0);
    float rf = max(1e-4, outer - (how.x == 1.0 || how.x == 3.0 ? wall : 0.0));
    float ds = (mod(bearing - where.x + 3.14159265, 6.28318531) - 3.14159265) * rf;
    float rho = length(vec2(ds, dy));
    if (rho >= reach) continue;
    vec4 rim = tubeMaskCrater(at + 2.0);
    float phi = rho > 0.0 ? atan(dy, ds) : 0.0;
    float edge = where.z * (1.0 + where.w * (0.5 * sin(3.0 * phi + rim.y) + 0.3 * sin(5.0 * phi + rim.z) + 0.2 * sin(8.0 * phi + rim.w)));
    if (rho >= edge) continue;
    float t = rho / edge;
    float tunnel = how.w / edge;
    float fall = min(1.0, (1.0 - t) / (1.0 - min(tunnel, 0.99)));
    float share = (t <= tunnel ? how.z : min(how.y, how.y * (rim.x > 0.5 ? fall : fall * fall))) / wall;
    if (how.x == 0.0) sunk.r = max(sunk.r, share);
    else if (how.x == 1.0) sunk.g = max(sunk.g, share);
    else if (how.x == 2.0) sunk.b = max(sunk.b, share);
    else sunk.a = max(sunk.a, share);
  }
  return sunk;
}
`
const DISCARD = `  vec4 tubeMask = tubeMaskAt();
  if (tubeMask.r + tubeMask.g >= ${MASK_OPEN.toFixed(2)}) discard;
`
const LOOK_HEAD = `uniform vec3 uTubeMaskFresh;
uniform vec3 uTubeMaskDeep;
`
const COLOUR = `
  float tubeMaskOuter = uTubeMaskWin.z + uTubeMaskWin.w * vTubeMaskPos.y;
  float tubeMaskSink = length(vTubeMaskPos.xz) > tubeMaskOuter - uTubeMaskSize.y * 0.5 ? max(tubeMask.r, tubeMask.b) : max(tubeMask.g, tubeMask.a);
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(uTubeMaskFresh, uTubeMaskDeep, smoothstep(0.08, 0.85, tubeMaskSink)), smoothstep(0.0, 0.035, tubeMaskSink));
`
// the face bent by the slope of the crater (the bump of three's own bumpmap: the sunk height's derivatives on the screen against the surface's)
const NORMAL = `
  {
    float tubeMaskH = -tubeMaskSink * uTubeMaskSize.y;
    vec3 tubeMaskSx = dFdx(-vViewPosition);
    vec3 tubeMaskSy = dFdy(-vViewPosition);
    vec3 tubeMaskR1 = cross(tubeMaskSy, normal);
    vec3 tubeMaskR2 = cross(normal, tubeMaskSx);
    float tubeMaskDet = dot(tubeMaskSx, tubeMaskR1) * faceDirection;
    vec3 tubeMaskGrad = sign(tubeMaskDet) * (dFdx(tubeMaskH) * tubeMaskR1 + dFdy(tubeMaskH) * tubeMaskR2);
    normal = normalize(abs(tubeMaskDet) * normal - tubeMaskGrad);
  }
`

/**
 * `material` made to draw a tube's mask (its own clone: the renderer's `ownMaterial`). One program for every pole of a kind (`customProgramCacheKey`), the mask a uniform
 * of each; `look` adds the colours and the bent normal (the depth and distance materials of the shadow only discard). The uniforms are also the material's `uniforms`,
 * so `discardObject3D` frees the mask's texture with it (it reads the textures there).
 */
const patchMaterial = (material: THREE_NS.Material, uniforms: MaskUniforms, look: boolean): THREE_NS.Material => {
  const baseCompile = material.onBeforeCompile as ((sh: THREE_NS.WebGLProgramParametersWithUniforms, r: THREE_NS.WebGLRenderer) => void) | undefined
  const baseKey = material.customProgramCacheKey?.() ?? ''
  material.onBeforeCompile = (sh, r) => {
    baseCompile?.call(material, sh, r)
    Object.assign(sh.uniforms, uniforms)
    sh.vertexShader = sh.vertexShader
      .replace(MAIN, `${VERTEX_HEAD}void main() {`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTubeMaskPos = transformed;')
    let fragment = sh.fragmentShader.replace(MAIN, `${FRAGMENT_HEAD}${look ? LOOK_HEAD : ''}void main() {\n${DISCARD}`)
    if (look && fragment.includes('#include <color_fragment>')) {
      fragment = fragment.replace('#include <color_fragment>', `#include <color_fragment>${COLOUR}`)
      if (fragment.includes('#include <normal_fragment_maps>') && fragment.includes('vViewPosition')) fragment = fragment.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>${NORMAL}`)
    }
    sh.fragmentShader = fragment
  }
  material.customProgramCacheKey = () => `tubeMask${look ? '' : 'Depth'}|${baseKey}`
  ;(material as unknown as { uniforms: MaskUniforms }).uniforms = uniforms
  return material
}

/** The materials of a pole drawn with a mask: its own (`material`) and those of its shadow, which open where it opens. */
const maskMaterials = (THREE: typeof THREE_NS, material: THREE_NS.Material, uniforms: MaskUniforms): { readonly depth: THREE_NS.MeshDepthMaterial; readonly distance: THREE_NS.MeshDistanceMaterial } => {
  patchMaterial(material, uniforms, true)
  const depth = patchMaterial(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), uniforms, false) as THREE_NS.MeshDepthMaterial
  const distance = patchMaterial(new THREE.MeshDistanceMaterial(), uniforms, false) as THREE_NS.MeshDistanceMaterial
  return { depth, distance }
}

/** A number in [0, 1) fixed by `k`. */
const hash1 = (k: number): number => {
  const x = Math.sin(k * 12.9898 + 78.233) * 43758.5453
  return x - Math.floor(x)
}

/** The angle `a - b` in (-π, π]. */
const turnBetween = (a: number, b: number): number => {
  let d = (a - b) % (2 * Math.PI)
  if (d > Math.PI) d -= 2 * Math.PI
  else if (d <= -Math.PI) d += 2 * Math.PI
  return d
}

/** The phases of a crater's ragged edge (its seed's): the edge lies at its radius wandering by up to `EDGE_WANDER` of it, as three waves round it (`sinkOf`). */
const phasesOf = (seed: number): readonly [number, number, number] => {
  const p = seed * 6151
  return [hash1(p) * 6.283, hash1(p + 1) * 6.283, hash1(p + 2) * 6.283]
}

/** The face a crater sinks as the mask's channel: 0 the outer face, 1 the bore's, 2 and 3 the same faces' coats off (`paint`). */
const channelOf = (c: MaskCrater): number => (c.face === 1 ? 0 : 1) + (c.paint ? 2 : 0)

/** How far past its middle a crater's edge may reach (m). */
const reachOf = (c: MaskCrater): number => c.radius * (1 + wanderOf(c))

/** How far a crater's ragged edge wanders from its radius, as a share of it: `EDGE_WANDER`, none for craters fused into one (`fused`: its disc is round). */
const wanderOf = (c: MaskCrater): number => (c.round ? 0 : EDGE_WANDER)

/**
 * Two craters of a face (its radius `rf`) as one that covers both (`TubeMask.fuse`): its disc, round (`round`), holds theirs, its tunnel holds their tunnels (a hole
 * either opened stays open), as deep as the deeper. Its colours are the first's.
 */
const fused = (a: MaskCrater, b: MaskCrater, rf: number): MaskCrater => {
  const turn = turnBetween(b.angle, a.angle)
  const d = Math.hypot(turn * rf, b.y - a.y)
  // the disc round both (one inside the other: the outer one)
  let k = 0, r = Math.max(a.radius, b.radius)
  if (d + b.radius > a.radius && d + a.radius > b.radius) {
    r = (d + a.radius + b.radius) / 2
    k = d > 0 ? (r - a.radius) / d : 0
  } else if (b.radius > a.radius) k = 1
  const angle = a.angle + turn * k
  const y = a.y + (b.y - a.y) * k
  const da = d * k, db = d * (1 - k)
  const half = Math.max(da + (a.caliber ?? 0) / 2, db + (b.caliber ?? 0) / 2)
  const exit = a.exit && b.exit
  const penetration = Math.max(a.exit ? 0 : (a.penetration ?? 0), b.exit ? 0 : (b.penetration ?? 0))
  return {
    angle: turnBetween(angle, 0), y, radius: r, round: true, depth: Math.max(a.depth, b.depth), face: a.face, seed: a.seed, exit, caliber: 2 * half,
    ...(exit ? {} : { penetration }), ...(a.paint ? { paint: true } : {}), ...(a.drawn && b.drawn ? { drawn: true } : {}),
  }
}

/** Crater `c` into `data` at slot `k`: where it is and its reach; its face, depths and tunnel; whether it is a scab and its edge's phases (as `tubeMaskAt` reads them). */
const packCrater = (c: MaskCrater, wall: number, data: Float32Array, k: number): void => {
  const [p1, p2, p3] = phasesOf(c.seed)
  const deepest = Math.min(wall, c.exit ? c.depth : Math.max(c.depth, c.penetration ?? 0))
  data.set([c.angle, c.y, c.radius, wanderOf(c), channelOf(c), Math.min(wall, c.depth), deepest, (c.caliber ?? 0) / 2, c.exit ? 1 : 0, p1, p2, p3], k * CRATER_TEXELS * 4)
}

/** The ring lining one hole: where it is (bearing, height) and how wide. */
interface Ring {
  angle: number
  y: number
  radius: number
}

/** What the masks of a renderer share: the ring's geometry and its materials by colour (shared on purpose, `markShared`; freed with the renderer). */
export class TubeMaskKit {
  private geometry: THREE_NS.BufferGeometry | null = null
  private readonly materials = new Map<string, THREE_NS.Material>()

  constructor(private readonly THREE: typeof THREE_NS) {}

  ringGeometry(): THREE_NS.BufferGeometry {
    if (!this.geometry) {
      // an open tube a metre long and wide round y, from its foot: placed along the hole's axis from the bore's face out (`TubeMask.placeRing`)
      this.geometry = new this.THREE.CylinderGeometry(1, 1, 1, RING_SIDES, 1, true).translate(0, 0.5, 0)
      markShared(this.geometry)
    }
    return this.geometry
  }

  /** The lining's material in `hex`: seen from inside the hole (its back), lit as the broken concrete round it. */
  ringMaterial(hex: number): THREE_NS.Material {
    const key = hex.toString(16)
    let material = this.materials.get(key)
    if (!material) {
      material = new this.THREE.MeshStandardMaterial({ color: hex, roughness: 1, metalness: 0, side: this.THREE.BackSide })
      markShared(material)
      this.materials.set(key, material)
    }
    return material
  }

  dispose(): void {
    this.geometry?.dispose()
    this.geometry = null
    for (const material of this.materials.values()) material.dispose()
    this.materials.clear()
  }
}

/** The mask of one tube mesh (`Visuals.markTube`): made at the first round on it, freed when the mesh is restored or discarded (`dispose`, CLAUDE.md §8). */
export class TubeMask {
  /** The craters packed for the shader (`write`): `MASK_CRATERS · CRATER_TEXELS` RGBA float texels, whatever the tube's size. */
  readonly data: Float32Array<ArrayBuffer>
  readonly texture: THREE_NS.DataTexture
  /** The craters drawn, `MASK_CRATERS` at most (`fuse`). */
  readonly craters: MaskCrater[] = []
  readonly depth: THREE_NS.MeshDepthMaterial
  readonly distance: THREE_NS.MeshDistanceMaterial
  /** The outer radius at height y of the mesh: `a + b·y`; the wall. */
  private readonly a: number
  private readonly b: number
  private readonly wall: number
  private readonly uniforms: MaskUniforms
  private readonly rings: Ring[] = []
  private ringMesh: THREE_NS.InstancedMesh | null = null
  private readonly scratch: { readonly m: THREE_NS.Matrix4; readonly q: THREE_NS.Quaternion; readonly p: THREE_NS.Vector3; readonly s: THREE_NS.Vector3; readonly up: THREE_NS.Vector3; readonly out: THREE_NS.Vector3 }
  /** How many times the texture was written (once a crater). */
  uploads = 0
  /** How many times two craters were fused into one (`fuse`). */
  fusions = 0
  /** How many craters were left off a full mask because nothing could be fused without opening wall no round opened (`add`). */
  dropped = 0

  constructor(
    private readonly THREE: typeof THREE_NS,
    private readonly mesh: THREE_NS.Mesh,
    tube: TubeData,
    look: MaskLook,
    private readonly kit: TubeMaskKit,
  ) {
    const offset = tube.offset ?? 0
    this.b = (tube.radiusTop - tube.radiusBottom) / tube.height
    this.a = tube.radiusBottom + this.b * (tube.height / 2 - offset)
    this.wall = tube.wall
    this.data = new Float32Array(TEXELS * 4)
    const texture = new THREE.DataTexture(this.data, TEXELS, 1, THREE.RGBAFormat, THREE.FloatType)
    texture.magFilter = THREE.NearestFilter
    texture.minFilter = THREE.NearestFilter
    texture.generateMipmaps = false
    texture.needsUpdate = true
    this.texture = texture
    this.uniforms = {
      uTubeMask: { value: texture },
      // no crater yet: no height is in the window
      uTubeMaskWin: { value: new THREE.Vector4(1, -1, this.a, this.b) },
      uTubeMaskBins: { value: Array.from({ length: MASK_BINS }, () => new THREE.Vector2()) },
      uTubeMaskSize: { value: new THREE.Vector2(0, this.wall) },
      uTubeMaskFresh: { value: new THREE.Color(look.fresh) },
      uTubeMaskDeep: { value: new THREE.Color(look.deep) },
    }
    const shadows = maskMaterials(THREE, mesh.material as THREE_NS.Material, this.uniforms)
    this.depth = shadows.depth
    this.distance = shadows.distance
    mesh.customDepthMaterial = this.depth
    mesh.customDistanceMaterial = this.distance
    this.scratch = { m: new THREE.Matrix4(), q: new THREE.Quaternion(), p: new THREE.Vector3(), s: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0), out: new THREE.Vector3() }
  }

  /** The outer radius of the tube at height `y` (mesh's frame). */
  private outerAt(y: number): number {
    return this.a + this.b * y
  }

  /** The radius of the face `c` sinks, at its height: what an angle round the tube is in metres there (as `tubeMaskAt` measures it). */
  private faceAt(c: MaskCrater): number {
    return Math.max(1e-4, this.outerAt(c.y) - (c.face === 1 ? 0 : this.wall))
  }

  /**
   * A round's crater (or a coat off, `paint`) drawn on the mask, in the mesh's frame: kept in its place by height (`craters` is sorted, the shader reads a band of it),
   * its texels written (craters fused first when the mask is full or a band holds too many), the texture uploaded once, and a ring put in the hole when its middle is
   * open now. Answers whether the wall opened there.
   */
  add(crater: MaskCrater): boolean {
    let at = this.craters.length
    while (at > 0 && this.craters[at - 1]!.y > crater.y) at--
    this.craters.splice(at, 0, crater)
    const grown: MaskCrater[] = []
    let rewrite = false
    while (this.craters.length > MASK_CRATERS || this.crowded()) {
      const made = this.fuse()
      if (!made) {
        // nothing fuses without opening wall no round opened (or a hole shut): the mask is full of holes and the round that does not fit is left off (never a bigger hole)
        if (this.craters.length > MASK_CRATERS) {
          this.craters.splice(this.craters.indexOf(crater), 1)
          this.dropped++
          rewrite = true
          this.writeFrom(0)
          this.sync()
          return false
        }
        break
      }
      grown.push(made)
      rewrite = true
    }
    this.writeFrom(rewrite ? 0 : at)
    this.sync()
    const open = !crater.paint && this.openAtBearing(crater.angle, crater.y)
    if (open) this.lineHole(crater)
    // the crater a fusion made may open the wall wider than the rings: they are measured again round it
    for (const g of grown) if (!g.paint && this.openAtBearing(g.angle, g.y)) this.lineHole(g)
    return open
  }

  /** Whether some band of height holds more craters than the shader should read (`MASK_BAND`). */
  private crowded(): boolean {
    return this.bandsOf().ranges.some(([from, to]) => to - from > MASK_BAND)
  }

  /**
   * The mask full or crowded: two craters of a face become one that covers both (`fused`). Coats off first, nearest first: they never open the wall. Then the craters that
   * open it, only a pair whose fused disc opens no wall the two did not and shuts none they did (`keepsWall`, sampled): two holes of a rifle round 10 cm apart are
   * never one 11 cm hole. Answers the crater made, the list sorted again and all texels written; none when no pair can be fused so.
   */
  private fuse(): MaskCrater | null {
    const list = this.craters
    const pairs: Array<{ i: number; j: number; score: number; paint: boolean }> = []
    for (let i = 0; i < list.length; i++) {
      const a = list[i]!
      const rf = this.faceAt(a)
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j]!
        if (channelOf(a) !== channelOf(b)) continue
        pairs.push({ i, j, score: Math.hypot(turnBetween(b.angle, a.angle) * rf, b.y - a.y), paint: !!a.paint })
      }
    }
    pairs.sort((p, q) => Number(q.paint) - Number(p.paint) || p.score - q.score)
    const before = new Float32Array(list.length * CRATER_TEXELS * 4)
    list.forEach((c, k) => packCrater(c, this.wall, before, k))
    let tries = 0
    for (const { i, j, paint } of pairs) {
      const a = list[i]!
      const grown = fused(a, list[j]!, this.faceAt(a))
      if (!paint) {
        if (tries++ >= FUSE_TRIES) return null
        if (!this.keepsWall(before, i, j, grown)) continue
      }
      list[i] = grown
      list.splice(j, 1)
      list.sort((p, q) => p.y - q.y)
      this.fusions++
      return grown
    }
    return null
  }

  /** Whether `grown` in place of craters `i` and `j` (`before` the packed list) leaves the wall open at the same points of its disc: none newly open, none shut. */
  private keepsWall(before: Float32Array, i: number, j: number, grown: MaskCrater): boolean {
    const n = before.length / (CRATER_TEXELS * 4)
    const after = new Float32Array((n - 1) * CRATER_TEXELS * 4)
    let k = 0
    for (let m = 0; m < n; m++) {
      if (m === j) continue
      if (m === i) packCrater(grown, this.wall, after, k++)
      else {
        after.set(before.subarray(m * CRATER_TEXELS * 4, (m + 1) * CRATER_TEXELS * 4), k * CRATER_TEXELS * 4)
        k++
      }
    }
    const rf = Math.max(1e-4, this.outerAt(grown.y) - this.wall / 2)
    const reach = reachOf(grown)
    const same = (angle: number, y: number): boolean => this.sunkIn(before, 0, n, angle, y) >= MASK_OPEN === this.sunkIn(after, 0, n - 1, angle, y) >= MASK_OPEN
    if (!same(grown.angle, grown.y)) return false
    for (const share of FUSE_SHARES) {
      for (let b = 0; b < FUSE_BEARINGS; b++) {
        const phi = (2 * Math.PI * b) / FUSE_BEARINGS
        if (!same(grown.angle + (share * reach * Math.cos(phi)) / rf, grown.y + share * reach * Math.sin(phi))) return false
      }
    }
    return true
  }

  /** The craters from slot `from` on into their texels (the list is sorted by height: one put in the middle moves those after it). */
  private writeFrom(from: number): void {
    for (let k = from; k < this.craters.length; k++) packCrater(this.craters[k]!, this.wall, this.data, k)
  }

  /**
   * The window of heights the craters reach between and, for each of the `MASK_BINS` equal bands of it, the slots of the craters a fragment there can meet (those whose
   * middle is within the widest reach of the band: the list is sorted, so they are the slots from the first to one past the last).
   */
  private bandsOf(): { readonly lo: number; readonly hi: number; readonly ranges: Array<readonly [number, number]> } {
    const list = this.craters
    let lo = Infinity, hi = -Infinity, widest = 0
    for (const c of list) {
      const reach = reachOf(c)
      lo = Math.min(lo, c.y - reach)
      hi = Math.max(hi, c.y + reach)
      widest = Math.max(widest, reach)
    }
    const ranges: Array<readonly [number, number]> = []
    const h = (hi - lo) / MASK_BINS
    for (let k = 0; k < MASK_BINS; k++) {
      let from = 0, to = 0
      if (list.length) {
        while (from < list.length && list[from]!.y < lo + k * h - widest) from++
        to = from
        while (to < list.length && list[to]!.y <= lo + (k + 1) * h + widest) to++
      }
      ranges.push([from, to])
    }
    return { lo, hi, ranges }
  }

  /** The window, the bands and how many craters there are given to the shader, the texture uploaded. */
  private sync(): void {
    const { lo, hi, ranges } = this.bandsOf()
    this.uniforms.uTubeMaskWin.value.set(lo, hi, this.a, this.b)
    ranges.forEach(([from, to], k) => this.uniforms.uTubeMaskBins.value[k]!.set(from, to))
    this.uniforms.uTubeMaskSize.value.set(this.craters.length, this.wall)
    this.texture.needsUpdate = true
    this.uploads++
  }

  /** The slots of the craters a fragment at height `y` reads (the band it is in, as the shader picks it): none outside the window. */
  bandAt(y: number): readonly [number, number] {
    const win = this.uniforms.uTubeMaskWin.value
    if (y < win.x || y > win.y) return [0, 0]
    const band = this.uniforms.uTubeMaskBins.value[Math.min(MASK_BINS - 1, Math.max(0, Math.floor(((y - win.x) / (win.y - win.x)) * MASK_BINS)))]!
    return [band.x, band.y]
  }

  /**
   * The two faces' sunk shares at (bearing, height of the mesh) added, as `tubeMaskAt` works them out from the same float texels: each crater's depth where it is
   * deepest on its face, over the craters of the band of `y` only (`bandAt`), as the shader reads. `only` keeps to those craters (the near ones of `lineHole`; all of
   * them to read the whole list).
   */
  sunkAt(angle: number, y: number, only?: readonly number[]): number {
    if (only) return this.sunkIn(this.data, 0, 0, angle, y, only)
    const [from, to] = this.bandAt(y)
    return this.sunkIn(this.data, from, to, angle, y)
  }

  /** The sums of `sunkAt` over slots `from` to `to` of `d` (or over `only`). */
  private sunkIn(d: Float32Array, from: number, to: number, angle: number, y: number, only?: readonly number[]): number {
    const outer = this.outerAt(y)
    const wall = this.wall
    let r = 0, g = 0
    const n = only ? only.length : to - from
    for (let m = 0; m < n; m++) {
      const at = (only ? only[m]! : from + m) * CRATER_TEXELS * 4
      const channel = d[at + 4]!
      if (channel > 1) continue
      const dy = y - d[at + 1]!
      const reach = d[at + 2]! * (1 + d[at + 3]!)
      if (Math.abs(dy) >= reach) continue
      const rf = Math.max(1e-4, outer - (channel === 1 ? wall : 0))
      const ds = turnBetween(angle, d[at]!) * rf
      const rho = Math.hypot(ds, dy)
      if (rho >= reach) continue
      const phi = rho > 0 ? Math.atan2(dy, ds) : 0
      const edge = d[at + 2]! * (1 + d[at + 3]! * (0.5 * Math.sin(3 * phi + d[at + 9]!) + 0.3 * Math.sin(5 * phi + d[at + 10]!) + 0.2 * Math.sin(8 * phi + d[at + 11]!)))
      if (rho >= edge) continue
      const t = rho / edge
      const tunnel = d[at + 7]! / edge
      const fall = Math.min(1, (1 - t) / (1 - Math.min(tunnel, 0.99)))
      const depth = d[at + 5]!
      const share = (t <= tunnel ? d[at + 6]! : Math.min(depth, depth * (d[at + 8]! > 0.5 ? fall : fall * fall))) / wall
      if (channel === 0) r = Math.max(r, share)
      else g = Math.max(g, share)
    }
    return r + g
  }

  private openAtBearing(angle: number, y: number, only?: readonly number[]): boolean {
    return this.sunkAt(angle, y, only) >= MASK_OPEN
  }

  /** Whether the wall is open at a point of the mesh's frame (on either face): a round passes there, as the drawing does. */
  openAt(x: number, y: number, z: number): boolean {
    return this.openAtBearing(Math.atan2(x, z), y)
  }

  /**
   * A ring as deep as the wall in the hole round `c`'s middle: the hole walked out on `OPEN_BEARINGS` bearings to its edge (to `OPEN_FINE`), measured where it is widest
   * (on the outer face), and the ring's flat sides `RING_RECESS` past the farthest: the hole shows the wall's thickness, never a paper edge.
   */
  private lineHole(c: MaskCrater): void {
    const outer = this.outerAt(c.y)
    const rf = outer - this.wall / 2
    const limit = 2 * reachOf(c)
    const step = limit / OPEN_STEPS
    // the craters that can reach the hole's round
    const near: number[] = []
    for (let k = 0; k < this.craters.length; k++) {
      const o = this.craters[k]!
      if (Math.hypot(turnBetween(o.angle, c.angle) * rf, o.y - c.y) < reachOf(o) + limit + this.wall) near.push(k)
    }
    let open = 0
    for (let k = 0; k < OPEN_BEARINGS; k++) {
      const phi = (2 * Math.PI * k) / OPEN_BEARINGS
      const cos = Math.cos(phi), sin = Math.sin(phi)
      const isOpen = (r: number): boolean => this.openAtBearing(c.angle + (r * cos) / rf, c.y + r * sin, near)
      let r = 0
      while (r < limit && isOpen(r + step)) r += step
      let shut = Math.min(limit, r + step)
      while (shut - r > OPEN_FINE) {
        const mid = (r + shut) / 2
        if (isOpen(mid)) r = mid
        else shut = mid
      }
      // on the outer face, from the ring's axis
      open = Math.max(open, Math.hypot(outer * Math.sin((shut * cos) / rf), shut * sin))
    }
    const radius = open + RING_RECESS
    const ring = this.rings.find((each) => Math.hypot(turnBetween(each.angle, c.angle) * rf, each.y - c.y) < Math.max(each.radius, radius))
    if (ring) {
      if (ring.radius >= radius) return
      ring.radius = radius
    } else if (this.rings.length >= MASK_CRATERS) {
      // as many rings as craters: the nearest grows to take the hole
      let nearest = this.rings[0]!, best = Infinity
      for (const each of this.rings) {
        const d = Math.hypot(turnBetween(each.angle, c.angle) * rf, each.y - c.y)
        if (d >= best) continue
        best = d
        nearest = each
      }
      nearest.radius = Math.max(nearest.radius, best + radius)
    } else this.rings.push({ angle: c.angle, y: c.y, radius })
    this.drawRings()
  }

  /** The rings as instances of the kit's open tube (`TubeMaskKit.ringGeometry`), each along its hole's axis from the bore's face to under the outer face. */
  private drawRings(): void {
    const THREE = this.THREE
    if (!this.ringMesh || this.ringMesh.instanceMatrix.count < this.rings.length) {
      let size = this.ringMesh?.instanceMatrix.count ?? RING_START
      while (size < this.rings.length) size *= 2
      this.dropRings()
      const lining = new THREE.InstancedMesh(this.kit.ringGeometry(), this.kit.ringMaterial(this.uniforms.uTubeMaskDeep.value.getHex()), size)
      lining.name = 'tube-mask-ring'
      lining.receiveShadow = this.mesh.receiveShadow
      lining.castShadow = false
      // the hole's lining is the pole's drawing: rays meet the pole (`traceMeshes`), not it
      lining.raycast = () => {}
      lining.matrixAutoUpdate = false
      this.mesh.add(lining)
      this.ringMesh = lining
    }
    const { m, q, p, s, up, out } = this.scratch
    this.rings.forEach((ring, i) => {
      const outer = this.outerAt(ring.y)
      const inner = outer - this.wall
      // the polygon's corners stand past the circle its flat sides touch (`RING_COVER`)
      const corner = ring.radius * RING_COVER
      out.set(Math.sin(ring.angle), 0, Math.cos(ring.angle))
      q.setFromUnitVectors(up, out)
      // from the bore's face along the axis to where the outer face is at the ring's corners (its rim stays under both faces)
      const end = Math.sqrt(Math.max(0, outer * outer - corner * corner)) - 0.0003
      p.copy(out).multiplyScalar(inner)
      p.y = ring.y
      s.set(corner, Math.max(1e-4, end - inner), corner)
      this.ringMesh!.setMatrixAt(i, m.compose(p, q, s))
    })
    const lining = this.ringMesh!
    lining.count = this.rings.length
    lining.instanceMatrix.needsUpdate = true
    lining.computeBoundingSphere()
  }

  /** The colours its craters show. */
  get look(): MaskLook {
    return { fresh: this.uniforms.uTubeMaskFresh.value.getHex(), deep: this.uniforms.uTubeMaskDeep.value.getHex() }
  }

  /** How many rings line holes now. */
  get ringCount(): number {
    return this.rings.length
  }

  /** The rings lining the holes (bearing, height and the radius their flat sides stand at), to read. */
  get ringList(): ReadonlyArray<Readonly<Ring>> {
    return this.rings
  }

  /** Bytes the mask holds on the CPU and in the GPU for its craters (its texture's), the same whatever the tube's size or the rounds on it. */
  get bytes(): number {
    return this.data.byteLength
  }

  /**
   * The craters of the rounds that lie in a block a gap opened (`holeTubeMesh`'s `roundsIn`), in the tube's frame (its middle, `offset`), each given once: the gap's
   * edge is drawn as their cones broke it.
   */
  roundsIn(holes: ReadonlyArray<{ readonly angle: number; readonly width: number; readonly y0: number; readonly y1: number }>, tube: TubeData): TubeCrater[] {
    const offset = tube.offset ?? 0
    const found: TubeCrater[] = []
    for (const c of this.craters) {
      if (c.drawn || c.paint) continue
      const y = c.y - offset
      const rf = this.outerAt(c.y) - this.wall / 2
      if (!holes.some((h) => Math.abs(turnBetween(c.angle, h.angle)) * rf <= h.width / 2 + c.radius && y >= h.y0 - c.radius && y <= h.y1 + c.radius)) continue
      c.drawn = true
      const { y: _y, paint: _paint, drawn: _drawn, ...rest } = c
      found.push({ ...rest, y })
    }
    return found
  }

  private dropRings(): void {
    const lining = this.ringMesh
    if (!lining) return
    this.ringMesh = null
    lining.removeFromParent()
    // its geometry and material are the kit's (shared): only its own matrices go
    lining.dispose()
  }

  /** Frees what the mask made (texture, shadow materials, rings) and takes the shadow materials off the mesh; the mesh's own clone is its owner's to free (CLAUDE.md §8). */
  dispose(): void {
    this.dropRings()
    this.texture.dispose()
    this.depth.dispose()
    this.distance.dispose()
    if (this.mesh.customDepthMaterial === this.depth) this.mesh.customDepthMaterial = undefined
    if (this.mesh.customDistanceMaterial === this.distance) this.mesh.customDistanceMaterial = undefined
  }
}

/** What makes three link another program for a pole's masked material: its kind and state, the slots filled, its key, the geometry's attributes and its shadows. */
const kindOf = (mesh: THREE_NS.Mesh, material: THREE_NS.Material): string => {
  const m = material as THREE_NS.Material & Record<string, unknown>
  const maps = Object.keys(m).filter((name) => (name === 'map' || name.endsWith('Map')) && !!m[name]).sort()
  const attributes = Object.entries(mesh.geometry.attributes).map(([name, attr]) => `${name}${attr.itemSize}`).sort()
  const defines = Object.entries((m as { defines?: Record<string, unknown> }).defines ?? {}).map(([name, value]) => `${name}=${String(value)}`).sort()
  return [
    m.type, m.customProgramCacheKey?.() ?? '', maps.join(','), m.vertexColors === true, m.side, m.transparent, (m.alphaTest as number) > 0, m.flatShading === true,
    m.dithering === true, m.toneMapped !== false, m.fog === true, defines.join(','), attributes.join(','), mesh.castShadow, mesh.receiveShadow,
  ].join('|')
}

/**
 * The warm-up probes of a pole's mask (`userData[WARM_UP_PROBES_KEY]` of its mesh, game-contracts): its masked material, the depth and distance materials of its shadow
 * and the ring lining a hole, drawn once at load so the first round on any pole links no program (one per kind of pole: `key`). Reads the mesh's material when it is
 * asked, not when it was bound.
 */
export const tubeMaskProbes = (THREE: typeof THREE_NS, mesh: THREE_NS.Mesh, base: () => THREE_NS.Material): WarmUpProbesSource => {
  const source = (): WarmUpProbes | null => {
    if (!tubeOf(mesh.geometry) || Array.isArray(mesh.material)) return null
    const geometry = new THREE.BufferGeometry()
    for (const [name, attr] of Object.entries(mesh.geometry.attributes)) geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(3 * attr.itemSize), attr.itemSize))
    const texture = new THREE.DataTexture(new Float32Array(4), 1, 1, THREE.RGBAFormat, THREE.FloatType)
    texture.needsUpdate = true
    const uniforms: MaskUniforms = {
      uTubeMask: { value: texture },
      uTubeMaskWin: { value: new THREE.Vector4(1, -1, 0.1, 0) },
      uTubeMaskBins: { value: Array.from({ length: MASK_BINS }, () => new THREE.Vector2()) },
      uTubeMaskSize: { value: new THREE.Vector2(0, 0.05) },
      uTubeMaskFresh: { value: new THREE.Color() },
      uTubeMaskDeep: { value: new THREE.Color() },
    }
    const material = base().clone()
    const shadows = maskMaterials(THREE, material, uniforms)
    const pole = new THREE.Mesh(geometry, material)
    pole.castShadow = mesh.castShadow
    pole.receiveShadow = mesh.receiveShadow
    pole.customDepthMaterial = shadows.depth
    pole.customDistanceMaterial = shadows.distance
    const lining = new THREE.InstancedMesh(geometry, new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, side: THREE.BackSide }), 1)
    lining.setMatrixAt(0, new THREE.Matrix4())
    lining.receiveShadow = mesh.receiveShadow
    const group = new THREE.Group()
    group.add(pole, lining)
    for (const probe of group.children) probe.frustumCulled = false
    return {
      group,
      dispose: () => {
        geometry.dispose()
        texture.dispose()
        shadows.depth.dispose()
        shadows.distance.dispose()
        material.dispose()
        ;(lining.material as THREE_NS.Material).dispose()
        lining.dispose()
      },
    }
  }
  return Object.assign(source, { key: (): string | null => (tubeOf(mesh.geometry) && !Array.isArray(mesh.material) ? `tubeMask:${kindOf(mesh, base())}` : null) })
}

/** The name of the group of `standardTubeMaskProbes` in the renderer's warm-up. */
export const TUBE_MASK_PROBES = 'tube-mask-probes'

/**
 * The probes of the poles a scene can bind later, for the renderer's own warm-up (`DestructionRenderer.warmUpProbes`): a street's poles are drawn instanced until
 * something first touches them and only then bound, after the warm-up of the load, so their masked programs are linked here, not by what their meshes carry. One for
 * the poles the kit draws (a plain `MeshStandardMaterial`, its shadow cast and received: game-urban-three's stretches) and one for each other kind of tube drawn in
 * `scene` (its own material, `map` and all: `tubeMaskProbes`' key).
 */
export const standardTubeMaskProbes = (THREE: typeof THREE_NS, scene?: THREE_NS.Object3D): WarmUpProbes => {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3))
  geometry.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(9), 3))
  geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(6), 2))
  geometry.userData.tube = { radiusTop: 0.1, radiusBottom: 0.1, height: 1, segments: 8, wall: 0.03 }
  const base = new THREE.MeshStandardMaterial()
  const stand = new THREE.Mesh(geometry, base)
  stand.castShadow = true
  stand.receiveShadow = true
  const sources = [tubeMaskProbes(THREE, stand, () => base)]
  const keys = new Set([sources[0]!.key!()])
  scene?.traverse((object) => {
    const mesh = object as THREE_NS.Mesh
    if (!mesh.isMesh || Array.isArray(mesh.material) || !tubeOf(mesh.geometry)) return
    const material = mesh.material
    // a pole already masked: its program is linked (it was drawn)
    if ((material as { uniforms?: Partial<MaskUniforms> }).uniforms?.uTubeMask) return
    const source = tubeMaskProbes(THREE, mesh, () => material)
    const key = source.key!()
    if (key === null || keys.has(key)) return
    keys.add(key)
    sources.push(source)
  })
  const group = new THREE.Group()
  const made = sources.map((source) => source()!)
  for (const probes of made) group.add(...(probes.group as THREE_NS.Group).children)
  return {
    group,
    dispose: () => {
      for (const probes of made) probes.dispose()
      geometry.dispose()
      base.dispose()
    },
  }
}
