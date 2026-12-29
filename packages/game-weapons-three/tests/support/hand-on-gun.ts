import * as THREE from 'three'
import { surfaceOf } from './connected-parts'

/** The digits of a hand as the mannequin draws them, each bone a skin of its own named after its joint. */
const DIGITS = { thumb: ['thumbMCP', 'thumbIP'], index: ['indexMCP', 'indexPIP', 'indexDIP'], middle: ['middleMCP', 'middlePIP', 'middleDIP'], ring: ['ringMCP', 'ringPIP', 'ringDIP'], little: ['littleMCP', 'littlePIP', 'littleDIP'] } as const
export type Digit = keyof typeof DIGITS

/** Farther than this from the gun a hand is simply off it: no use in saying by how much, metres. */
const FAR = 0.04

type Piece = { readonly triangles: Float32Array; readonly balls: Float32Array; readonly name: string }
const cut = new WeakMap<THREE.BufferGeometry, Omit<Piece, 'name'>>()
/** The triangles of a drawn piece and the ball round each: x, y, z, radius. */
const cutOf = (geometry: THREE.BufferGeometry): Omit<Piece, 'name'> => {
  const known = cut.get(geometry)
  if (known) return known
  const triangles = Float32Array.from((geometry.index ? geometry.toNonIndexed() : geometry).getAttribute('position').array)
  const balls = new Float32Array((triangles.length / 9) * 4)
  for (let i = 0, k = 0; i < triangles.length; i += 9, k += 4) {
    for (let axis = 0; axis < 3; axis++) balls[k + axis] = (triangles[i + axis]! + triangles[i + 3 + axis]! + triangles[i + 6 + axis]!) / 3
    let most = 0
    for (let corner = 0; corner < 9; corner += 3) most = Math.max(most, Math.hypot(triangles[i + corner]! - balls[k]!, triangles[i + corner + 1]! - balls[k + 1]!, triangles[i + corner + 2]! - balls[k + 2]!))
    balls[k + 3] = most
  }
  const made = { triangles, balls }
  cut.set(geometry, made)
  return made
}

export interface DigitOnGun {
  /** From the drawn skin to the drawn gun at their nearest, metres (`FAR` at the most). */
  readonly gap: number
  /** How deep the skin is in a drawn piece, metres. */
  readonly deep: number
  readonly piece: string
}

const triangle = new THREE.Triangle(), near = new THREE.Vector3(), point = new THREE.Vector3(), middle = new THREE.Vector3(), into = new THREE.Matrix4()

/** The skins of a hand against the pieces of the gun `of` takes (all of them but the trigger, which gives way), as both are drawn now. */
const against = (skins: readonly THREE.Mesh[], gun: THREE.Object3D, of: (piece: THREE.Object3D) => boolean): DigitOnGun => {
  let gap = FAR, deep = 0, within = ''
  gun.traverseVisible((node) => {
    const solid = node as THREE.Mesh
    if (!solid.isMesh || !of(solid)) return
    const { triangles, balls } = cutOf(solid.geometry)
    if (!solid.geometry.boundingBox) solid.geometry.computeBoundingBox()
    for (const skin of skins) {
      into.copy(solid.matrixWorld).invert().multiply(skin.matrixWorld)
      if (!skin.geometry.boundingSphere) skin.geometry.computeBoundingSphere()
      const ball = skin.geometry.boundingSphere!
      middle.copy(ball.center).applyMatrix4(into)
      if (solid.geometry.boundingBox!.distanceToPoint(middle) > ball.radius + FAR) continue
      const close: number[] = [], over: number[] = []
      for (let i = 0, k = 0; i < triangles.length; i += 9, k += 4) {
        const x = balls[k]! - middle.x, y = balls[k + 1]! - middle.y, z = balls[k + 2]! - middle.z, reach = balls[k + 3]! + ball.radius
        if (x * x + y * y + z * z < (reach + FAR) ** 2) close.push(i)
        if (x * x + z * z < reach * reach) over.push(i)
      }
      const corners = skin.geometry.getAttribute('position')
      for (let n = 0; n < corners.count; n += 2) {
        point.fromBufferAttribute(corners, n).applyMatrix4(into)
        let least = Infinity
        for (const i of close) {
          triangle.a.fromArray(triangles, i)
          triangle.b.fromArray(triangles, i + 3)
          triangle.c.fromArray(triangles, i + 6)
          const away = triangle.closestPointToPoint(point, near).distanceToSquared(point)
          // a triangle with no area answers with no number
          if (away < least) least = away
        }
        // a line straight up from the point crosses more faces one way than the other: it is inside, whatever shells overlap
        let turns = 0
        for (const i of over) {
          const ax = triangles[i]! - point.x - 1.3e-7, az = triangles[i + 2]! - point.z - 1.7e-7, bx = triangles[i + 3]! - point.x - 1.3e-7, bz = triangles[i + 5]! - point.z - 1.7e-7, cx = triangles[i + 6]! - point.x - 1.3e-7, cz = triangles[i + 8]! - point.z - 1.7e-7
          const u = bx * cz - cx * bz, v = cx * az - ax * cz, w = ax * bz - bx * az, area = u + v + w
          if (area !== 0 && ((u >= 0 && v >= 0 && w >= 0) || (u <= 0 && v <= 0 && w <= 0)) && (u * triangles[i + 1]! + v * triangles[i + 4]! + w * triangles[i + 7]!) / area > point.y) turns += Math.sign(area)
        }
        const away = Math.sqrt(least)
        if (turns !== 0) {
          gap = 0
          if (away > deep && away < Infinity) [deep, within] = [away, solid.name || solid.parent?.name || '']
        } else gap = Math.min(gap, away)
      }
    }
  })
  return { gap, deep, piece: within }
}

const skinsOf = (body: THREE.Object3D, side: 'R' | 'L', names: readonly string[]): THREE.Mesh[] => names.map((name) => {
  const skin = body.getObjectByName(name === 'palm' ? `wrist${side}` : `${name}${side}`)?.children.find((child) => child.name === (name === 'palm' ? 'skin:palm' : `skin:${name}${side}`))
  if (!skin) throw new Error(`hand-on-gun: the body has no ${name}${side}`)
  return skin as THREE.Mesh
})

/** The palm and each digit of a drawn hand against the gun as it is drawn, or against one part of it. */
export const handOnGun = (body: THREE.Object3D, side: 'R' | 'L', gun: THREE.Object3D, trigger?: THREE.Object3D): { readonly palm: DigitOnGun; readonly digits: Readonly<Record<Digit, DigitOnGun>> } => {
  const own = new Set<THREE.Object3D>()
  trigger?.traverse((node) => void own.add(node))
  const of = (piece: THREE.Object3D): boolean => !own.has(piece)
  return { palm: against(skinsOf(body, side, ['palm']), gun, of), digits: Object.fromEntries(Object.entries(DIGITS).map(([digit, names]) => [digit, against(skinsOf(body, side, names), gun, of)])) as Record<Digit, DigitOnGun> }
}

/**
 * On the gun, metres from the skin as drawn to it. A finger closes until its bone, a capsule a little stouter than the skin drawn on it, touches the blocks the gun is made of, a little stouter than what is drawn: the closed fist of
 * the hand on the grip, at rest and seen to hold it, lies 2 to 8 mm off by this measure. The palm is hollow between the heel and the roots of the fingers: over a narrow grip it lies 6 to 14 mm off.
 */
export const TOUCHES = { finger: 0.0095, palm: 0.0155 } as const
/** Fingers and the thumb on it that make a hold, besides the palm; and how deep the skin gives, metres (`HELD_MOST` of the handguns). */
const DIGITS_HOLD = 3
export const SKIN_GIVES = 0.0045

/** Whether that hand holds the gun: the palm and three digits on it and none in it. */
export const gripsGun = ({ palm, digits }: ReturnType<typeof handOnGun>): { readonly holds: boolean; readonly said: string } => {
  const all = Object.values(digits), say = ({ gap, deep, piece }: DigitOnGun): string => (deep > SKIN_GIVES ? `!${(deep * 1000).toFixed(0)}(${piece})` : (gap * 1000).toFixed(0))
  return {
    holds: palm.gap <= TOUCHES.palm && all.filter(({ gap }) => gap <= TOUCHES.finger).length >= DIGITS_HOLD && [palm, ...all].every(({ deep }) => deep <= SKIN_GIVES),
    said: `palm ${say(palm)} | ${Object.entries(digits).map(([name, digit]) => `${name} ${say(digit)}`).join(' ')}`,
  }
}

/** How far the drawn skin of each bone of the fingers round the grip is from the drawn gun, metres: the nearest of its points to the nearest face. A finger in the air has none of its bones near. */
export const FINGERS_ROUND = ['middle', 'ring', 'little'] as const
const BONES = ['MCP', 'PIP', 'DIP'] as const
/** Farther than this is not looked at more closely. */
const FINGER_FAR = 0.06

/** How far the drawn skin of each of those bones of a hand (`thumbIP`, `middlePIP`) is from the drawn gun, metres: the nearest of its points to the nearest face. */
export const boneGaps = (body: THREE.Object3D, gun: THREE.Object3D, side: 'R' | 'L', bones: readonly string[]): number[] => {
  const point = new THREE.Vector3(), near = new THREE.Vector3(), box = new THREE.Box3()
  const reach = new THREE.Box3().setFromCenterAndSize(body.getObjectByName(`wrist${side}`)!.getWorldPosition(new THREE.Vector3()), new THREE.Vector3(1, 1, 1).multiplyScalar(0.6))
  const faces: { box: THREE.Box3; triangle: THREE.Triangle }[] = []
  gun.traverseVisible((node) => {
    const mesh = node as THREE.Mesh
    if (!mesh.isMesh || !box.setFromObject(mesh).intersectsBox(reach)) return
    for (const triangle of surfaceOf(mesh).triangles) faces.push({ triangle, box: new THREE.Box3().setFromPoints([triangle.a, triangle.b, triangle.c]) })
  })
  return bones.map((bone) => {
    let gap = FINGER_FAR
    const joint = body.getObjectByName(`${bone}${side}`)!, seen = new Set<string>()
    const around = new THREE.Box3().setFromCenterAndSize(joint.getWorldPosition(new THREE.Vector3()), new THREE.Vector3(1, 1, 1).multiplyScalar(2 * FINGER_FAR))
    const close = faces.filter((face) => face.box.intersectsBox(around))
    joint.traverseVisible((node) => {
      const spots = (node as THREE.Mesh).geometry?.getAttribute('position') as THREE.BufferAttribute | undefined
      for (let i = 0; i < (spots?.count ?? 0); i++) {
        point.fromBufferAttribute(spots!, i).applyMatrix4(node.matrixWorld)
        const key = point.toArray().map((n) => n.toFixed(4)).join()
        if (seen.has(key)) continue
        seen.add(key)
        for (const face of close) if (face.box.distanceToPoint(point) < gap) gap = Math.min(gap, face.triangle.closestPointToPoint(point, near).distanceTo(point))
      }
    })
    return gap
  })
}

export type FingerGaps = Record<(typeof FINGERS_ROUND)[number], Record<(typeof BONES)[number], number>>
/** The same for the three fingers that go round a grip: one in the air has none of its bones near. */
export const fingerGaps = (body: THREE.Object3D, gun: THREE.Object3D, side: 'R' | 'L'): FingerGaps => {
  const gaps = boneGaps(body, gun, side, FINGERS_ROUND.flatMap((finger) => BONES.map((bone) => `${finger}${bone}`)))
  return Object.fromEntries(FINGERS_ROUND.map((finger, f) => [finger, Object.fromEntries(BONES.map((bone, b) => [bone, gaps[f * BONES.length + b]!]))])) as FingerGaps
}

/** The hand on a pistol grip as a hand holds one: the palm on it from behind, and the ends of the three fingers under the index past its middle, on the side away from the hand, and on it. In the frame of the grip (its x ahead, its z to the right). */
export const roundGrip = (body: THREE.Object3D, side: 'R' | 'L', grip: THREE.Object3D): { readonly holds: boolean; readonly said: string } => {
  const outward = side === 'R' ? 1 : -1, all = (): boolean => true
  const inGrip = (skin: THREE.Mesh): THREE.Vector3[] => {
    const at = skin.geometry.getAttribute('position')
    into.copy(grip.matrixWorld).invert().multiply(skin.matrixWorld)
    return Array.from({ length: at.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(at, i).applyMatrix4(into))
  }
  const middleOf = (points: readonly THREE.Vector3[]): THREE.Vector3 => points.reduce((sum, one) => sum.add(one), new THREE.Vector3()).divideScalar(points.length)
  const palm = skinsOf(body, side, ['palm']), onPalm = against(palm, grip, all), behind = -middleOf(inGrip(palm[0]!)).x
  const fingers = FINGERS_ROUND.map((finger) => {
    const skins = skinsOf(body, side, [`${finger}DIP`]), points = inGrip(skins[0]!)
    const joint = grip.worldToLocal(body.getObjectByName(`${finger}DIP${side}`)!.getWorldPosition(new THREE.Vector3()))
    const far = Math.max(...points.map((one) => one.distanceTo(joint)))
    return { finger, gap: against(skins, grip, all).gap, past: -outward * middleOf(points.filter((one) => one.distanceTo(joint) > far - 0.004)).z }
  })
  const mm = (metres: number): string => (metres * 1000).toFixed(0)
  return {
    holds: onPalm.gap <= TOUCHES.palm && behind > 0 && fingers.every(({ gap, past }) => gap <= TOUCHES.finger && past > 0),
    said: `palm ${mm(onPalm.gap)} off, ${mm(behind)} behind | ${fingers.map(({ finger, gap, past }) => `${finger} ${mm(gap)} off, ${mm(past)} past`).join(' | ')}`,
  }
}
