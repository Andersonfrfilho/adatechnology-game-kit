import type * as THREE_NS from 'three'

import type { WarmUpProbes, WarmUpProbesSource } from '@adatechnology/game-contracts'
import { markShared, tubeOf, type TubeCrater, type TubeData } from '@adatechnology/game-shapes-three'

/**
 * The damage mask of a tube (a spun concrete pole, game-shapes-three `tubeGeometry`): what a round does to its wall drawn by the material, not by building the tube again.
 * A small texture of the tube's round (angle, height in the mesh's frame) holds how deep each face is sunk there, as a share of the wall: R the outer face, G the bore's
 * (the craters of the rounds: entry cones, exit scabs, the tunnels they crushed, as `TubeCrater` and the tube's kernel have them), B and A the same faces sunk by a coat
 * that came off (`spall`: colour and relief only). Where the two faces' craters add up to the wall (`MASK_OPEN`, the kernel's own `phiShot`) the wall is open: the
 * material discards there on both faces and in the shadow, a round passes (`openAt`, read by `Visuals.traceMeshes`), and a ring as deep as the wall lines the hole.
 * Elsewhere the face is drawn in the colours of fresh broken concrete, darker as it goes deeper, its normal bent by the slope of the crater.
 *
 * A round costs a stamp of its crater in the texture (a few hundred texels, `stamp`) and one upload: no face of the tube is read (its shape is `userData.tube`) and
 * no geometry is made. Geometry is made only when the world knocks a block out of the wall (`holeTubeMesh`, the rare path, queued or in a worker as before).
 * Frostbite 2 draws the rounds the same way (Kihl, SIGGRAPH 2010: a destruction mask the shader reads; the mesh changes only when a whole piece goes).
 */

/** Metres a texel of the mask covers at most round the tube and up it while the window is the least (`MASK_ROWS` texels high): a 5.56 mm tunnel is two texels wide. */
const MASK_TEXEL = 0.003
/** Rows of the mask: the window up the tube they cover starts at `MASK_ROWS · MASK_TEXEL` and grows to take a round out of it (`fit`). */
export const MASK_ROWS = 256
const MIN_COLUMNS = 64
const MAX_COLUMNS = 512
/** The wall is open where the sunk shares of its two faces add up to this (game-shapes `tube.ts`: `phiShot = (out + inn) / wall - 0.98`). */
export const MASK_OPEN = 0.98
/** How much wider than a crater's radius its ragged edge reaches at most (`edgeOf`). */
const EDGE_WANDER = 0.14
/** How far past the measured hole the ring lining it stands (m): its face lies under the wall's faces, never at their edge (CLAUDE.md §13). */
export const RING_RECESS = 0.002
/** Steps (m) and bearings the open hole round a crater is measured by, for its ring. */
const OPEN_STEP = 0.0005
const OPEN_BEARINGS = 8
/** Rings an instanced lining starts with; it doubles when full. */
const RING_START = 8
/** Sides of the ring lining a hole. */
const RING_SIDES = 12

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
}

/** The colours a crater shows: fresh broken material at its rim, the shadow of its depth further in (`DestructionRenderer.drawCrater` has the same two). */
export interface MaskLook {
  readonly fresh: number
  readonly deep: number
}

interface MaskUniforms {
  readonly uTubeMask: { value: THREE_NS.Texture }
  /** y at the bottom of the window, 1 / its height, and the outer radius `a + b·y` of the tube. */
  readonly uTubeMaskWin: { value: THREE_NS.Vector4 }
  /** The wall (m). */
  readonly uTubeMaskWall: { value: number }
  readonly uTubeMaskFresh: { value: THREE_NS.Color }
  readonly uTubeMaskDeep: { value: THREE_NS.Color }
}

/** three's `main` (the distance shader writes it `void main () {`). */
const MAIN = /void\s+main\s*\(\s*\)\s*\{/
const VERTEX_HEAD = 'varying vec3 vTubeMaskPos;\n'
const FRAGMENT_HEAD = `uniform sampler2D uTubeMask;
uniform vec4 uTubeMaskWin;
varying vec3 vTubeMaskPos;
vec4 tubeMaskAt() {
  float v = (vTubeMaskPos.y - uTubeMaskWin.x) * uTubeMaskWin.y;
  if (v < 0.0 || v > 1.0) return vec4(0.0);
  return texture2D(uTubeMask, vec2(atan(vTubeMaskPos.x, vTubeMaskPos.z) * 0.15915494309 + 0.5, v));
}
`
const DISCARD = `  vec4 tubeMask = tubeMaskAt();
  if (tubeMask.r + tubeMask.g >= ${MASK_OPEN.toFixed(2)}) discard;
`
const LOOK_HEAD = `uniform float uTubeMaskWall;
uniform vec3 uTubeMaskFresh;
uniform vec3 uTubeMaskDeep;
`
const COLOUR = `
  float tubeMaskOuter = uTubeMaskWin.z + uTubeMaskWin.w * vTubeMaskPos.y;
  float tubeMaskSink = length(vTubeMaskPos.xz) > tubeMaskOuter - uTubeMaskWall * 0.5 ? max(tubeMask.r, tubeMask.b) : max(tubeMask.g, tubeMask.a);
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(uTubeMaskFresh, uTubeMaskDeep, smoothstep(0.08, 0.85, tubeMaskSink)), smoothstep(0.0, 0.035, tubeMaskSink));
`
// the face bent by the slope of the crater (the bump of three's own bumpmap: the sunk height's derivatives on the screen against the surface's)
const NORMAL = `
  {
    float tubeMaskH = -tubeMaskSink * uTubeMaskWall;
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

/** Where a crater's ragged edge lies on bearing `phi` (from its middle, on the face): its radius, wandering by up to `EDGE_WANDER` of it with its seed. */
const edgeOf = (c: MaskCrater, phi: number): number => {
  const p = c.seed * 6151
  const wander = 0.5 * Math.sin(3 * phi + hash1(p) * 6.283) + 0.3 * Math.sin(5 * phi + hash1(p + 1) * 6.283) + 0.2 * Math.sin(8 * phi + hash1(p + 2) * 6.283)
  return c.radius * (1 + EDGE_WANDER * wander)
}

/**
 * How deep (m) a crater sinks its face at `t` of the way from its middle to its edge: the round's tunnel in the middle (as wide as its caliber, as deep as it went),
 * the entry's cone steep by it and grazing at the rim, the exit's scab falling off evenly (game-shapes `tube.ts`, modified NDRC, Kennedy 1976).
 */
const depthAt = (c: MaskCrater, t: number, reach: number, wall: number): number => {
  const tunnel = (c.caliber ?? 0) / 2 / reach
  const deepest = Math.min(wall, c.exit ? c.depth : Math.max(c.depth, c.penetration ?? 0))
  if (t <= tunnel) return deepest
  const fall = Math.min(1, (1 - t) / (1 - Math.min(tunnel, 0.99)))
  return Math.min(wall, c.depth, c.depth * (c.exit ? fall : fall * fall))
}

/** The ring lining one hole: where it is (bearing, height) and how wide. */
interface Ring {
  readonly angle: number
  readonly y: number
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
  readonly columns: number
  readonly data: Uint8Array<ArrayBuffer>
  readonly texture: THREE_NS.DataTexture
  readonly craters: MaskCrater[] = []
  readonly depth: THREE_NS.MeshDepthMaterial
  readonly distance: THREE_NS.MeshDistanceMaterial
  /** Bottom and height (mesh's y) of the window the rows cover. */
  private y0 = 0
  private span = 0
  /** The outer radius at height y of the mesh: `a + b·y`; the wall; the tube's span up the mesh. */
  private readonly a: number
  private readonly b: number
  private readonly wall: number
  private readonly bottom: number
  private readonly top: number
  private readonly uniforms: MaskUniforms
  private readonly rings: Ring[] = []
  private ringMesh: THREE_NS.InstancedMesh | null = null
  private readonly scratch: { readonly m: THREE_NS.Matrix4; readonly q: THREE_NS.Quaternion; readonly p: THREE_NS.Vector3; readonly s: THREE_NS.Vector3; readonly up: THREE_NS.Vector3; readonly out: THREE_NS.Vector3 }
  /** How many times the texture was written (each stamp, each window grown). */
  uploads = 0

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
    this.bottom = offset - tube.height / 2
    this.top = offset + tube.height / 2
    const widest = Math.max(tube.radiusTop, tube.radiusBottom)
    this.columns = Math.min(MAX_COLUMNS, Math.max(MIN_COLUMNS, 2 ** Math.ceil(Math.log2((2 * Math.PI * widest) / MASK_TEXEL))))
    this.data = new Uint8Array(this.columns * MASK_ROWS * 4)
    const texture = new THREE.DataTexture(this.data, this.columns, MASK_ROWS, THREE.RGBAFormat, THREE.UnsignedByteType)
    texture.magFilter = THREE.LinearFilter
    texture.minFilter = THREE.LinearFilter
    texture.wrapS = THREE.RepeatWrapping
    texture.wrapT = THREE.ClampToEdgeWrapping
    texture.generateMipmaps = false
    texture.needsUpdate = true
    this.texture = texture
    this.uniforms = {
      uTubeMask: { value: texture },
      uTubeMaskWin: { value: new THREE.Vector4(0, 1, this.a, this.b) },
      uTubeMaskWall: { value: this.wall },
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

  /** How far past its middle a crater's edge may reach (m). */
  private static reachOf(c: MaskCrater): number {
    return c.radius * (1 + EDGE_WANDER)
  }

  /**
   * A round's crater (or a coat off, `paint`) drawn on the mask, in the mesh's frame: the window grown first when it lies out of it (every crater stamped again into the
   * wider window), the texture uploaded once, and a ring put in the hole when its middle is open now. Answers whether the wall opened there.
   */
  add(crater: MaskCrater): boolean {
    this.craters.push(crater)
    if (!this.fit(crater)) this.stamp(crater)
    this.texture.needsUpdate = true
    this.uploads++
    const open = !crater.paint && this.openAtBearing(crater.angle, crater.y)
    if (open) this.lineHole(crater)
    return open
  }

  /** Grows the window to hold `c` (with its edge); true when it did, the mask stamped again whole. */
  private fit(c: MaskCrater): boolean {
    const reach = TubeMask.reachOf(c)
    const lo = Math.max(this.bottom, c.y - reach), hi = Math.min(this.top, c.y + reach)
    if (this.span > 0 && lo >= this.y0 && hi <= this.y0 + this.span) return false
    const least = Math.min(this.top - this.bottom, MASK_ROWS * MASK_TEXEL)
    let from = this.span > 0 ? Math.min(this.y0, lo) : lo
    let to = this.span > 0 ? Math.max(this.y0 + this.span, hi) : hi
    if (to - from < least) {
      const mid = (from + to) / 2
      from = Math.max(this.bottom, Math.min(mid - least / 2, this.top - least))
      to = from + least
    }
    this.y0 = from
    this.span = to - from
    this.uniforms.uTubeMaskWin.value.set(this.y0, 1 / this.span, this.a, this.b)
    this.data.fill(0)
    for (const each of this.craters) this.stamp(each)
    return true
  }

  /** The depth of `c` written into its face's channel wherever it is deeper than what is there (craters that overlap are one: the deeper wins, as in the tube's kernel). */
  private stamp(c: MaskCrater): void {
    const reach = TubeMask.reachOf(c)
    const rows = MASK_ROWS, cols = this.columns
    const j0 = Math.max(0, Math.floor(((c.y - reach - this.y0) / this.span) * rows - 0.5))
    const j1 = Math.min(rows - 1, Math.ceil(((c.y + reach - this.y0) / this.span) * rows - 0.5))
    const channel = (c.face === 1 ? 0 : 1) + (c.paint ? 2 : 0)
    for (let j = j0; j <= j1; j++) {
      const y = this.y0 + ((j + 0.5) / rows) * this.span
      const rf = Math.max(1e-4, this.outerAt(y) - (c.face === 1 ? 0 : this.wall))
      const dy = y - c.y
      const turn = Math.min(Math.PI, reach / rf)
      const centre = (c.angle / (2 * Math.PI) + 0.5) * cols - 0.5
      const span = (turn / (2 * Math.PI)) * cols
      for (let k = Math.floor(centre - span); k <= Math.ceil(centre + span); k++) {
        const i = ((k % cols) + cols) % cols
        const angle = ((i + 0.5) / cols - 0.5) * 2 * Math.PI
        const ds = turnBetween(angle, c.angle) * rf
        const rho = Math.hypot(ds, dy)
        if (rho >= reach) continue
        const edge = edgeOf(c, Math.atan2(dy, ds))
        if (rho >= edge) continue
        const value = Math.round((255 * depthAt(c, rho / edge, edge, this.wall)) / this.wall)
        const at = (j * cols + i) * 4 + channel
        if (value > this.data[at]!) this.data[at] = value
      }
    }
  }

  /** The two faces' sunk shares at (bearing, height of the mesh), read as the GPU reads the texture (bilinear, round the tube and clamped up it); 0 off the window. */
  private sunkAt(angle: number, y: number): number {
    if (this.span <= 0) return 0
    const v = (y - this.y0) / this.span
    if (v < 0 || v > 1) return 0
    const cols = this.columns
    const x = (angle / (2 * Math.PI) + 0.5) * cols - 0.5
    const yy = Math.min(MASK_ROWS - 1, Math.max(0, v * MASK_ROWS - 0.5))
    const i0 = Math.floor(x), j0 = Math.floor(yy)
    const fx = x - i0, fy = yy - j0
    const ia = ((i0 % cols) + cols) % cols, ib = (ia + 1) % cols
    const ja = j0, jb = Math.min(MASK_ROWS - 1, j0 + 1)
    const d = this.data
    const both = (i: number, j: number): number => d[(j * cols + i) * 4]! + d[(j * cols + i) * 4 + 1]!
    const sum = (both(ia, ja) * (1 - fx) + both(ib, ja) * fx) * (1 - fy) + (both(ia, jb) * (1 - fx) + both(ib, jb) * fx) * fy
    return sum / 255
  }

  private openAtBearing(angle: number, y: number): boolean {
    return this.sunkAt(angle, y) >= MASK_OPEN
  }

  /** Whether the wall is open at a point of the mesh's frame (on either face): a round passes there, as the drawing does. */
  openAt(x: number, y: number, z: number): boolean {
    return this.openAtBearing(Math.atan2(x, z), y)
  }

  /** A ring as deep as the wall in the hole round `c`'s middle, `RING_RECESS` wider than the hole: the hole shows the wall's thickness, never a paper edge. */
  private lineHole(c: MaskCrater): void {
    const rf = this.outerAt(c.y) - this.wall / 2
    let open = 0
    for (let k = 0; k < OPEN_BEARINGS; k++) {
      const phi = (2 * Math.PI * k) / OPEN_BEARINGS
      let r = 0
      while (r < c.radius * 2 && this.openAtBearing(c.angle + ((r + OPEN_STEP) * Math.cos(phi)) / rf, c.y + (r + OPEN_STEP) * Math.sin(phi))) r += OPEN_STEP
      open = Math.max(open, r)
    }
    const radius = open + RING_RECESS
    const near = this.rings.find((ring) => Math.hypot(turnBetween(ring.angle, c.angle) * rf, ring.y - c.y) < Math.max(ring.radius, radius))
    if (near) {
      if (near.radius >= radius) return
      near.radius = radius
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
      out.set(Math.sin(ring.angle), 0, Math.cos(ring.angle))
      q.setFromUnitVectors(up, out)
      // from the bore's face along the axis to where the outer face is at the ring's edge (its rim stays under both faces)
      const end = Math.sqrt(Math.max(0, outer * outer - ring.radius * ring.radius)) - 0.0003
      p.copy(out).multiplyScalar(inner)
      p.y = ring.y
      s.set(ring.radius, Math.max(1e-4, end - inner), ring.radius)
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
    const texture = new THREE.DataTexture(new Uint8Array(4), 1, 1, THREE.RGBAFormat, THREE.UnsignedByteType)
    texture.needsUpdate = true
    const uniforms: MaskUniforms = {
      uTubeMask: { value: texture },
      uTubeMaskWin: { value: new THREE.Vector4(0, 1, 0.1, 0) },
      uTubeMaskWall: { value: 0.05 },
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
        lining.dispose()
      },
    }
  }
  return Object.assign(source, { key: (): string | null => (tubeOf(mesh.geometry) && !Array.isArray(mesh.material) ? `tubeMask:${kindOf(mesh, base())}` : null) })
}

/**
 * The probes of the poles the kit draws (a plain `MeshStandardMaterial`, its shadow cast and received: game-urban-three's stretches), for the renderer's own warm-up
 * (`DestructionRenderer.warmUpProbes`): a street's poles are drawn instanced until something first touches them and only then bound, after the warm-up of the load, so
 * their masked programs are linked here, not by what their meshes carry.
 */
/** The name of the group of `standardTubeMaskProbes` in the renderer's warm-up. */
export const TUBE_MASK_PROBES = 'tube-mask-probes'

export const standardTubeMaskProbes = (THREE: typeof THREE_NS): WarmUpProbes => {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3))
  geometry.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(9), 3))
  geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(6), 2))
  geometry.userData.tube = { radiusTop: 0.1, radiusBottom: 0.1, height: 1, segments: 8, wall: 0.03 }
  const base = new THREE.MeshStandardMaterial()
  const stand = new THREE.Mesh(geometry, base)
  stand.castShadow = true
  stand.receiveShadow = true
  const probes = tubeMaskProbes(THREE, stand, () => base)()!
  return {
    group: probes.group,
    dispose: () => {
      probes.dispose()
      geometry.dispose()
      base.dispose()
    },
  }
}
