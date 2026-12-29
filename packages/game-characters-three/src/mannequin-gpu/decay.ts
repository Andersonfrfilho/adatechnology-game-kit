import { BLOOD } from '@adatechnology/game-contracts'
import type { THREE_NS, Three } from '../three'

/**
 * A dead body's skin and clothes, for a kind of body drawn on the GPU: what lies on the surface is worked out per pixel in the body's rest pose, so it moves with the skin and costs no
 * texture. The skin is blotched, veined and hollowed at the eyes and cheeks, with open wounds down to the muscle and the bone; the clothes stand off the body, creased, filthy and ripped;
 * the hair falls out in patches; blood runs from the mouth down the front and is on the hands. Design values, no source: none measures an undead.
 */
export type Decay = {
  /** 0 a fresh body, 1 a rotten one. */
  readonly amount: number
  /** Where its wounds, rips and stains are. */
  readonly seed: number
  /** Its open wounds (default 5, at most `MAXIMUM_WOUNDS`). */
  readonly wounds?: number
  /** Where the first of them is (default by the seed): 0 the face, 1 the neck, 2 an arm, 3 the trunk, 4 a leg. */
  readonly firstWound?: number
  /** Dirt and tears of its clothes: 0 those of someone who turned minutes ago, 1 (default) in rags. */
  readonly filth?: number
  /** Skin on bone: 0 (default) flesh on it, 1 the ribs show, the hair is nearly gone and the cloth hangs. */
  readonly gaunt?: number
  /** The share of these bodies that come with blood round the mouth (default 0); the others get it when they feed (`FED`). */
  readonly fed?: number
  /** The colours of its open flesh and of the blood dried on it. */
  readonly blood?: { readonly fresh: number; readonly dry: number }
  /** The colour the skin goes to and how far (0 to 1). */
  readonly tone?: { readonly color: number; readonly share: number }
}

/** In a body's missing bits: it has fed, there is blood from its mouth down its front. */
export const FED = 8192
/** In a body's missing bits: its helmet is gone. */
export const HELMET_OFF = 4096

/** What a vertex of a baked body is part of (the `gFlesh` attribute). */
export const FLESH = { SKIN: 0, UPPER: 1, LOWER: 2, HAIR: 3, OTHER: 4, WORN: 5 } as const
/** Points of a baked body in its rest pose, for what is drawn by place. */
/** In a body's bits as it is drawn (where the store has its broken bones, which no skin shows): the eyes it lost. */
export const EYE_OFF = { L: 32, R: 64 } as const
export type BodyLandmarks = { readonly eyes: readonly [V3, V3]; readonly mouth: V3; readonly neck: V3; readonly wrists: readonly [V3, V3]; readonly ankleHeight: number; readonly hipHeight: number }
type V3 = readonly [number, number, number]

export const MAXIMUM_WOUNDS = 8
const DEFAULT_WOUNDS = 5
/** Smallest and largest radius of a wound, metres. */
const WOUND_RADIUS = [0.022, 0.05] as const

/** Where the dead are bitten and torn: a face, a neck, the arms raised against it, the trunk, a thigh. As shares of the body between the landmarks. */
const isWoundPlace = (kind: number, x: number, y: number, z: number, marks: BodyLandmarks): boolean => {
  const { neck, mouth, eyes } = marks
  if (kind === 0) return y > mouth[1] - 0.03 && y < eyes[0][1] + 0.05 && z > neck[2] + 0.03 && Math.abs(x) > 0.02 && Math.hypot(x - Math.sign(x) * Math.abs(eyes[0][0]), y - eyes[0][1]) > 0.035
  if (kind === 1) return y > neck[1] - 0.03 && y < mouth[1] - 0.05 && Math.abs(x) > 0.025 && Math.abs(x) < 0.12
  if (kind === 2) return Math.abs(x) > Math.abs(marks.wrists[0][0]) * 0.75 && y > marks.wrists[0][1] + 0.05 && y < neck[1] - 0.12
  if (kind === 3) return y > neck[1] * 0.68 && y < neck[1] - 0.1 && Math.abs(x) < 0.16 && z > neck[2]
  return y > marks.ankleHeight + 0.2 && y < neck[1] * 0.55 && Math.abs(x) > 0.05
}
const PLACES = 5
/** A bite on a hand or on the top of a bare foot: how many of the dead have one, how wide it is (m). It opens the skin and leaves the hand whole. Design values. */
const BITTEN = { hand: 0.4, foot: 0.25, radius: [0.017, 0.026] } as const
const isBittenEnd = (end: 'hand' | 'foot', x: number, y: number, z: number, { wrists: [wrist], ankleHeight, neck }: BodyLandmarks): boolean =>
  end === 'hand' ? Math.abs(x) > Math.abs(wrist[0]) * 0.8 && y < wrist[1] - 0.025 && y > wrist[1] - 0.08 : y < ankleHeight && y > 0.035 && z > neck[2] + 0.05
/** How far below the hips' joints the shirt hangs over the trousers, metres. */
const SHIRT_TAIL = 0.05

const createDraw = (seed: number): (() => number) => {
  let state = (seed * 2654435761) >>> 0 || 1
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
}

/** How far cloth stands off the body under a boot or a vest, of what it does loose. */
const CLOSE_FIT = 0.12

export type DecayUniforms = Readonly<Record<'gState' | 'gTone' | 'gFresh' | 'gDry' | 'gDecay' | 'gEyeL' | 'gEyeR' | 'gMouth' | 'gNeck' | 'gWristL' | 'gWristR' | 'gBareSkin' | 'gShirt' | 'gWounds', { value: unknown }>>

/** What the decay reads of a baked body (`BakedMannequin`). */
type DecayedBody = { readonly geometry: THREE_NS.BufferGeometry; readonly skin: THREE_NS.Color; readonly shirt: THREE_NS.Color | null; readonly landmarks: BodyLandmarks; readonly isWorn: boolean }

export const decayUniformsOf = (THREE: Three, baked: DecayedBody, decay: Decay): DecayUniforms => {
  const { landmarks } = baked
  const draw = createDraw(decay.seed + 1)
  const position = baked.geometry.getAttribute('position') as THREE_NS.BufferAttribute
  const flesh = baked.geometry.getAttribute('gFlesh') as THREE_NS.BufferAttribute
  const candidates: number[][] = Array.from({ length: PLACES }, () => [])
  for (let v = 0; v < position.count; v++) {
    if (flesh.getX(v) > FLESH.LOWER) continue
    for (let kind = 0; kind < PLACES; kind++) if (isWoundPlace(kind, position.getX(v), position.getY(v), position.getZ(v), landmarks)) candidates[kind]!.push(v)
  }
  const count = Math.min(MAXIMUM_WOUNDS, decay.wounds ?? DEFAULT_WOUNDS)
  const drawn = Math.floor(draw() * PLACES)
  const first = decay.firstWound ?? drawn
  const wounds = Array.from({ length: MAXIMUM_WOUNDS }, (_, n) => {
    const list = candidates[(first + n) % PLACES]!
    if (n >= count || list.length === 0) return new THREE.Vector4(0, -100, 0, 1)
    const v = list[Math.floor(draw() * list.length)]!
    const isFace = (first + n) % PLACES < 2
    const radius = WOUND_RADIUS[0] + (WOUND_RADIUS[1] - WOUND_RADIUS[0]) * draw() * (isFace ? 0.35 : 1)
    return new THREE.Vector4(position.getX(v), position.getY(v), position.getZ(v), radius)
  })
  // the bites on the hands and the feet: from draws of their own, after the others
  const drawEnd = createDraw(decay.seed + 4801)
  let next = count
  for (const end of ['hand', 'foot'] as const) {
    const [isBitten, where, size] = [drawEnd() < BITTEN[end], drawEnd(), drawEnd()]
    if (!isBitten || next >= MAXIMUM_WOUNDS) continue
    const list: number[] = []
    for (let v = 0; v < position.count; v++) if (flesh.getX(v) === FLESH.SKIN && isBittenEnd(end, position.getX(v), position.getY(v), position.getZ(v), landmarks)) list.push(v)
    if (list.length === 0) continue
    const v = list[Math.floor(where * list.length)]!
    wounds[next++]!.set(position.getX(v), position.getY(v), position.getZ(v), BITTEN.radius[0] + (BITTEN.radius[1] - BITTEN.radius[0]) * size)
  }
  const at = (point: V3): { value: unknown } => ({ value: new THREE.Vector3(...point) })
  return {
    gState: { value: new THREE.Vector3(decay.filth ?? 1, decay.gaunt ?? 0, baked.isWorn ? CLOSE_FIT : 1) },
    gTone: { value: new THREE.Vector4(...new THREE.Color(decay.tone?.color ?? 0).toArray(), decay.tone?.share ?? 0) },
    gFresh: { value: new THREE.Color(decay.blood?.fresh ?? BLOOD.fresh.thin) },
    gDry: { value: new THREE.Color(decay.blood?.dry ?? BLOOD.fresh.dry) },
    gDecay: { value: new THREE.Vector2(decay.amount, (decay.seed % 97) * 1.37) },
    gEyeL: at(landmarks.eyes[0]), gEyeR: at(landmarks.eyes[1]), gMouth: at(landmarks.mouth), gNeck: at(landmarks.neck), gWristL: at(landmarks.wrists[0]), gWristR: at(landmarks.wrists[1]),
    gBareSkin: { value: new THREE.Color().copy(baked.skin) },
    gShirt: { value: new THREE.Vector4(...(baked.shirt ? baked.shirt.toArray() : [0, 0, 0] as const), baked.shirt ? landmarks.hipHeight - SHIRT_TAIL : 100) },
    gWounds: { value: wounds },
  }
}

const NOISE = `
uniform vec2 gDecay; uniform vec3 gState; uniform vec4 gTone; uniform vec3 gFresh; uniform vec3 gDry;
uniform vec3 gEyeL; uniform vec3 gEyeR; uniform vec3 gMouth; uniform vec3 gNeck; uniform vec3 gWristL; uniform vec3 gWristR; uniform vec3 gBareSkin; uniform vec4 gShirt;
uniform vec4 gWounds[${MAXIMUM_WOUNDS}];
float dHash(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float dNoise(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(dHash(i), dHash(i + vec3(1,0,0)), f.x), mix(dHash(i + vec3(0,1,0)), dHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(dHash(i + vec3(0,0,1)), dHash(i + vec3(1,0,1)), f.x), mix(dHash(i + vec3(0,1,1)), dHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float dFbm(vec3 p) { return 0.53 * dNoise(p) + 0.3 * dNoise(p * 2.1 + 7.3) + 0.17 * dNoise(p * 4.3 + 3.1); }
/** Above 0 where the shirt hangs over the trousers. */
float dTail(vec3 p) { return p.y - gShirt.w - 0.05 * (dNoise(vec3(p.x * 14.0, gDecay.y, p.z * 14.0)) - 0.5); }
/** Above the shirt's neckline, lower in front. */
float dCollar(vec3 p) { return p.y - (gNeck.y - 0.012 - 0.075 * smoothstep(0.0, 0.07, p.z - gNeck.z) * (1.0 - smoothstep(0.03, 0.1, abs(p.x)))); }
`

export const DECAY_VERTEX_DECLARATIONS = `attribute float gFlesh;
flat varying float gFleshOf; flat varying float gFed; flat varying vec2 gEyeless;
${NOISE}`

/** The clothes stand off the body, the cheeks and the wounds sink in. Before the skinning, on the rest pose. */
export const DECAY_VERTEX = `
gFleshOf = gFlesh;
gFed = (int(texelFetch(gTissue, ivec2(0, int(gRow)), 0).z) & ${FED}) != 0 ? 1.0 : 0.0;
{
  int lost = int(texelFetch(gTissue, ivec2(0, int(gRow)), 0).z);
  gEyeless = vec2((lost & ${EYE_OFF.L}) != 0 ? 1.0 : 0.0, (lost & ${EYE_OFF.R}) != 0 ? 1.0 : 0.0);
  // an eye that is gone leaves its socket: what is left of it lies at the bottom
  bool isLeft = distance(gRest, gEyeL) < distance(gRest, gEyeR);
  vec3 eye = isLeft ? gEyeL : gEyeR;
  if (gFlesh > 3.5 && gFlesh < 4.5 && distance(gRest, eye) < 0.022 && (isLeft ? gEyeless.x : gEyeless.y) > 0.5) transformed += (eye - gRest) * 0.35 - vec3(0.0, 0.0, 0.008);
}
if (gFlesh < 2.5) {
  float off = 0.0;
  if (gFlesh > 0.5) {
    float loose = 0.5 + dNoise(gRest * vec3(11.0, 5.0, 11.0) + gDecay.y);
    off = (gFlesh < 1.5 ? 0.013 * smoothstep(0.004, -0.03, dCollar(gRest)) : mix(0.006, 0.013, smoothstep(-0.004, 0.004, dTail(gRest)))) * loose * gState.z * gCut.z; // shirt and trousers by as much where they meet, and nothing where the cloth meets the skin, or the body opens there
  } else {
    vec3 q = vec3(abs(gRest.x), gRest.yz) - vec3(abs(gEyeL.x) * 1.35, mix(gMouth.y, gEyeL.y, 0.3), gEyeL.z - 0.012);
    off -= 0.0065 * (gDecay.x + 0.35 * gState.y) * (1.0 - smoothstep(0.008, 0.032, length(q)));
  }
  // the flesh goes from the trunk and the limbs; a finger, a toe or a lip has none to lose
  float bony = min(distance(gRest, gWristL), distance(gRest, gWristR));
  off -= 0.007 * gState.y * smoothstep(0.16, 0.24, bony) * smoothstep(0.12, 0.2, gRest.y) * (1.0 - smoothstep(gNeck.y - 0.02, gNeck.y + 0.03, gRest.y));
  for (int n = 0; n < ${MAXIMUM_WOUNDS}; n++) off -= min(0.2 * gWounds[n].w, bony < 0.21 && gRest.y < gWristL.y ? 0.0015 : 1.0) * (1.0 - smoothstep(0.25, 0.8, distance(gRest, gWounds[n].xyz) / gWounds[n].w));
  transformed += normalize(normal) * off;
}
`

export const DECAY_FRAGMENT_DECLARATIONS = `flat varying float gFleshOf; flat varying float gFed; flat varying vec2 gEyeless;
${NOISE}`

/** Colours the pixel, and leaves its height (metres, for the bump) and its wetness. */
export const DECAY_COLOR = `
float dHeight = 0.0;
float dWet = 0.0;
if (gFleshOf > 3.5) {
  vec3 e = gRest - (distance(gRest, gEyeL) < distance(gRest, gEyeR) ? gEyeL : gEyeR);
  if (gFleshOf > 4.5) {
    float mud = smoothstep(0.35, 0.65, 0.75 * dFbm(gRest * 7.0 + gDecay.y) + 0.25 * dFbm(gRest * 34.0));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.06, 0.047, 0.034), 0.75 * gState.x * mud);
  } else if (length(e) < 0.022) {
    bool isLeft = distance(gRest, gEyeL) < distance(gRest, gEyeR);
    float speck = dNoise(gRest * 420.0);
    if ((isLeft ? gEyeless.x : gEyeless.y) > 0.5) {
      diffuseColor.rgb = mix(vec3(0.02, 0.003, 0.003), vec3(0.11, 0.012, 0.010), speck * speck);
      dWet = 0.6;
    } else {
      // bloodshot in the newly dead, then clouded over: the sight goes out of it, the shape of it stays
      float milk = smoothstep(0.15, 0.7, gDecay.x);
      float across = length(e.xy);
      float threads = smoothstep(0.80, 0.97, 1.0 - abs(2.0 * dNoise(vec3(atan(e.y, e.x) * 5.0, across * 260.0, gDecay.y)) - 1.0)) * smoothstep(0.0045, 0.0095, across);
      vec3 ball = mix(vec3(0.40, 0.32, 0.27), vec3(0.33, 0.33, 0.26), milk);
      ball = mix(ball, vec3(0.36, 0.05, 0.04), (0.75 - 0.35 * milk) * threads);
      vec3 iris = mix(vec3(0.10, 0.075, 0.05), vec3(0.23, 0.27, 0.27), 0.9 * milk) * (0.85 + 0.3 * speck);
      vec3 pupil = mix(vec3(0.008), vec3(0.075, 0.09, 0.095), milk);
      ball = mix(ball, iris * 0.6, 1.0 - smoothstep(0.0052, 0.0060, across));
      ball = mix(ball, iris, 1.0 - smoothstep(0.0044, 0.0052, across));
      ball = mix(ball, pupil, 1.0 - smoothstep(0.0019, 0.0027, across));
      float shut = max(smoothstep(0.0038, 0.0048, e.y), smoothstep(-0.0056, -0.0066, e.y));
      // under the lids, in their shade
      diffuseColor.rgb = mix(ball * (0.62 + 0.38 * smoothstep(0.0042, 0.0005, e.y)), gBareSkin * 0.3, shut);
      dWet = 0.55 * (1.0 - shut);
    }
  }
} else {
  vec3 p = gRest;
  vec3 s = p + gDecay.y;
  float rot = gDecay.x;
  float grain = dNoise(s * 60.0);
  float broad = dFbm(s * 6.0);
  vec3 base = diffuseColor.rgb;
  float cloth = 0.0;
  if (gFleshOf > 2.5) {
    // hair: matted strands, the long ones broken off at any length
    vec3 h = p - vec3(0.0, gEyeL.y, gNeck.z);
    float lock = dNoise(vec3(atan(h.x, h.z) * 9.0, gDecay.y, 2.0)) * 0.7 + dNoise(vec3(atan(h.x, h.z) * 31.0, gDecay.y, 5.0)) * 0.3;
    if (h.y < -0.04 - 0.3 * lock * lock) discard;
    // it falls out in patches
    if (dNoise(vec3(atan(h.x, h.z) * 7.0, gDecay.y, 11.0)) * 0.6 + dNoise(vec3(atan(h.x, h.z) * 40.0, gDecay.y, 3.0)) * 0.4 < 1.35 * gState.y - 0.35) discard;
    float strand = dNoise(vec3(atan(h.x, h.z) * 26.0, p.y * 9.0, gDecay.y)) * 0.6 + dNoise(vec3(atan(h.x, h.z) * 70.0, p.y * 16.0, gDecay.y)) * 0.4;
    base = mix(base, vec3(dot(base, vec3(0.33))), 0.45 * rot) * (0.16 + 0.7 * strand);
    base = mix(base, vec3(0.05, 0.035, 0.025), 0.6 * rot * smoothstep(0.4, 0.65, broad));
    dHeight = 0.003 * strand;
  } else {
    float edge = 0.0;
    if (gFleshOf > 0.5) {
      cloth = 1.0;
      if (gFleshOf < 1.5) edge = -dCollar(p) + 0.006 * (grain - 0.5);
      else edge = p.y - 0.13 * mix(0.35, 1.0, gState.x) - 0.13 * gState.x * dNoise(vec3(atan(p.z, abs(p.x) - 0.1) * 2.5, sign(p.x) * 5.0, gDecay.y));
      // rips: long slits and worn holes
      float rip = 0.72 + 0.2 * (1.0 - gState.x) - 0.05 * rot - 0.1 * gState.y - dFbm(s * vec3(9.0, 4.0, 9.0) + 11.0);
      edge = min(edge, rip * 0.12);
      for (int n = 0; n < ${MAXIMUM_WOUNDS}; n++) edge = min(edge, distance(p, gWounds[n].xyz) - gWounds[n].w * (1.05 + 0.7 * dNoise(s * 34.0)));
      cloth = smoothstep(-0.0015, 0.0015, edge);
    }
    // the skin
    vec3 skin = gFleshOf > 0.5 ? gBareSkin : base;
    skin = mix(skin, gTone.rgb * clamp(dot(skin, vec3(0.33)) / 0.2, 0.45, 1.1), gTone.a);
    float livid = smoothstep(0.42, 0.68, broad);
    skin *= mix(vec3(1.0), vec3(0.62, 0.47, 0.5), 0.75 * rot * livid);
    skin *= mix(vec3(1.0), vec3(0.62, 0.74, 0.5), 0.7 * rot * smoothstep(0.5, 0.7, dFbm(s * 3.7 + 21.0)));
    vec3 warp = s * 34.0 + 2.6 * dNoise(s * 41.0);
    float ridge = 1.0 - abs(2.0 * dNoise(warp) - 1.0);
    float vein = smoothstep(0.93, 1.0, ridge) * smoothstep(0.45, 0.62, dFbm(s * 5.0 + 40.0));
    skin = mix(skin, skin * vec3(0.45, 0.42, 0.52), 0.42 * rot * vein);
    skin *= 0.8 + 0.32 * grain;
    // the ribs
    float cage = gState.y * smoothstep(gShirt.w + 0.12, gShirt.w + 0.2, p.y) * (1.0 - smoothstep(gNeck.y - 0.14, gNeck.y - 0.08, p.y)) * (1.0 - smoothstep(0.15, 0.18, abs(p.x)));
    float rib = 0.5 + 0.5 * sin((p.y + 0.35 * abs(p.x)) * 230.0);
    skin *= 1.0 - 0.6 * cage * (1.0 - rib);
    float height = 0.0011 * grain + 0.0006 * dNoise(s * 190.0) + 0.003 * broad + 0.004 * cage * rib;
    float eye = min(distance(p, gEyeL), distance(p, gEyeR));
    skin = mix(skin, vec3(0.028, 0.012, 0.014), min(1.0, 0.25 + 0.75 * rot) * 0.62 * (1.0 - smoothstep(0.012, 0.034, eye + 0.01 * (grain - 0.5))));
    // what runs down the face out of a socket
    for (int n = 0; n < 2; n++) {
      if ((n == 0 ? gEyeless.x : gEyeless.y) < 0.5) continue;
      vec3 o = p - (n == 0 ? gEyeL : gEyeR);
      if (o.z < -0.03) continue;
      float wide = 0.010 + 0.006 * dNoise(vec3(p.y * 60.0, gDecay.y, float(n))) + 0.012 * smoothstep(0.0, -0.05, o.y);
      float run = o.y < 0.004 ? (1.0 - smoothstep(0.55, 1.0, abs(o.x) / wide + 0.5 * (dNoise(vec3(p.x * 260.0, p.y * 14.0, gDecay.y)) - 0.3))) * (1.0 - smoothstep(0.055, 0.105, -o.y + 0.03 * dNoise(vec3(p.x * 180.0, 1.0, gDecay.y)))) : 0.0;
      float torn = 1.0 - smoothstep(0.012, 0.022, length(o.xy) + 0.008 * (grain - 0.5));
      float red = max(run, torn);
      skin = mix(skin, mix(gDry * 0.6, gFresh * 0.4, 0.5 + 0.5 * grain), 0.94 * red);
      dWet = max(dWet, 0.55 * red);
    }
    float hands = min(distance(p, gWristL), distance(p, gWristR));
    float dirt = max(1.0 - smoothstep(0.1, 0.24, hands + 0.1 * (broad - 0.5)), 1.0 - smoothstep(0.02, 0.14, p.y));
    skin = mix(skin, vec3(0.055, 0.03, 0.022), 0.72 * rot * gState.x * dirt * smoothstep(0.3, 0.62, dFbm(s * 21.0)));
    // the cloth
    if (gFleshOf > 0.5) {
      float crease = dFbm(s * vec3(8.0, 3.0, 8.0) + 3.0);
      float weave = sin(p.y * 1500.0) * sin((p.x + p.z) * 1500.0);
      weave *= 1.0 - smoothstep(0.3, 1.2, fwidth(p.y * 1500.0) + fwidth((p.x + p.z) * 1500.0));
      float tail = gFleshOf > 1.5 ? smoothstep(-0.001, 0.001, dTail(p)) : 1.0;
      if (gFleshOf > 1.5) base = mix(base * (0.35 + 0.65 * smoothstep(0.0, -0.03, dTail(p))), gShirt.rgb, tail);
      base = mix(base, vec3(dot(base, vec3(0.3, 0.5, 0.2))), 0.2 * gState.x + 0.3 * gState.y);
      vec3 fabric = base * (0.45 + 0.85 * smoothstep(0.25, 0.75, crease)) * (0.93 + 0.07 * weave);
      fabric = mix(fabric, vec3(0.075, 0.058, 0.04), gState.x * 0.7 * smoothstep(0.44, 0.7, 0.75 * dFbm(s * 4.6 + 60.0) + 0.25 * dFbm(s * 30.0)));
      fabric = mix(fabric, vec3(0.05, 0.04, 0.03), gState.x * 0.7 * (1.0 - smoothstep(0.1, 0.5, p.y)));
      fabric *= mix(0.45, 1.0, smoothstep(0.0, 0.008, edge));
      base = mix(skin * mix(0.45, 1.0, smoothstep(0.0, 0.008, -edge)), fabric, cloth);
      height = mix(height, 0.024 * crease + 0.0015, smoothstep(-0.006, 0.006, edge));
    } else base = skin;
    // blood out of the mouth, down the chin, the throat and the front
    vec3 m = p - gMouth;
    float fall = max(0.0, -m.y);
    float front = smoothstep(-0.02, 0.03, p.z - gNeck.z);
    float runs = dNoise(vec3(p.x * 75.0, p.y * 6.0, gDecay.y));
    float splash = dFbm(vec3(p.x * 17.0, p.y * 10.0, gDecay.y));
    float reachOut = length(vec2(m.x / (0.026 + 0.3 * min(fall, 0.3)), max(m.y / 0.007, fall / 0.36)));
    float bib = gFed * front * smoothstep(0.06, 0.2, 1.05 - reachOut + 0.95 * (splash - 0.5) + 0.35 * (runs - 0.5));
    // it ate with its hands: they are red to the forearm, and what it ate ran down its legs
    float drips = dNoise(vec3(atan(p.z, abs(p.x) - 0.1) * 5.0, p.y * 2.2, gDecay.y + sign(p.x) * 3.0));
    float thigh = smoothstep(0.1, 0.3, p.y) * (1.0 - smoothstep(gShirt.w < 50.0 ? gShirt.w - 0.02 : 0.85, gShirt.w < 50.0 ? gShirt.w + 0.08 : 0.95, p.y)) * step(0.16, hands);
    float smeared = gFed * smoothstep(0.42, 0.6, 1.0 - hands / 0.3 + 1.1 * (splash - 0.5) + 0.3 * (runs - 0.5));
    float ran = gFed * thigh * smoothstep(0.66, 0.82, drips + 0.5 * (splash - 0.5)) * 0.8;
    float blood = max(max(bib, smeared), ran);
    // red and wet where there is much of it, brown and dry at its edges
    float thick = smoothstep(0.35, 0.9, blood) * smoothstep(0.3, 0.55, 0.6 * splash + 0.4 * grain);
    base = mix(base, mix(gDry * (0.5 + 0.8 * grain), gFresh * (0.16 + 0.34 * grain * splash + 0.1 * runs), thick), (0.62 + 0.34 * thick) * blood);
    dWet = max(dWet, 0.5 * thick * blood);
    // the wounds: bruise, torn rim, muscle, bone
    for (int n = 0; n < ${MAXIMUM_WOUNDS}; n++) {
      vec4 wound = gWounds[n];
      vec3 o = (p - wound.xyz) / wound.w;
      if (abs(o.x) > 3.0 || abs(o.z) > 3.0 || o.y > 3.0 || o.y < -9.0) continue;
      float d = length(o) + 0.95 * (dFbm(p / wound.w * 1.3 + gDecay.y) - 0.5) + 0.3 * (dNoise(p / wound.w * 5.0 + gDecay.y) - 0.5);
      float down = o.y < 0.0 ? (1.0 - smoothstep(0.35, 0.75, length(o.xz) + 0.5 * (runs - 0.5))) * (1.0 - smoothstep(3.0, 8.5, -o.y + 3.0 * runs)) : 0.0;
      float soak = max(1.0 - smoothstep(1.0, 1.0 + 0.95 * mix(0.5, 1.0, cloth), d), 0.85 * down);
      base = mix(base, mix(gDry * 0.8, gFresh * 0.6, smoothstep(0.4, 1.0, soak) * (1.0 - smoothstep(0.9, 1.6, d))), 0.88 * soak);
      float open = 1.0 - smoothstep(0.7, 0.8, d);
      float fibre = dNoise(vec3((o.x + 0.5 * o.y) * 11.0, (o.y - 0.5 * o.x) * 2.5, o.z * 5.0) + gDecay.y);
      vec3 meat = mix(gFresh * 0.08 + 0.003, gFresh * 0.42 + 0.009, smoothstep(0.25, 0.75, fibre) * smoothstep(0.8, 0.35, d));
      float isDeep = step(0.5 - 0.5 * gState.y, fract(wound.w * 911.0));
      meat = mix(meat, vec3(0.24, 0.18, 0.1) * (0.55 + 0.6 * grain), isDeep * (1.0 - smoothstep(0.12, 0.26, d + 0.25 * (fibre - 0.5))));
      base = mix(base, meat, open);
      base *= 1.0 - 0.75 * smoothstep(0.12, 0.0, abs(d - 0.76));
      height += wound.w * (0.14 * smoothstep(0.5, 0.95, d) * (1.0 - smoothstep(0.95, 1.5, d)) - 0.1 * open) + open * 0.0018 * fibre;
      dWet = max(dWet, max(0.7 * open, 0.4 * soak));
    }
    dHeight = height;
  }
  diffuseColor.rgb = base;
}
`

export const DECAY_NORMAL = `
{
  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
  vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
  float det = dot(sx, r1) * faceDirection;
  // a step between two pixels is an edge, not a slope to light
  vec2 rise = clamp(vec2(dFdx(dHeight), dFdy(dHeight)), -0.7 * vec2(length(sx), length(sy)), 0.7 * vec2(length(sx), length(sy)));
  vec3 slope = sign(det) * (rise.x * r1 + rise.y * r2);
  normal = normalize(abs(det) * normal - slope);
}
`
