import type * as THREE_NS from 'three'
import type { ModelKit } from './kit'

type Material = THREE_NS.Material
type Point = readonly [number, number]

/** A polymer frame's measures: the slide's underside (`top`), its length, the grip's pivot and rake, its depth, length and width, the frame's own width, and the front strap's x at a height. */
export interface PolymerFrame {
  readonly top: number
  readonly length: number
  readonly grip: THREE_NS.Object3D
  readonly rake: number
  readonly depth: number
  readonly gripLength: number
  readonly gripWidth: number
  readonly width: number
  readonly strapAt: (y: number) => number
}

/** How far the front strap's finger waves go in, and how many there are; the backstrap's swell in the palm. Metres. */
const WAVE = 0.0011
const WAVES = 3
const PALM_SWELL = 0.0022
/** The tang over the web of the hand: how far behind the slide's rear it ends, its underside and its top under the slide. */
const TANG = { behind: 0.003, under: 0.0125, top: 0.0035 } as const
/** Under the slide: the housing over the trigger and the dust cover before it. */
const HOUSING = 0.0165
const DUST_COVER = 0.0125
/** How round the grip's long edges are (across, and on its outline), and the frame's. */
const GRIP_ROUND = { across: 0.0055, outline: 0.0035 } as const
const FRAME_ROUND = 0.0012

const extrude = (kit: ModelKit, shape: THREE_NS.Shape, width: number, across: number, outline: number, segments: number): THREE_NS.BufferGeometry => {
  const depth = width - across * 2
  const geometry = new kit.THREE.ExtrudeGeometry(shape, { depth, curveSegments: 6, bevelEnabled: true, bevelThickness: across, bevelSize: outline, bevelOffset: -outline, bevelSegments: segments })
  geometry.translate(0, 0, -depth / 2)
  return geometry
}

/**
 * A polymer pistol's frame and grip as they are moulded, one outline: the front strap waved for the fingers, the backstrap swelling into the palm and rising in a hollow to the tang the web of
 * the hand sits under. The grip hangs on its pivot (`parts.grip`); the housing with the dust cover runs on under the slide.
 */
export const buildPolymerFrame = (kit: ModelKit, group: THREE_NS.Object3D, material: Material, frame: PolymerFrame): void => {
  const { THREE } = kit
  const { top, length, grip, rake, depth, gripLength, gripWidth, width, strapAt } = frame
  const sin = Math.sin(rake)
  const cos = Math.cos(rake)
  /** A point of the grip by how far up its length it is (-0.5 the foot, 0.5 the top) and how far before its middle. */
  const onGrip = (ahead: number, up: number): THREE_NS.Vector2 => new THREE.Vector2(grip.position.x + ahead * cos - up * gripLength * sin, grip.position.y + ahead * sin + up * gripLength * cos)
  const outline = new THREE.Shape()
  const footBack = onGrip(-depth / 2, -0.5)
  outline.moveTo(footBack.x, footBack.y)
  const footFront = onGrip(depth / 2, -0.5)
  outline.lineTo(footFront.x, footFront.y)
  const front: THREE_NS.Vector2[] = []
  const steps = WAVES * 4
  for (let i = 1; i <= steps; i++) {
    const share = i / steps
    front.push(onGrip(depth / 2 - WAVE * (1 - Math.cos(share * WAVES * 2 * Math.PI)) * 0.5, -0.5 + share * 0.72))
  }
  outline.splineThru(front)
  outline.lineTo(strapAt(top - TANG.top), top - TANG.top)
  outline.lineTo(-TANG.behind + 0.002, top - TANG.top)
  outline.quadraticCurveTo(-TANG.behind - 0.002, top - (TANG.top + TANG.under) / 2, -TANG.behind + 0.003, top - TANG.under)
  // the hollow under the tang, then the backstrap down to the foot
  const web = onGrip(-depth / 2, 0.24)
  outline.bezierCurveTo(web.x - 0.004, top - TANG.under - 0.001, web.x + 0.003, web.y + 0.012, web.x, web.y)
  outline.splineThru([onGrip(-depth / 2 - PALM_SWELL * 0.7, 0.05), onGrip(-depth / 2 - PALM_SWELL, -0.12), onGrip(-depth / 2 - PALM_SWELL * 0.5, -0.32), footBack])
  const handle = new THREE.Mesh(extrude(kit, outline, gripWidth, GRIP_ROUND.across, GRIP_ROUND.outline, 4), material)
  handle.castShadow = handle.receiveShadow = true
  // drawn in the pistol's frame, hung on the grip's
  handle.rotation.z = -rake
  handle.position.set(-(grip.position.x * cos + grip.position.y * sin), grip.position.x * sin - grip.position.y * cos, 0)
  const turned = [0, 0, Math.sin(rake / 2), Math.cos(rake / 2)]
  const webAt = strapAt(top - TANG.under / 2)
  handle.userData.solids = [
    // as deep as the swell stands out in the palm
    { center: [grip.position.x - (PALM_SWELL / 2) * cos, grip.position.y - (PALM_SWELL / 2) * sin, 0], half: [(depth + PALM_SWELL) / 2, gripLength / 2, gripWidth / 2 - GRIP_ROUND.across * 0.55], rotation: turned },
    { center: [grip.position.x - (PALM_SWELL / 2) * cos, grip.position.y - (PALM_SWELL / 2) * sin, 0], half: [(depth + PALM_SWELL) / 2 - GRIP_ROUND.outline, gripLength / 2, gripWidth / 2], rotation: turned },
    { center: [(webAt - TANG.behind) / 2, top - (TANG.under + TANG.top) / 2, 0], half: [(webAt + TANG.behind) / 2, (TANG.under - TANG.top) / 2, gripWidth / 2 - 0.002], rotation: [0, 0, 0, 1] },
  ]
  grip.add(handle)

  const rear = 0.006
  const step = strapAt(top - HOUSING) + 0.034
  const housing = new THREE.Shape()
  const corners: Point[] = [[rear, top], [rear, top - 0.009], [strapAt(top) - 0.02, top - HOUSING], [step, top - HOUSING], [step + 0.005, top - DUST_COVER], [length - 0.004, top - DUST_COVER], [length, top - DUST_COVER + 0.004], [length, top]]
  corners.forEach(([x, y], i) => (i ? housing.lineTo(x, y) : housing.moveTo(x, y)))
  const body = new THREE.Mesh(extrude(kit, housing, width, FRAME_ROUND, FRAME_ROUND, 2), material)
  body.castShadow = body.receiveShadow = true
  group.add(body)
}
