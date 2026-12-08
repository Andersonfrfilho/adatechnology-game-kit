import type { Color, Material, MeshLambertMaterial, MeshPhongMaterial, MeshStandardMaterial, WebGLProgramParametersWithUniforms } from 'three'

import type { ThreeLib } from './three-lib'

/** The mortar a masonry material draws: its colour `0xRRGGBB` and the width of one brick's half of a joint, metres. */
export type MasonryJoints = { readonly color: number; readonly half: number }

/** The three.js a masonry material needs. */
export type MasonryMaterialThree = Pick<ThreeLib, 'Color'>

const PROGRAM_KEY = 'masonry-joints'

const VERTEX_DECLARATION = /* glsl */ `varying vec2 vMasonryUv;
void main() {`

const VERTEX_UV = /* glsl */ `#include <uv_vertex>
	vMasonryUv = uv;`

const FRAGMENT_DECLARATION = /* glsl */ `uniform vec3 masonryJointColor;
uniform float masonryJointHalf;
varying vec2 vMasonryUv;
void main() {`

// each face of a box runs 0..1 in u and v: the screen derivatives of the position and of the uv give the metres one unit of u and of v span on the face, so the
// band is as wide in metres on every brick, whatever its size
const FRAGMENT_JOINT = /* glsl */ `#include <color_fragment>
	vec3 masonryDx = dFdx( vViewPosition );
	vec3 masonryDy = dFdy( vViewPosition );
	vec2 masonryUvDx = dFdx( vMasonryUv );
	vec2 masonryUvDy = dFdy( vMasonryUv );
	float masonryDet = masonryUvDx.x * masonryUvDy.y - masonryUvDx.y * masonryUvDy.x;
	vec3 masonryAlongU = ( masonryDx * masonryUvDy.y - masonryDy * masonryUvDx.y ) / masonryDet;
	vec3 masonryAlongV = ( masonryDy * masonryUvDx.x - masonryDx * masonryUvDy.x ) / masonryDet;
	vec2 masonryEdge = min( vMasonryUv, 1.0 - vMasonryUv ) * vec2( length( masonryAlongU ), length( masonryAlongV ) );
	float masonryToEdge = min( masonryEdge.x, masonryEdge.y );
	float masonryBlur = fwidth( masonryToEdge );
	float masonryJoint = abs( masonryDet ) > 1e-12 ? 1.0 - smoothstep( masonryJointHalf - masonryBlur, masonryJointHalf + masonryBlur, masonryToEdge ) : 0.0;
	diffuseColor.rgb = mix( diffuseColor.rgb, masonryJointColor, masonryJoint );`

/** The shader of a masonry material: the brick's colour, and the mortar in a band `half` wide along every edge of each face. */
function patchShader(shader: WebGLProgramParametersWithUniforms, color: Color, half: number): void {
  shader.uniforms.masonryJointColor = { value: color }
  shader.uniforms.masonryJointHalf = { value: half }
  shader.vertexShader = shader.vertexShader.replace('void main() {', VERTEX_DECLARATION).replace('#include <uv_vertex>', VERTEX_UV)
  shader.fragmentShader = shader.fragmentShader.replace('void main() {', FRAGMENT_DECLARATION).replace('#include <color_fragment>', FRAGMENT_JOINT)
}

/** Gives `copy` (a clone of `source` by three, which drops them) the hooks of `source`: its shader patches, chained, and this same `clone`. */
function keepHooks(copy: Material, source: Material): void {
  const plainClone = Object.getPrototypeOf(copy).clone as (this: Material) => Material
  copy.onBeforeCompile = source.onBeforeCompile
  copy.customProgramCacheKey = source.customProgramCacheKey
  copy.clone = (): Material => {
    const next = plainClone.call(copy)
    keepHooks(next, copy)
    return next
  }
}

/**
 * Makes `material` draw masonry: each brick is drawn over half of every joint round it, and the material draws that half of the joint in mortar along the edges of
 * each face, so the bricks meet with no gap between them and still show their joints. The patch is chained after the ones `material` already has, and its clones
 * keep them all (three's `clone()` drops `onBeforeCompile`), so a brick the destruction renderer gives its own material keeps its joints. Returns `material`.
 */
export function withMasonryJoints<M extends MeshStandardMaterial | MeshLambertMaterial | MeshPhongMaterial>(THREE: MasonryMaterialThree, material: M, joints: MasonryJoints): M {
  const color = new THREE.Color(joints.color)
  const previous = material.onBeforeCompile
  const previousKey = material.customProgramCacheKey
  material.onBeforeCompile = function patchMasonry(this: M, shader, renderer) {
    previous.call(this, shader, renderer)
    patchShader(shader, color, joints.half)
  }
  material.customProgramCacheKey = () => `${previousKey.call(material)}|${PROGRAM_KEY}`
  material.userData.masonryJoints = joints
  keepHooks(material, material)
  return material
}

/** Whether `material` draws masonry joints (`withMasonryJoints`). */
export function hasMasonryJoints(material: Material): boolean {
  return material.userData.masonryJoints !== undefined
}
