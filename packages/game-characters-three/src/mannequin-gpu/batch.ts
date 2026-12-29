import { skinning } from '@adatechnology/game-characters'
import { MISSING } from '@adatechnology/game-crowd'
import { discardObject3D, markShared } from '@adatechnology/game-shapes-three'

import type { SoftTissueMotion } from '../mannequin/soft-tissue'
import type { THREE_NS, Three } from '../three'
import { HELMET_OFF, DECAY_COLOR, DECAY_FRAGMENT_DECLARATIONS, DECAY_NORMAL, DECAY_VERTEX, DECAY_VERTEX_DECLARATIONS, decayUniformsOf } from './decay'
import type { Decay, DecayUniforms } from './decay'
import { LOWER_TEARS } from './bake'
import { chestFleshGeometry } from './chest-flesh'
import { HELD_SIDE, chestRimOf } from './chest-tear'
import type { BakedMannequin } from './bake'
import { restHitOf } from './rest-hit'
import type { RestHit } from './rest-hit'

const { BONE_FLOATS, BONE_TEXELS } = skinning

/**
 * Every body of one kind drawn on the GPU in one call per surface and level of detail (spec of the hordes, 2026-12-20): the baked mannequin (`bake.ts`) as an instanced geometry per level
 * (the same attributes, each level its own index: `lod.ts`), and a float texture with a row per body and three texels per bone (the bones `packBones` writes). Each level draws the rows a
 * per-instance attribute lists (`gRow`); the vertex shader reads its body's row, sums its four bones by weight and moves the vertex and its normal; the rest is three's own lit material (the
 * same `MeshStandardMaterial` the rich mannequin draws with, its colour per vertex). A second texture, a texel a row, holds the body's secondary motion (bounce and sway), which moves the skin
 * before the skinning. The CPU writes the bones and the motion coefficients: no skinning, no matrices of 113 pieces.
 *
 * A body's level is chosen at `commit` by its distance to the view (`LEVEL_DISTANCES`), with a band of `LEVEL_HYSTERESIS` around each threshold so a body at the edge does not flip
 * between two levels; a still body (a corpse on the floor: `setStill`) takes one level less, and only the `fullBudget` nearest of the bodies in the full level's range keep it, the
 * others the next level (`budgetFullLevel`: the crowd counts every batch together, a body that has it keeps it while it is among the nearest `budget + band`). Only the rows written since the last upload go up, once per frame, before the first level draws: one `texSubImage2D` over the rows `[first, last]` that changed among
 * the drawn ones (three r160 uploads a `DataTexture` whole: its `addUpdateRange` is for buffer attributes only); nothing when no body moved. The batch is invisible to rays (`raycast`
 * does nothing: its geometry sits at the body's rest at the origin) and each level is culled by a sphere around its bodies' places, made again on each commit.
 */

/** The radius around a body's place that holds its mesh in any pose (arms up, a fall, a lunge), in metres. */
const BODY_REACH = 1.6

/**
 * The distances (metres from the view) past which a body takes the next level: the full mesh up to 8 m (its face and hands seen), the fingers merged up to 20 m, the far mesh up to 50 m,
 * past it the fewest triangles (a few pixels tall).
 */
export const LEVEL_DISTANCES: readonly number[] = [8, 20, 50]
/** The share of a threshold a body goes past it before changing level (both ways): 10 % at 8 m is 7.2 to 8.8 m. */
export const LEVEL_HYSTERESIS = 0.1
/** The bodies drawn at the full level at most (the nearest moving ones in its range): a horde pressed on the player has hundreds within 8 m, and each costs 54 thousand triangles. */
export const FULL_LEVEL_BUDGET = 20

/** Where the bodies are seen from (the camera on the ground plane). */
export type BatchView = { readonly x: number; readonly z: number }

export type SkinnedBatch = {
  /** The full level's mesh; the other levels hang under it (`levels`). Hiding it hides them all. */
  readonly mesh: THREE_NS.Mesh
  /** The mesh of each level, the full one first. */
  readonly levels: readonly THREE_NS.Mesh[]
  readonly max: number
  /** Bodies drawn (the first `count` rows). */
  readonly count: number
  /** Bodies drawn at each level in the last commit. */
  readonly perLevel: readonly number[]
  /** Draw calls the batch makes when it draws (one per surface and level with bodies; none when empty or hidden). */
  readonly drawCalls: number
  /** Triangles the batch draws (its bodies times their level's triangles). */
  readonly triangles: number
  /** Bytes of bones sent to the GPU since the last commit (0 when nothing moved), and since the batch was made. */
  readonly uploadedBytes: number
  readonly uploadedTotal: number
  /** Writes body `slot`'s bones: its skeleton posed and its place. */
  set(slot: number, posed: skinning.BonePose, place: skinning.BodyPlace, motion?: SoftTissueMotion, missing?: number): void
  /** Moves body `slot` to a new place without a new pose: only its root (place and turn, a texel) is written, its bones (in its own frame) stay. A far body skips its pose, never its place. */
  move(slot: number, place: skinning.BodyPlace): void
  /** Copies body `from`'s bones into `to` (a body removed: the last one takes its row). */
  copy(from: number, to: number): void
  /** The marks on body `slot`'s skin, all of them (`MARKS_PER_BODY` at most, the last ones). */
  setMarks(slot: number, marks: readonly SkinMark[]): void
  /** How much of the kind's `decay` shows on all of the batch, 0 (as in life) to 1: a body seen to turn. */
  setDecayShare(share: number): void
  /** Where a line meets body `slot` as it was last posed: the point on its skin in the world and in its rest pose, or null when it passes by. */
  restHitOf(slot: number, ray: MarkRay): RestHit | null
  /** A body that does not move (a corpse held on the floor): one level less than its distance says. */
  setStill(slot: number, still: boolean): void
  /** Draws the first `count` bodies with the bones written since the last commit, each at the level of its distance to `view` (none: the full mesh), at most `fullBudget` at the full one. */
  commit(count: number, view?: BatchView | null): void
  /** `commit` in steps, for a crowd that budgets the full level over its batches: the levels by distance, then `budgetFullLevel`, then `build`. */
  choose(count: number, view?: BatchView | null): void
  build(): void
  /** After `choose`: the level of row `slot`, its distance to the view, whether it had the full level in the last commit; `demote` gives it the next level. */
  levelOf(slot: number): number
  distanceOf(slot: number): number
  wasFull(slot: number): boolean
  demote(slot: number): void
  /** False once a frame drew it on a renderer without WebGL2 (no float texture read by `texelFetch`): the bodies must be drawn some other way. */
  readonly supported: boolean
  /** Frees the bone texture and the materials; the geometries (their attributes shared with every batch of the kind) go to `releaseGeometry` (default: disposed). */
  dispose(): void
}

export type SkinnedBatchOptions = {
  /** The bodies of the batch at the full level at most (default `FULL_LEVEL_BUDGET`; the crowd budgets its batches together instead). */
  readonly fullBudget?: number
  /** Who frees the batch's geometry: the crowd counts the batches of a kind and frees them when the last one leaves (`crowd.ts`). */
  readonly releaseGeometry?: (geometry: THREE_NS.BufferGeometry) => void
  /** Draws the kind as a dead body (`decay.ts`). */
  readonly decay?: Decay
  /** The bodies cast shadows, each at its level of detail (default false: the shadow map draws every body once more). */
  readonly castShadow?: boolean
}

/**
 * The shader text: the bone row of the body its instance draws (`gRow`), the blend of four, applied to the vertex and its normal (three's `skinbase`, `skinnormal` and `skinning` steps), then
 * the body's root (`gRoots`, one texel a row: its place and its turn about y) taking it from the body's own frame to the world. The bones are in the body's frame, so a body that only moves
 * sends its root (16 bytes), never its bones.
 */
/** A hole or a cut on the skin of a body: where in its rest pose, and the radius of what it soaks, metres. */
export type SkinMark = { readonly x: number; readonly y: number; readonly z: number; readonly radius: number }
/** The marks a body keeps (the oldest goes first); a shotgun's pellets fit. */
export const MARKS_PER_BODY = 16
/** Radius (m) from which a mark is torn flesh and not a hole, and at which it is all of it. Design values. */
export const TORN_MARK = { from: 0.056, whole: 0.07 } as const
/** A line that meets a body (world, `direction` a unit). */
export type MarkRay = { readonly origin: readonly [number, number, number]; readonly direction: readonly [number, number, number]; readonly radius: number }

/** The parts that tear off along a limb. */
const LIMB_PARTS = MISSING.SKULL | MISSING.ARM_L | MISSING.ARM_R | MISSING.LEG_L | MISSING.LEG_R
/** The bits of each limb, from the whole of it down, and where its lower tears are along it. */
const LIMBS_HELD = [
  { whole: MISSING.ARM_L, mid: MISSING.FOREARM_L, end: MISSING.HAND_L, lines: LOWER_TEARS.arm },
  { whole: MISSING.ARM_R, mid: MISSING.FOREARM_R, end: MISSING.HAND_R, lines: LOWER_TEARS.arm },
  { whole: MISSING.LEG_L, mid: MISSING.SHIN_L, end: MISSING.FOOT_L, lines: LOWER_TEARS.leg },
  { whole: MISSING.LEG_R, mid: MISSING.SHIN_R, end: MISSING.FOOT_R, lines: LOWER_TEARS.leg },
] as const
/** In a body's missing bits: draw only those parts (a severed limb on its own), not the body without them. */
export const SHOW_ONLY_PARTS = 2048

/** What moves a vertex with the bones of the body its instance draws. */
const BONE_DECLARATIONS = `
attribute vec4 gSkinIndex;
attribute vec4 gSkinWeight;
attribute float gRow;
uniform highp sampler2D gBones;
uniform highp sampler2D gRoots;
mat4 gBone(float bone) {
  int x = int(bone) * ${BONE_TEXELS};
  int y = int(gRow);
  return mat4(texelFetch(gBones, ivec2(x, y), 0), texelFetch(gBones, ivec2(x + 1, y), 0), texelFetch(gBones, ivec2(x + 2, y), 0), vec4(0.0, 0.0, 0.0, 1.0));
}
vec3 gPlace(vec3 v, float w) {
  vec4 r = texelFetch(gRoots, ivec2(0, int(gRow)), 0);
  float c = cos(r.w);
  float s = sin(r.w);
  return vec3(c * v.x + s * v.z, v.y, -s * v.x + c * v.z) + w * r.xyz;
}
`
export const SKIN_DECLARATIONS = `${BONE_DECLARATIONS}
attribute float gPart;
attribute vec4 gStump;
attribute vec3 gCut;
varying vec4 gTear; varying vec3 gOpening;
varying vec3 gRest; varying float gMarkRow;
attribute vec3 gBounceDelta;
attribute vec3 gSwayDelta;
uniform highp sampler2D gTissue;
`
export const SKIN_BASE = 'mat4 gSkin = gSkinWeight.x * gBone(gSkinIndex.x) + gSkinWeight.y * gBone(gSkinIndex.y) + gSkinWeight.z * gBone(gSkinIndex.z) + gSkinWeight.w * gBone(gSkinIndex.w);'
// the rows are the matrix's columns here: v * M is (dot(v, row 0), dot(v, row 1), dot(v, row 2), 1)
export const SKIN_NORMAL = 'objectNormal = gPlace((vec4(objectNormal, 0.0) * gSkin).xyz, 0.0);'
export const SKIN_POSITION = `
gRest = transformed;
gMarkRow = gRow;
vec3 gMotion = texelFetch(gTissue, ivec2(0, int(gRow)), 0).xyz;
int gMissing = int(gMotion.z);
int gHeld = int(gPart);
// past the tear of a limb, past the jaw's, and whether only the lost part is drawn
gTear = vec4((gMissing & gHeld & ${LIMB_PARTS}) != 0 ? gCut.x : -0.2, (gMissing & gHeld & ${MISSING.JAW}) != 0 ? gCut.y : -0.2, (gMissing & ${SHOW_ONLY_PARTS}) != 0 ? 1.0 : 0.0, -0.2);
// the highest tear of the limb says where the body ends; on what came off, the next one down is where the piece that had gone before it was
int gSide = (gHeld & ${MISSING.ARM_L}) != 0 ? 0 : (gHeld & ${MISSING.ARM_R}) != 0 ? 1 : (gHeld & ${MISSING.LEG_L}) != 0 ? 2 : (gHeld & ${MISSING.LEG_R}) != 0 ? 3 : -1;
if (gSide >= 0) {
  bool gWhole = (gMissing & gHeld & ${LIMB_PARTS}) != 0;
  bool gMid = (gMissing & (gSide == 0 ? ${MISSING.FOREARM_L} : gSide == 1 ? ${MISSING.FOREARM_R} : gSide == 2 ? ${MISSING.SHIN_L} : ${MISSING.SHIN_R})) != 0;
  bool gEnd = (gMissing & (gSide == 0 ? ${MISSING.HAND_L} : gSide == 1 ? ${MISSING.HAND_R} : gSide == 2 ? ${MISSING.FOOT_L} : ${MISSING.FOOT_R})) != 0;
  float gMidAt = gCut.x - (gSide < 2 ? ${LOWER_TEARS.arm[0]} : ${LOWER_TEARS.leg[0]});
  float gEndAt = gCut.x - (gSide < 2 ? ${LOWER_TEARS.arm[1]} : ${LOWER_TEARS.leg[1]});
  if (!gWhole && gMid) gTear.x = gMidAt;
  else if (!gWhole && gEnd) gTear.x = gEndAt;
  if (gTear.z > 0.5 && gWhole && gMid) gTear.w = gMidAt;
  else if (gTear.z > 0.5 && (gWhole || gMid) && gEnd) gTear.w = gEndAt;
}
// a side of the chest: the skin of the trunk past its tear, and all of the arm down to where that had gone before
int gFlank = gSide == 0 || (gHeld & ${HELD_SIDE.L}) != 0 ? ${MISSING.SIDE_L} : gSide == 1 || (gHeld & ${HELD_SIDE.R}) != 0 ? ${MISSING.SIDE_R} : 0;
if ((gMissing & gFlank) != 0) {
  gTear.x = gSide < 0 ? gCut.x : 0.2;
  if (gTear.z > 0.5 && gSide >= 0) {
    if ((gMissing & gHeld & ${LIMB_PARTS}) != 0) gTear.w = gCut.x;
    else if ((gMissing & (gSide == 0 ? ${MISSING.FOREARM_L} : ${MISSING.FOREARM_R})) != 0) gTear.w = gCut.x - ${LOWER_TEARS.arm[0]};
    else if ((gMissing & (gSide == 0 ? ${MISSING.HAND_L} : ${MISSING.HAND_R})) != 0) gTear.w = gCut.x - ${LOWER_TEARS.arm[1]};
  }
}
if ((gMissing & gHeld & ${HELMET_OFF}) != 0) gTear.x = 0.2;
gOpening = vec3(5.0, 5.0, -1.0);
if (gStump.w == 2.0) {
  if ((gMissing & ${MISSING.OPEN_CHEST | MISSING.SIDE_L}) == ${MISSING.OPEN_CHEST}) gOpening = gStump.xyz;
}
transformed += gBounceDelta * gMotion.x + gSwayDelta * gMotion.y;
transformed = gPlace((vec4(transformed, 1.0) * gSkin).xyz, 1.0);
`

const MARK_DECLARATIONS = `varying vec4 gTear; varying vec3 gOpening;
varying vec3 gRest; varying float gMarkRow;
uniform highp sampler2D gMarks;
`
/** The tear: ragged across the skin at rest, the same on the body and on what came off it, so the two edges match. */
const TEAR = `
vec3 gAcross = gRest;
float gRag = 0.011 * sin(gAcross.x * 71.0 + gAcross.z * 43.0) + 0.009 * sin(gAcross.z * 118.0 - gAcross.x * 67.0 + 1.3) + 0.006 * sin(gAcross.x * 233.0 + gAcross.z * 191.0 + gAcross.y * 90.0) + 0.003 * sin(gAcross.z * 520.0 - gAcross.x * 410.0);
float gPast = max(gTear.x + gRag, gTear.y + 0.35 * gRag);
float gBeyond = gTear.w + gRag;
if ((gPast > 0.0) != (gTear.z > 0.5) || gBeyond > 0.0) discard;
`
/** Soaked in blood towards the tear. */
const TEAR_COLOR = `
{
  float near = 1.0 - smoothstep(0.002, 0.03 + 1.6 * abs(gRag), min(abs(gPast), abs(gBeyond)));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.10, 0.006, 0.005), 0.9 * near);
  gWet = max(gWet, 0.8 * near);
}`
/** The holes of a body: a dark core, the blood soaked around it and a run of it down the skin, in the body's rest pose, so they move with the skin. */
const MARK_COLOR = `
float gWet = 0.0;
for (int n = 0; n < ${MARKS_PER_BODY}; n++) {
  vec4 mark = texelFetch(gMarks, ivec2(n, int(gMarkRow + 0.5)), 0);
  if (mark.w <= 0.0) break;
  vec3 off = (gRest - mark.xyz) / mark.w;
  if (abs(off.x) > 2.0 || abs(off.z) > 2.0 || off.y > 2.0 || off.y < -8.0) continue;
  float grain = 0.13 * sin(off.x * 3.1 + off.y * 2.3 + mark.x * 90.0) + 0.1 * sin(off.y * 5.3 - off.z * 4.1 + mark.y * 70.0) + 0.05 * sin(off.x * 11.0 - off.y * 7.0 + off.z * 9.0);
  float reach = length(off) + grain;
  float run = 3.5 + 3.0 * fract(mark.x * 57.0 + mark.y * 91.0);
  float drip = off.y < 0.0 ? (1.0 - smoothstep(0.22, 0.42, length(off.xz) + 0.4 * grain)) * (1.0 - smoothstep(run - 1.0, run, -off.y)) : 0.0;
  float wet = max(1.0 - smoothstep(0.8, 1.3, reach), drip);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.007, 0.006), 0.92 * wet);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012, 0.002, 0.002), 1.0 - smoothstep(0.2, 0.36, reach));
  // a wound this wide is no hole: the flesh is torn open to the bone, in strands
  float torn = smoothstep(${TORN_MARK.from.toFixed(3)}, ${TORN_MARK.whole.toFixed(3)}, mark.w) * (1.0 - smoothstep(0.62, 0.8, reach + 0.6 * grain));
  if (torn > 0.0) {
    float strand = 0.5 + 0.5 * sin(off.x * 13.0 + off.z * 11.0 + 2.5 * sin(off.y * 3.0 + mark.x * 40.0));
    vec3 meat = mix(vec3(0.075, 0.004, 0.004), vec3(0.16, 0.014, 0.011), strand);
    float bone = (1.0 - smoothstep(0.16, 0.27, reach + 0.5 * grain)) * (0.55 + 0.45 * strand);
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(meat, vec3(0.40, 0.31, 0.21), bone), torn);
  }
  gWet = max(gWet, wet);
}`

/** Puts the skinning into one of three's materials (its vertex shader's skinning steps replaced: the material itself has no `skinning`). */
export const skinMaterial = <M extends THREE_NS.Material>(material: M, bones: { value: THREE_NS.Texture }, roots: { value: THREE_NS.Texture }, tissue: { value: THREE_NS.Texture }, marks: { value: THREE_NS.Texture }, decay?: DecayUniforms): M => {
  material.onBeforeCompile = (shader) => {
    if (decay) Object.assign(shader.uniforms, decay)
    shader.uniforms.gBones = bones
    shader.uniforms.gRoots = roots
    shader.uniforms.gTissue = tissue
    shader.uniforms.gMarks = marks
    shader.fragmentShader = MARK_DECLARATIONS + (decay ? DECAY_FRAGMENT_DECLARATIONS : '') + shader.fragmentShader.replace('void main() {', `void main() {\n${TEAR}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
if (gOpening.z > 0.015) {
  vec2 p = gOpening.xy;
  float radius = length(p) + 0.09*sin(9.0*p.x+4.0*p.y) + 0.065*cos(12.0*p.y-3.0*p.x) + 0.035*sin(27.0*p.x+15.0*p.y);
  if (radius < 1.0) discard;
  diffuseColor.rgb = mix(vec3(0.065,0.009,0.008),diffuseColor.rgb,smoothstep(1.0,1.19,radius));
}
${decay ? DECAY_COLOR : ''}
${MARK_COLOR}
${TEAR_COLOR}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.22, ${decay ? 'max(gWet, dWet)' : 'gWet'});`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${decay ? DECAY_NORMAL : ''}`)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${SKIN_DECLARATIONS}${decay ? DECAY_VERTEX_DECLARATIONS : ''}`)
      .replace('#include <skinbase_vertex>', SKIN_BASE)
      .replace('#include <skinnormal_vertex>', SKIN_NORMAL)
      .replace('#include <skinning_vertex>', decay ? SKIN_POSITION.replace('gMarkRow = gRow;', `gMarkRow = gRow;\n${DECAY_VERTEX}`) : SKIN_POSITION)
  }
  material.customProgramCacheKey = () => (decay ? 'mannequin-gpu-skin-decay' : 'mannequin-gpu-skin')
  return material
}

/** The flesh under the skin of a body: moved by the same bones, with nothing of its own lost or marked. */
const fleshMaterialOf = (THREE: Three, bones: { value: THREE_NS.Texture }, roots: { value: THREE_NS.Texture }): THREE_NS.Material => {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.78 })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.gBones = bones
    shader.uniforms.gRoots = roots
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${BONE_DECLARATIONS}`)
      .replace('#include <skinbase_vertex>', SKIN_BASE)
      .replace('#include <skinnormal_vertex>', SKIN_NORMAL)
      .replace('#include <skinning_vertex>', 'transformed = gPlace((vec4(transformed, 1.0) * gSkin).xyz, 1.0);')
  }
  material.customProgramCacheKey = () => 'mannequin-gpu-flesh'
  return material
}

/** What the shadow map draws of the bodies: the same skinning, parts lost and holes as the picture, in three's depth material (which has no colour of its own: the shader text writes one). */
const shadowMaterialOf = (THREE: Three, bones: { value: THREE_NS.Texture }, roots: { value: THREE_NS.Texture }, tissue: { value: THREE_NS.Texture }, marks: { value: THREE_NS.Texture }): THREE_NS.Material => {
  const material = skinMaterial(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), bones, roots, tissue, marks)
  const patch = material.onBeforeCompile
  material.onBeforeCompile = (shader, renderer) => {
    patch.call(material, shader, renderer)
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvec3 vColor;').replace('#include <skinning_vertex>', SKIN_POSITION)
    // the skin's steps come first here: the depth shader has them only for a displaced surface
    if (!shader.vertexShader.includes('mat4 gSkin =')) shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${SKIN_BASE}`)
  }
  material.customProgramCacheKey = () => 'mannequin-gpu-skin-shadow'
  return material
}

/** The rows of a budget's ranking (grown when the crowd grows, never per frame). */
export type BudgetScratch = { keys: Float64Array; batch: Int32Array; slot: Int32Array }
export const createBudgetScratch = (): BudgetScratch => ({ keys: new Float64Array(0), batch: new Int32Array(0), slot: new Int32Array(0) })

/** Index bits of a ranking key: the distance in millimetres above them, the candidate below. */
const KEY_SPAN = 2 ** 20

/**
 * Keeps the full level for the `budget` nearest bodies that `choose` put there, over `batches` together; the others take the next level. A body that had the full level keeps it while it
 * is among the nearest `budget + band` (a quarter of the budget, at least 2), so two bodies at about the same distance do not swap levels every frame. No allocation unless the crowd
 * grew past `scratch`.
 */
export const budgetFullLevel = (batches: readonly SkinnedBatch[], budget: number, scratch: BudgetScratch): void => {
  let n = 0
  for (const batch of batches) n += batch.count
  if (scratch.keys.length < n) {
    const size = Math.max(n, scratch.keys.length * 2, 64)
    scratch.keys = new Float64Array(size)
    scratch.batch = new Int32Array(size)
    scratch.slot = new Int32Array(size)
  }
  const { keys } = scratch
  let candidates = 0
  for (let b = 0; b < batches.length; b++) {
    const batch = batches[b]!
    for (let i = 0; i < batch.count; i++) {
      if (batch.levelOf(i) !== 0) continue
      scratch.batch[candidates] = b
      scratch.slot[candidates] = i
      keys[candidates] = Math.min(1e7, Math.round(batch.distanceOf(i) * 1000)) * KEY_SPAN + candidates
      candidates++
    }
  }
  if (candidates <= budget) return
  keys.fill(Infinity, candidates)
  keys.sort()
  const band = budget + Math.max(2, Math.ceil(budget / 4))
  // the ones that had it first, then the nearest new ones while there is room
  let kept = 0
  for (let r = 0; r < candidates; r++) {
    const c = keys[r]! % KEY_SPAN
    const batch = batches[scratch.batch[c]!]!
    if (r < band && batch.wasFull(scratch.slot[c]!)) kept++
    else scratch.batch[c] = -1 - scratch.batch[c]!
  }
  for (let r = 0; r < candidates; r++) {
    const c = keys[r]! % KEY_SPAN
    const b = scratch.batch[c]!
    if (b >= 0) continue
    if (kept < budget) {
      kept++
      continue
    }
    batches[-1 - b]!.demote(scratch.slot[c]!)
  }
}

/** What the upload reads of the renderer (three's `WebGLRenderer`). */
type UploadRenderer = Pick<THREE_NS.WebGLRenderer, 'capabilities' | 'properties' | 'state' | 'getContext'>

/** A batch of `max` bodies of the baked kind. */
export const createSkinnedBatch = (THREE: Three, baked: BakedMannequin, max: number, options: SkinnedBatchOptions = {}): SkinnedBatch => {
  const width = baked.bones * BONE_TEXELS
  const rows = Math.max(1, max)
  const data = new Float32Array(width * rows * 4)
  const texture = new THREE.DataTexture(data, width, rows, THREE.RGBAFormat, THREE.FloatType)
  texture.minFilter = THREE.NearestFilter
  texture.magFilter = THREE.NearestFilter
  texture.generateMipmaps = false
  texture.needsUpdate = true
  const bones: { value: THREE_NS.Texture } = { value: texture }
  // the root of each body: its place (x, y, z) and its turn about y, a texel a row
  const rootData = new Float32Array(rows * 4)
  const rootTexture = new THREE.DataTexture(rootData, 1, rows, THREE.RGBAFormat, THREE.FloatType)
  rootTexture.minFilter = THREE.NearestFilter
  rootTexture.magFilter = THREE.NearestFilter
  rootTexture.generateMipmaps = false
  rootTexture.needsUpdate = true
  const roots: { value: THREE_NS.Texture } = { value: rootTexture }
  // the secondary motion of each body (bounce, sway), a texel a row
  const tissueData = new Float32Array(rows * 4)
  const tissueTexture = new THREE.DataTexture(tissueData, 1, rows, THREE.RGBAFormat, THREE.FloatType)
  tissueTexture.minFilter = THREE.NearestFilter
  tissueTexture.magFilter = THREE.NearestFilter
  tissueTexture.generateMipmaps = false
  tissueTexture.needsUpdate = true
  const tissue: { value: THREE_NS.Texture } = { value: tissueTexture }
  // the marks on each body's skin, a texel each (its rest place and radius); written by a hit, never by the frame
  const markData = new Float32Array(rows * MARKS_PER_BODY * 4)
  const markTexture = new THREE.DataTexture(markData, MARKS_PER_BODY, rows, THREE.RGBAFormat, THREE.FloatType)
  markTexture.minFilter = THREE.NearestFilter
  markTexture.magFilter = THREE.NearestFilter
  markTexture.generateMipmaps = false
  markTexture.needsUpdate = true
  const marks: { value: THREE_NS.Texture } = { value: markTexture }
  const decay = options.decay ? decayUniformsOf(THREE, baked, options.decay) : undefined
  const materials = baked.signatures.map((signature) => skinMaterial(new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: signature.roughness, metalness: signature.metalness, side: signature.side }), bones, roots, tissue, marks, decay))
  const shadowMaterial = options.castShadow ? shadowMaterialOf(THREE, bones, roots, tissue, marks) : undefined
  const levelCount = Math.max(1, baked.levels.length)
  const rowLists: Float32Array[] = []
  const rowAttributes: THREE_NS.InstancedBufferAttribute[] = []
  const levels: THREE_NS.Mesh[] = []
  const levelTriangles: number[] = []
  let supported = true
  // the rows written since the last upload, of the bones, of the roots and of the motion (none: `last < first`)
  const dirty = { first: rows, last: -1, rootFirst: rows, rootLast: -1, tissueFirst: rows, tissueLast: -1 }
  let count = 0
  let uploadedBytes = 0
  let uploadedTotal = 0
  const rowBytes = width * 4 * Float32Array.BYTES_PER_ELEMENT
  const rootBytes = 4 * Float32Array.BYTES_PER_ELEMENT
  /** Sends rows `[first, last]` of a texture `texels` wide; false when three has not sent it yet (it sends it whole on its first draw). */
  const send = (renderer: UploadRenderer, target: THREE_NS.DataTexture, source: Float32Array, texels: number, first: number, last: number): boolean => {
    const own = renderer.properties.get(target) as { __webglTexture?: WebGLTexture }
    if (!own.__webglTexture) return false
    const gl = renderer.getContext() as WebGL2RenderingContext
    renderer.state.bindTexture(gl.TEXTURE_2D, own.__webglTexture)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4)
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0)
    gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0)
    gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0)
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, first, texels, last - first + 1, gl.RGBA, gl.FLOAT, source, first * texels * 4)
    return true
  }
  /** Sends the rows written among the drawn ones, once per frame before the first level draws: the bones of the bodies posed, the roots of the bodies moved, the motion that changed. */
  const upload = (renderer: UploadRenderer): void => {
    if (!renderer.capabilities.isWebGL2) {
      supported = false
      return
    }
    const last = Math.min(dirty.last, count - 1)
    if (last >= dirty.first) {
      const first = dirty.first
      // the rows written past the bodies drawn stay to send when they are drawn
      if (dirty.last > last) dirty.first = last + 1
      else {
        dirty.first = rows
        dirty.last = -1
      }
      if (send(renderer, texture, data, width, first, last)) {
        uploadedBytes += (last - first + 1) * rowBytes
        uploadedTotal += (last - first + 1) * rowBytes
      }
    }
    const rootLast = Math.min(dirty.rootLast, count - 1)
    if (rootLast >= dirty.rootFirst) {
      const first = dirty.rootFirst
      if (dirty.rootLast > rootLast) dirty.rootFirst = rootLast + 1
      else {
        dirty.rootFirst = rows
        dirty.rootLast = -1
      }
      if (send(renderer, rootTexture, rootData, 1, first, rootLast)) {
        uploadedBytes += (rootLast - first + 1) * rootBytes
        uploadedTotal += (rootLast - first + 1) * rootBytes
      }
    }
    const tissueLast = Math.min(dirty.tissueLast, count - 1)
    if (tissueLast >= dirty.tissueFirst) {
      const first = dirty.tissueFirst
      if (dirty.tissueLast > tissueLast) dirty.tissueFirst = tissueLast + 1
      else {
        dirty.tissueFirst = rows
        dirty.tissueLast = -1
      }
      if (send(renderer, tissueTexture, tissueData, 1, first, tissueLast)) {
        uploadedBytes += (tissueLast - first + 1) * rootBytes
        uploadedTotal += (tissueLast - first + 1) * rootBytes
      }
    }
  }
  const sourceAttributes = Object.entries(baked.geometry.attributes)
  for (let n = 0; n < levelCount; n++) {
    const level = baked.levels[n]
    const geometry = new THREE.InstancedBufferGeometry()
    for (const [name, attribute] of sourceAttributes) geometry.setAttribute(name, attribute)
    geometry.setIndex(level ? level.index : baked.geometry.index)
    for (const group of level ? level.groups : baked.geometry.groups) geometry.addGroup(group.start, group.count, group.materialIndex)
    const list = new Float32Array(rows)
    const attribute = new THREE.InstancedBufferAttribute(list, 1)
    attribute.setUsage(THREE.DynamicDrawUsage)
    geometry.setAttribute('gRow', attribute)
    geometry.instanceCount = 0
    geometry.boundingSphere = new THREE.Sphere()
    // the attributes are the kind's, shared with its other batches: the discard of the mesh leaves the geometry to `releaseGeometry`
    markShared(geometry)
    const mesh = new THREE.Mesh(geometry, materials)
    mesh.frustumCulled = true
    if (shadowMaterial) {
      mesh.castShadow = true
      mesh.customDepthMaterial = shadowMaterial
    }
    mesh.name = n === 0 ? 'mannequin-gpu-batch' : `mannequin-gpu-batch:level-${n}`
    mesh.raycast = () => undefined
    mesh.onBeforeRender = (renderer) => upload(renderer)
    if (shadowMaterial) mesh.onBeforeShadow = (renderer) => upload(renderer)
    if (n > 0) {
      mesh.visible = false
      levels[0]!.add(mesh)
    }
    levels.push(mesh)
    rowLists.push(list)
    rowAttributes.push(attribute)
    levelTriangles.push(level ? level.triangles : baked.triangles)
  }
  const mesh = levels[0]!
  /** The open chests of the bodies a side of it came off, and of those sides: a mesh a side and a face, made the first time one is torn. */
  const chests: { mesh: THREE_NS.Mesh<THREE_NS.InstancedBufferGeometry>; rows: THREE_NS.InstancedBufferAttribute; drawn: number }[] = []
  let fleshMaterial: THREE_NS.Material | undefined
  const chestAt = (key: number): (typeof chests)[number] => {
    const made = chests[key]
    if (made) return made
    const side = key < 2 ? 'L' : 'R'
    const rim = chestRimOf(baked.chest, side, baked.geometry, (baked.levels[0]?.index ?? baked.geometry.index!).array)
    const geometry = rim ? chestFleshGeometry(THREE, baked.chest, rim, baked.geometry, side, key % 2 === 1) : new THREE.InstancedBufferGeometry()
    const rowsOf = new THREE.InstancedBufferAttribute(new Float32Array(rows), 1)
    rowsOf.setUsage(THREE.DynamicDrawUsage)
    geometry.setAttribute('gRow', rowsOf)
    geometry.instanceCount = 0
    const flesh = new THREE.Mesh(geometry, (fleshMaterial ??= fleshMaterialOf(THREE, bones, roots)))
    flesh.name = `mannequin-gpu-chest:${side}${key % 2 === 1 ? ':part' : ''}`
    flesh.frustumCulled = false
    flesh.raycast = () => undefined
    flesh.onBeforeRender = (renderer) => upload(renderer)
    mesh.add(flesh)
    return (chests[key] = { mesh: flesh, rows: rowsOf, drawn: 0 })
  }
  const buildChests = (): void => {
    for (const chest of chests) if (chest) chest.drawn = 0
    for (let i = 0; i < count; i++) {
      const missing = tissueData[i * 4 + 2]!
      // the two sides are the highest bits there are
      if (missing < MISSING.SIDE_L) continue
      const face = missing & SHOW_ONLY_PARTS ? 1 : 0
      for (let side = 0; side < 2; side++) {
        if (!(missing & (side ? MISSING.SIDE_R : MISSING.SIDE_L))) continue
        const chest = chestAt(side * 2 + face)
        chest.rows.array[chest.drawn++] = i
      }
    }
    for (const chest of chests) {
      if (!chest) continue
      chest.mesh.geometry.instanceCount = chest.drawn
      chest.mesh.visible = chest.drawn > 0
      chest.rows.needsUpdate = chest.drawn > 0
    }
  }
  const extended = { position: new Float64Array(baked.bones * 3), orientation: new Float64Array(baked.bones * 4) }
  const joints = baked.bones - baked.helpers.length
  const rowFloats = baked.bones * BONE_FLOATS
  const places = new Float64Array(rows * 3)
  // each row's level (`fresh`: none yet, chosen without the band), its distance to the view, whether it is still and had the full level; the bodies of each level in the last commit
  const levelOf = new Uint8Array(rows)
  const fresh = new Uint8Array(rows).fill(1)
  const distance = new Float64Array(rows)
  const still = new Uint8Array(rows)
  const hadFull = new Uint8Array(rows)
  const ownBudget = options.fullBudget ?? FULL_LEVEL_BUDGET
  const scratch = createBudgetScratch()
  const self: SkinnedBatch[] = []
  const perLevel: number[] = new Array<number>(levelCount).fill(0)
  const thresholds = LEVEL_DISTANCES.slice(0, levelCount - 1)
  const markDirty = (slot: number): void => {
    if (slot < dirty.first) dirty.first = slot
    if (slot > dirty.last) dirty.last = slot
  }
  const markRoot = (slot: number): void => {
    if (slot < dirty.rootFirst) dirty.rootFirst = slot
    if (slot > dirty.rootLast) dirty.rootLast = slot
  }
  const markTissue = (slot: number): void => {
    if (slot < dirty.tissueFirst) dirty.tissueFirst = slot
    if (slot > dirty.tissueLast) dirty.tissueLast = slot
  }
  /** Writes body `slot`'s secondary motion; a still body keeps it at zero and sends nothing. */
  const writeTissue = (slot: number, bounce: number, sway: number, missing: number): void => {
    const o = slot * 4
    if (tissueData[o] === Math.fround(bounce) && tissueData[o + 1] === Math.fround(sway) && tissueData[o + 2] === missing) return
    tissueData[o] = bounce
    tissueData[o + 1] = sway
    tissueData[o + 2] = missing
    markTissue(slot)
  }
  const partOf = baked.geometry.getAttribute('gPart').array
  const cutOf = baked.geometry.getAttribute('gCut').array
  /** The shader's `gTear`, for a ray. */
  const isPartOff = (slot: number, vertex: number): boolean => {
    const missing = tissueData[slot * 4 + 2]!
    const held = partOf[vertex]!
    const lost = missing & held
    const isPiece = (missing & SHOW_ONLY_PARTS) !== 0
    const along = cutOf[vertex * 3]!
    let isPast = (lost & HELMET_OFF) !== 0 || ((lost & LIMB_PARTS) !== 0 && along > 0) || ((lost & MISSING.JAW) !== 0 && cutOf[vertex * 3 + 1]! > 0)
    const limb = LIMBS_HELD.find(({ whole }) => (held & whole) !== 0)
    const flank = held & (MISSING.ARM_L | HELD_SIDE.L) ? MISSING.SIDE_L : held & (MISSING.ARM_R | HELD_SIDE.R) ? MISSING.SIDE_R : 0
    if (missing & flank) {
      if (!limb) return along > 0 !== isPiece
      return !isPiece || along > ((missing & limb.whole) !== 0 ? 0 : (missing & limb.mid) !== 0 ? limb.lines[0] : (missing & limb.end) !== 0 ? limb.lines[1] : Infinity)
    }
    if (limb) {
      const isWhole = (missing & limb.whole) !== 0, isMid = (missing & limb.mid) !== 0, isEnd = (missing & limb.end) !== 0
      if (!isWhole && (isMid || isEnd)) isPast ||= along > (isMid ? limb.lines[0] : limb.lines[1])
      if (isPiece && ((isWhole && isMid && along > limb.lines[0]) || ((isWhole || isMid) && isEnd && along > limb.lines[1]))) return true
    }
    return isPast !== isPiece
  }
  /** Writes body `slot`'s root (its place and turn) and keeps its place for the levels' culling. */
  const writeRoot = (slot: number, place: skinning.BodyPlace): void => {
    const y = place.y ?? 0
    const o = slot * 4
    if (rootData[o] === Math.fround(place.x) && rootData[o + 1] === Math.fround(y) && rootData[o + 2] === Math.fround(place.z) && rootData[o + 3] === Math.fround(place.yaw)) return
    rootData[o] = place.x
    rootData[o + 1] = y
    rootData[o + 2] = place.z
    rootData[o + 3] = place.yaw
    places[slot * 3] = place.x
    places[slot * 3 + 1] = y
    places[slot * 3 + 2] = place.z
    markRoot(slot)
  }
  /** The level by distance (the band around each threshold from the level it had: a still body's is one above), then one more when still. */
  const levelAt = (slot: number, view: BatchView): number => {
    const d = Math.hypot(places[slot * 3]! - view.x, places[slot * 3 + 2]! - view.z)
    distance[slot] = d
    let level = levelOf[slot]!
    if (fresh[slot]) {
      level = 0
      while (level < thresholds.length && d > thresholds[level]!) level++
    } else {
      if (still[slot] && level > 0) level--
      while (level > 0 && d < thresholds[level - 1]! * (1 - LEVEL_HYSTERESIS)) level--
      while (level < thresholds.length && d > thresholds[level]! * (1 + LEVEL_HYSTERESIS)) level++
    }
    return still[slot] ? Math.min(thresholds.length, level + 1) : level
  }
  const batch: SkinnedBatch = {
    mesh,
    levels,
    max: rows,
    get count() {
      return count
    },
    perLevel,
    get drawCalls() {
      return mesh.visible ? perLevel.reduce((calls, n) => calls + (n > 0 ? baked.signatures.length : 0), 0) : 0
    },
    get triangles() {
      return perLevel.reduce((sum, n, level) => sum + n * levelTriangles[level]!, 0)
    },
    get uploadedBytes() {
      return uploadedBytes
    },
    get uploadedTotal() {
      return uploadedTotal
    },
    get supported() {
      return supported
    },
    set(slot, posed, place, motion, missing = 0) {
      if (slot < 0 || slot >= rows) return
      skinning.extendPose(posed, joints, baked.helpers, extended)
      // a row is `width` texels of 4 numbers: exactly the 12 numbers of each bone in order, in the body's own frame (its root takes it to its place)
      skinning.packBones(baked.bind, extended, skinning.ORIGIN, data, slot * rowFloats)
      markDirty(slot)
      writeRoot(slot, place)
      writeTissue(slot, motion?.bounce ?? 0, motion?.sway ?? 0, missing)
    },
    move(slot, place) {
      if (slot < 0 || slot >= rows) return
      writeRoot(slot, place)
    },
    copy(from, to) {
      if (from < 0 || from >= rows || to < 0 || to >= rows || from === to) return
      data.copyWithin(to * rowFloats, from * rowFloats, (from + 1) * rowFloats)
      places.copyWithin(to * 3, from * 3, from * 3 + 3)
      rootData.copyWithin(to * 4, from * 4, from * 4 + 4)
      markRoot(to)
      tissueData.copyWithin(to * 4, from * 4, from * 4 + 4)
      markTissue(to)
      const markFloats = MARKS_PER_BODY * 4
      const hasMarks = markData[from * markFloats + 3]! > 0 || markData[to * markFloats + 3]! > 0
      markData.copyWithin(to * markFloats, from * markFloats, (from + 1) * markFloats)
      if (hasMarks) markTexture.needsUpdate = true
      levelOf[to] = levelOf[from]!
      fresh[to] = fresh[from]!
      still[to] = still[from]!
      hadFull[to] = hadFull[from]!
      fresh[from] = 1
      still[from] = 0
      markDirty(to)
    },
    setDecayShare(share) {
      if (!decay || !options.decay) return
      const { amount, filth = 1, gaunt = 0, tone } = options.decay
      const [state, rot, skin] = [decay.gState.value as THREE_NS.Vector3, decay.gDecay.value as THREE_NS.Vector2, decay.gTone.value as THREE_NS.Vector4]
      state.x = filth * share
      state.y = gaunt * share
      rot.x = amount * share
      skin.w = (tone?.share ?? 0) * share
    },
    setMarks(slot, list) {
      if (slot < 0 || slot >= rows) return
      const first = slot * MARKS_PER_BODY * 4
      if (list.length === 0 && markData[first + 3] === 0) return
      markData.fill(0, first, first + MARKS_PER_BODY * 4)
      list.slice(-MARKS_PER_BODY).forEach((mark, n) => markData.set([mark.x, mark.y, mark.z, mark.radius], first + n * 4))
      markTexture.needsUpdate = true
    },
    restHitOf(slot, ray) {
      if (slot < 0 || slot >= rows) return null
      const hit = restHitOf({ geometry: baked.geometry, index: baked.levels[Math.min(1, baked.levels.length - 1)]?.index ?? baked.geometry.index!, bones: data, boneOffset: slot * rowFloats, root: rootData, rootOffset: slot * 4, ray, isOff: (vertex) => isPartOff(slot, vertex) })
      const joints = baked.bones - baked.helpers.length
      // a helper bone moves with the joint it follows
      return hit && hit.bone >= joints ? { ...hit, bone: baked.helpers[hit.bone - joints]!.child } : hit
    },
    setStill(slot, is) {
      if (slot >= 0 && slot < rows) still[slot] = is ? 1 : 0
    },
    commit(next, view) {
      batch.choose(next, view)
      if (view && Number.isFinite(ownBudget)) budgetFullLevel(self, ownBudget, scratch)
      batch.build()
    },
    choose(next, view) {
      count = Math.max(0, Math.min(rows, next))
      uploadedBytes = 0
      for (let i = 0; i < count; i++) {
        hadFull[i] = !fresh[i] && levelOf[i] === 0 ? 1 : 0
        levelOf[i] = view ? levelAt(i, view) : 0
        fresh[i] = 0
      }
      for (let i = count; i < rows && !fresh[i]; i++) fresh[i] = 1
    },
    levelOf: (slot) => levelOf[slot]!,
    distanceOf: (slot) => distance[slot]!,
    wasFull: (slot) => hadFull[slot] === 1,
    demote(slot) {
      if (levelOf[slot] === 0 && levelCount > 1) levelOf[slot] = 1
    },
    build() {
      perLevel.fill(0)
      buildChests()
      for (let i = 0; i < count; i++) {
        const level = levelOf[i]!
        rowLists[level]![perLevel[level]!] = i
        perLevel[level]!++
      }
      for (let n = 0; n < levelCount; n++) {
        const drawn = perLevel[n]!
        const level = levels[n]!
        const geometry = level.geometry as THREE_NS.InstancedBufferGeometry
        geometry.instanceCount = drawn
        if (n > 0) level.visible = drawn > 0
        if (drawn === 0) continue
        const attribute = rowAttributes[n]!
        attribute.clearUpdateRanges()
        attribute.addUpdateRange(0, drawn)
        attribute.needsUpdate = true
        // the sphere around the places of the level's bodies, with a body's reach
        const list = rowLists[n]!
        let minX = Infinity
        let minY = Infinity
        let minZ = Infinity
        let maxX = -Infinity
        let maxY = -Infinity
        let maxZ = -Infinity
        for (let k = 0; k < drawn; k++) {
          const i = list[k]!
          const x = places[i * 3]!
          const y = places[i * 3 + 1]!
          const z = places[i * 3 + 2]!
          minX = Math.min(minX, x)
          minY = Math.min(minY, y)
          minZ = Math.min(minZ, z)
          maxX = Math.max(maxX, x)
          maxY = Math.max(maxY, y)
          maxZ = Math.max(maxZ, z)
        }
        const sphere = geometry.boundingSphere
        if (!sphere) continue
        sphere.center.set((minX + maxX) / 2, (minY + maxY) / 2 + 0.9, (minZ + maxZ) / 2)
        sphere.radius = Math.hypot(maxX - minX, maxY - minY, maxZ - minZ) / 2 + BODY_REACH
      }
    },
    dispose() {
      // the materials go with the meshes (CLAUDE.md §8); the bone texture is a uniform, not a map the walk finds; the geometries are the kind's (see `releaseGeometry`)
      discardObject3D(mesh)
      shadowMaterial?.dispose()
      texture.dispose()
      rootTexture.dispose()
      tissueTexture.dispose()
      markTexture.dispose()
      for (const level of levels) {
        if (options.releaseGeometry) options.releaseGeometry(level.geometry)
        else level.geometry.dispose()
      }
    },
  }
  self.push(batch)
  return batch
}
