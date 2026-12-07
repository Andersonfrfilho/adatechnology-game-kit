import { KEEP_PAST_FAR } from './past-far'

/**
 * The soft round point sprite of the game's sprite kinds (moved verbatim from the destruction renderer's particles), cut at the faces of the walls it
 * reaches (`SpriteKindPool.cuts`): the part of its square behind a face is not drawn, so smoke against a wall flattens on it and shows nothing on the other side.
 * A point is drawn at its middle's depth, so without the cut the half of a big square next to a wall that goes away from the eye passes the depth test.
 */
export const SPRITE_VERTEX = `
uniform float uScale;
uniform float uHalfHeight;
attribute float size;
attribute float alpha;
attribute vec3 pcolor;
attribute vec4 cutA;
attribute vec4 cutB;
attribute vec4 cutC;
varying float vAlpha;
varying vec3 vColor;
varying vec4 vCutA;
varying vec4 vCutB;
varying vec4 vCutC;
varying vec3 vMiddle;
varying float vPixel;
varying float vSize;
void main() {
  vAlpha = alpha;
  vColor = pcolor;
  vCutA = cutA;
  vCutB = cutB;
  vCutC = cutC;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = min(size * uScale / max(0.1, -mv.z), 256.0);
  gl_Position = projectionMatrix * mv;
  ${KEEP_PAST_FAR}
  vSize = gl_PointSize;
  vMiddle = (modelMatrix * vec4(position, 1.0)).xyz;
  // metres one pixel spans at the sprite's depth: the lens's focal length in pixels is projectionMatrix[1][1] times half the drawing height
  vPixel = max(0.0, -mv.z) / max(1e-6, projectionMatrix[1][1] * uHalfHeight);
}`

export const SPRITE_FRAGMENT = `
varying float vAlpha;
varying vec3 vColor;
varying vec4 vCutA;
varying vec4 vCutB;
varying vec4 vCutC;
varying vec3 vMiddle;
varying float vPixel;
varying float vSize;
void main() {
  // where this fragment of the square is in the world: the square faces the eye, across the view's right and up (rows of viewMatrix), point y going down
  vec2 off = (gl_PointCoord - vec2(0.5)) * vec2(1.0, -1.0) * vSize;
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 p = vMiddle + (right * off.x + up * off.y) * vPixel;
  if (dot(p, vCutA.xyz) < vCutA.w || dot(p, vCutB.xyz) < vCutB.w || dot(p, vCutC.xyz) < vCutC.w) discard;
  float d = length(gl_PointCoord - vec2(0.5)) * 2.0;
  float a = (1.0 - smoothstep(0.35, 1.0, d)) * vAlpha;
  if (a < 0.004) discard;
  gl_FragColor = vec4(vColor, a);
}`
