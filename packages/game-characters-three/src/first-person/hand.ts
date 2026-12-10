import { HAND_HOOK } from '@adatechnology/game-contracts'
import { HAND_SHAPE, buildHand } from '../rich/accessories/hands'
import type { THREE_NS } from '../three'
import type { WrapHand } from '../player/finger-wrap'

type Three = typeof THREE_NS

/** The palm of the hand every body wears (`HAND_SHAPE`): a flattened ball this far down the hand from the wrist. */
const PALM = {
  radius: HAND_SHAPE.palmHalfWidth,
  scale: [HAND_SHAPE.palmHalfThickness / HAND_SHAPE.palmHalfWidth, HAND_SHAPE.palmHalfLength / HAND_SHAPE.palmHalfWidth, 1] as const,
  down: HAND_SHAPE.palmMiddle,
}
/** How far the fingers curl at a full grip (radians), the near and the far joint, as the body's hand (`avatar.ts`) closes them. */
/** The wrist's radius, metres: the sleeve's cuff closes around it, wider than it (it reached 3.3 cm at the joint, past the 3.1 cm cuff, and the two cut each other in teeth). */
const WRIST = { radius: HAND_SHAPE.wrist }
const CURL = { closed: 1.25, near: 0.9, far: 1.1 }
const THUMB = { open: 0.32, closed: 0.25 }
/** How far past its open turn the thumb may close round a held thing, and how far it may open back off a broad one (of that): the body's hand's (`avatar.ts`). */
const THUMB_WRAP = { closes: 1.1, opens: 2 }

export type HandMesh = {
  /** The hand with its origin at the middle of the palm: x to the knuckles, y the back of the hand, z the little-finger side (the thumb at -z). */
  root: THREE_NS.Group
  /** 0 open, 1 closed on a grip. */
  setGrip(grip: number): void
  /** Curls the index finger on its own (0 extended, 1 curled); `undefined` gives it back to the grip. */
  setIndex(curl: number | undefined): void
  /** Hooks the fingers on a bowstring (`HAND_HOOK`): the index, middle and ring fingers hooked, the little finger and the thumb closed. Call after `setGrip` and `setIndex`. */
  setHook(): void
  /** The fingers and the thumb as the finger wrap closes them on a held thing (`createFingerWrap`), from open to a full closure, as the body's hand (`avatar.ts`). */
  readonly wrap: WrapHand
  dispose(): void
}

/**
 * The first-person hand: the Retratos do Vale hand (a rounded palm, four fingers of two joints and a thumb, `buildHand`), the one the player's body wears in third person, turned
 * to the hand frame of `HandPose`. A left hand is made by mirroring the group (`scale.z = -1`).
 */
/** `wrist`: from the middle of the palm back to the wrist joint, where the forearm ends (default `HAND_WRIST`); `wristSkin`: the wrist's material (default the skin). */
export type HandMeshOptions = { readonly wrist?: number; readonly wristSkin?: THREE_NS.Material }

/** From the middle of the palm back to the wrist joint, metres: the first-person arms' `rig.wrist`, the same hand as the body's (`HAND_SHAPE.palmMiddle`: it was 7 cm, and the
 * 2.8 cm of rigid wrist it added between the palm and the joint swung through the forearm's end as the wrist bent). */
export const HAND_WRIST = HAND_SHAPE.palmMiddle

export const createHandMesh = (THREE: Three, skin: THREE_NS.Material, options: HandMeshOptions = {}): HandMesh => {
  const wristSkin = options.wristSkin ?? skin
  const wrist = options.wrist ?? HAND_WRIST
  const root = new THREE.Group()
  root.name = 'first-person-hand'
  const geometries: THREE_NS.BufferGeometry[] = []
  const add = (parent: THREE_NS.Object3D, geometry: THREE_NS.BufferGeometry, material: THREE_NS.Material, x = 0, y = 0, z = 0): THREE_NS.Mesh => {
    geometries.push(geometry)
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set(x, y, z)
    mesh.frustumCulled = false
    parent.add(mesh)
    return mesh
  }
  // the team's hand hangs its fingers down -y with the palm toward +x (a right hand) and the thumb in front (+z): as the hand frame, its -y is x, its -x is y and its -z is z
  const group = new THREE.Group()
  group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, -1, 0), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, -1)))
  group.position.set(-PALM.down, 0, 0)
  root.add(group)
  add(group, new THREE.SphereGeometry(PALM.radius, 14, 10), skin, 0, -PALM.down, 0).scale.set(...PALM.scale)
  const built = buildHand({ THREE, add, hg: group, handM: skin, s: -1, detailed: true }) as { fingers: THREE_NS.Object3D[]; th: THREE_NS.Object3D | null }
  // the wrist the hand grows from: a ball on the joint the hand turns on inside the cuff; a hand drawn with its joint farther back than the palm reaches (`wrist` past
  // `HAND_SHAPE.palmMiddle`) is filled from the palm back to it
  if (wrist > HAND_SHAPE.palmMiddle + 1e-4) {
    const wristGeometry = new THREE.CylinderGeometry(WRIST.radius, WRIST.radius, wrist - HAND_SHAPE.palmMiddle, 10)
    wristGeometry.rotateZ(Math.PI / 2)
    add(root, wristGeometry, wristSkin, -(wrist + HAND_SHAPE.palmMiddle) / 2, 0, 0)
  }
  // as thick as the palm (the hand's y is the back of the hand), as wide as the joint
  const joint = add(root, new THREE.SphereGeometry(WRIST.radius, 12, 8), wristSkin, -wrist, 0, 0)
  joint.scale.set(1, HAND_SHAPE.palmHalfThickness / WRIST.radius, 1)
  joint.name = 'first-person-wrist-joint'

  let lastGrip = 0
  let indexCurl: number | undefined
  const curlFinger = (finger: number, k: number): void => {
    built.fingers[finger * 2]!.rotation.z = k * CURL.closed * CURL.near
    built.fingers[finger * 2 + 1]!.rotation.z = k * CURL.closed * CURL.far
  }
  const applyIndex = (): void => curlFinger(0, indexCurl === undefined ? lastGrip : Math.min(1, Math.max(0, indexCurl)))
  const setGrip = (grip: number): void => {
    lastGrip = Math.min(1, Math.max(0, grip))
    for (let finger = 1; finger < 4; finger++) curlFinger(finger, lastGrip)
    if (built.th) built.th.rotation.z = THUMB.open + lastGrip * THUMB.closed
    applyIndex()
  }
  const setIndex = (value: number | undefined): void => {
    indexCurl = value
    applyIndex()
  }
  const setHook = (): void => {
    for (let finger = 0; finger < 3; finger++) {
      built.fingers[finger * 2]!.rotation.z = HAND_HOOK.near
      built.fingers[finger * 2 + 1]!.rotation.z = HAND_HOOK.far
    }
    curlFinger(3, 1)
    if (built.th) built.th.rotation.z = THUMB.open + THUMB.closed
  }
  setGrip(0)
  const wrapFingers: WrapHand['fingers'][number][] = [0, 1, 2, 3].map((f) => ({ joints: [built.fingers[f * 2]!, built.fingers[f * 2 + 1]!], rest: [0, 0], full: [CURL.closed * CURL.near, CURL.closed * CURL.far] }))
  if (built.th) wrapFingers.push({ joints: [built.th], rest: [THUMB.open], full: [THUMB.open + THUMB_WRAP.closes], opens: -THUMB_WRAP.opens })
  return {
    root,
    setGrip,
    setIndex,
    setHook,
    wrap: { hand: group, fingers: wrapFingers },
    dispose() {
      for (const geometry of geometries) geometry.dispose()
    },
  }
}
