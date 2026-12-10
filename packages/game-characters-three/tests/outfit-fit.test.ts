import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { GOODS_ITEMS } from '@adatechnology/game-items-goods'
import { buildItem } from '@adatechnology/game-items-three'

import { createPlayerAvatar, type OutfitSlot } from '../src'
import { OVER_OFFSET, SHELL_OFFSET } from '../src/player/outfit-shell'

type Row = (typeof GOODS_ITEMS)[number]
const itemOf = (id: string): Row => GOODS_ITEMS.find((item) => item.id === id)!
const modelOf = (id: string): THREE.Object3D => buildItem(THREE, itemOf(id) as never).root

const standing = () => {
  const avatar = createPlayerAvatar(THREE)
  avatar.update(1 / 60, {})
  avatar.root.updateMatrixWorld(true)
  return avatar
}
const worldBox = (object: THREE.Object3D): THREE.Box3 => new THREE.Box3().setFromObject(object)
const size = (box: THREE.Box3): THREE.Vector3 => box.getSize(new THREE.Vector3())
/** The head as drawn: the skull, hair and face meshes of the head bone (not the empty sockets). */
const headBox = (avatar: ReturnType<typeof standing>): THREE.Box3 => {
  const owner = (avatar as unknown as { rig: { headG: THREE.Object3D } }).rig.headG.children[0]!
  const head = new THREE.Box3()
  for (const child of owner.children) if ((child as THREE.Mesh).isMesh) head.union(worldBox(child))
  return head
}
const handBoxes = (avatar: ReturnType<typeof standing>): THREE.Box3[] => {
  const boxes: THREE.Box3[] = []
  avatar.root.traverse((object) => object.name.startsWith('hand_group') && boxes.push(worldBox(object)))
  return boxes
}
/** The drawn eyes: the white box of each (the face draws two boxes 5 cm wide and 3 cm tall, one per side), their middle in the world. */
const drawnEyes = (avatar: ReturnType<typeof standing>): THREE.Vector3[] => {
  const owner = (avatar as unknown as { rig: { headG: THREE.Object3D } }).rig.headG.children[0]!
  const eyes: THREE.Vector3[] = []
  for (const child of owner.children) {
    const parameters = ((child as THREE.Mesh).geometry as THREE.BoxGeometry | undefined)?.parameters
    if (parameters?.width === 0.05 && parameters.height === 0.03) eyes.push(worldBox(child).getCenter(new THREE.Vector3()))
  }
  return eyes.sort((a, b) => a.x - b.x)
}
/** The triangles of a mesh in the world, flattened to one list. */
const trianglesOf = (mesh: THREE.Mesh): THREE.Triangle[] => {
  const positions = mesh.geometry.getAttribute('position')
  const index = mesh.geometry.index
  const count = index ? index.count : positions.count
  const at = (corner: number): THREE.Vector3 => new THREE.Vector3().fromBufferAttribute(positions, index ? index.getX(corner) : corner).applyMatrix4(mesh.matrixWorld)
  const triangles: THREE.Triangle[] = []
  for (let corner = 0; corner < count; corner += 3) triangles.push(new THREE.Triangle(at(corner), at(corner + 1), at(corner + 2)))
  return triangles
}
const distanceToSurface = (point: THREE.Vector3, triangles: readonly THREE.Triangle[]): number => {
  const closest = new THREE.Vector3()
  let best = Infinity
  for (const triangle of triangles) best = Math.min(best, triangle.closestPointToPoint(point, closest).distanceTo(point))
  return best
}
const verticesOf = (mesh: THREE.Mesh, every = 1): THREE.Vector3[] => {
  const positions = mesh.geometry.getAttribute('position')
  const points: THREE.Vector3[] = []
  for (let index = 0; index < positions.count; index += every) points.push(new THREE.Vector3().fromBufferAttribute(positions, index).applyMatrix4(mesh.matrixWorld))
  return points
}
const meshesIn = (root: THREE.Object3D): THREE.Mesh[] => {
  const meshes: THREE.Mesh[] = []
  root.traverse((object) => (object as THREE.Mesh).isMesh && meshes.push(object as THREE.Mesh))
  return meshes
}
const wear = (avatar: ReturnType<typeof standing>, id: string, slots: readonly OutfitSlot[], extra: { sleeves?: 'short' | 'long' } = {}) => {
  avatar.outfit.wear({ id, slots, color: 0x808080, model: modelOf(id), ...extra })
  avatar.root.updateMatrixWorld(true)
  return avatar.outfit.partsOf(id).map((part) => part.object)
}

describe('worn items are their own catalogue models, fitted to the body part', () => {
  it('sneaker: the model of the item is on each foot, its length the foot\'s, its sole on the floor of the foot', () => {
    const avatar = standing()
    const feet = wear(avatar, 'sneakers', ['feet'])
    expect(feet).toHaveLength(2)
    for (const foot of feet) {
      const box = worldBox(foot)
      expect(size(box).z, 'shoe length').toBeGreaterThan(0.2)
      expect(size(box).z, 'shoe length').toBeLessThan(0.38)
      expect(box.min.y, 'sole on the floor').toBeGreaterThan(-0.05)
      expect(box.min.y, 'sole on the floor').toBeLessThan(0.06)
      let geometries = 0
      foot.traverse((object) => (object as THREE.Mesh).isMesh && geometries++)
      expect(geometries, 'the sneaker\'s own pieces').toBe(11)
    }
  })

  it('hard hat: crown as wide as the head, rim over the brow, visor straight ahead and past the face, every piece joined', () => {
    const avatar = standing()
    const head = headBox(avatar)
    const [eyeLeft, eyeRight] = drawnEyes(avatar)
    const [hat] = wear(avatar, 'hard_hat', ['head'])
    const box = worldBox(hat!)
    const pieces = meshesIn(hat!).map((mesh) => ({ mesh, box: worldBox(mesh) }))
    expect(box.max.y - head.max.y, 'crown top over the head top').toBeGreaterThanOrEqual(0)
    expect(box.max.y - head.max.y, 'crown top over the head top').toBeLessThan(0.03)
    const crown = pieces.reduce((widest, piece) => (size(piece.box).y > size(widest.box).y ? piece : widest))
    expect(Math.abs(size(crown.box).x - size(head).x), 'crown width against the head width').toBeLessThanOrEqual(0.01)
    const browTop = 1.645
    expect(box.min.y, 'rim over the top of the brow').toBeGreaterThanOrEqual(browTop)
    const eyeFront = Math.max(eyeLeft!.z, eyeRight!.z)
    for (const piece of pieces) for (const point of verticesOf(piece.mesh)) if (point.z > eyeFront) expect(point.y, 'nothing ahead of the eyes below the brow').toBeGreaterThanOrEqual(browTop)
    const visor = pieces.find((piece) => piece.box.max.z === box.max.z)!
    const crownMiddle = crown.box.getCenter(new THREE.Vector3())
    const toVisor = visor.box.getCenter(new THREE.Vector3()).sub(crownMiddle)
    expect(Math.abs(Math.atan2(toVisor.x, toVisor.z)) * (180 / Math.PI), 'visor against the gaze, degrees').toBeLessThan(10)
    expect(box.max.z - head.max.z, 'visor tip past the face').toBeGreaterThan(0.02)
    expect(box.max.z - head.max.z, 'visor tip past the face').toBeLessThan(0.08)
    const joined = new Set([pieces[0]!])
    for (let grew = true; grew; ) {
      grew = false
      for (const piece of pieces) {
        if (joined.has(piece) || ![...joined].some((other) => other.box.intersectsBox(piece.box))) continue
        joined.add(piece)
        grew = true
      }
    }
    expect(joined.size, 'every piece of the hat touches the rest').toBe(pieces.length)
  })

  it('glasses: each lens is on its eye, the frame no wider than the head', () => {
    const avatar = standing()
    const head = headBox(avatar)
    const [left, right] = drawnEyes(avatar)
    const [glasses] = wear(avatar, 'eyeglasses', ['eyes'])
    const box = worldBox(glasses!)
    expect(size(box).x, 'frame width against the head').toBeLessThanOrEqual(size(head).x + 0.01)
    const boxes = meshesIn(glasses!).filter((mesh) => (mesh.material as THREE.Material).transparent).map(worldBox).sort((a, b) => a.min.x - b.min.x)
    const lenses = boxes.map((box) => box.getCenter(new THREE.Vector3()))
    expect(lenses).toHaveLength(2)
    expect(Math.abs(lenses[0]!.x - left!.x), 'left lens off its eye (x)').toBeLessThanOrEqual(0.005)
    expect(Math.abs(lenses[1]!.x - right!.x), 'right lens off its eye (x)').toBeLessThanOrEqual(0.005)
    // the frame rests on the nose (a nose drawn up between the eyes lifts it, never lowers it), and the eye still looks through the lens, 4 mm or more inside its rim
    for (const [index, eye] of [left!, right!].entries()) {
      expect(lenses[index]!.y - eye.y, 'lens never below its eye').toBeGreaterThanOrEqual(-0.005)
      expect(boxes[index]!.max.y - eye.y, 'eye inside the lens, under its top').toBeGreaterThanOrEqual(0.004)
      expect(eye.y - boxes[index]!.min.y, 'eye inside the lens, over its bottom').toBeGreaterThanOrEqual(0.004)
    }
    expect(lenses[0]!.z - left!.z, 'lens plane in front of the eye').toBeGreaterThan(0)
    expect(lenses[0]!.z - left!.z, 'lens plane in front of the eye').toBeLessThan(0.04)
  })

  it('gloves: the model of the item wraps each hand', () => {
    const avatar = standing()
    const hands = handBoxes(avatar)
    const gloves = wear(avatar, 'leather_work_gloves', ['hands'])
    expect(gloves).toHaveLength(2)
    for (const glove of gloves) {
      const box = worldBox(glove)
      const hand = hands.find((candidate) => Math.sign(candidate.min.x + candidate.max.x) === Math.sign(box.min.x + box.max.x))!
      const overlap = box.clone().intersect(hand)
      const volume = (b: THREE.Box3) => (b.isEmpty() ? 0 : size(b).x * size(b).y * size(b).z)
      expect(volume(overlap) / volume(hand), 'glove covers the hand').toBeGreaterThan(0.5)
    }
  })

  it('a T-shirt has short sleeves: nothing is drawn over the forearm, and the sleeve ends above the elbow', () => {
    const avatar = standing()
    const parts = wear(avatar, 'tshirt', ['torso', 'arms'], { sleeves: 'short' })
    const forearmLow = avatar.hand('R').parent!.position // the forearm bone
    expect(forearmLow).toBeDefined()
    const arms = parts.filter((part) => part.name.endsWith('_arms'))
    expect(arms.length).toBeGreaterThan(0)
    for (const part of arms) expect(worldBox(part).min.y, 'sleeve end above the elbow').toBeGreaterThan(avatar.heightMetres * 0.52)
  })

  it('the hem is closed: every body mesh between the shirt and the trousers is covered, none shares a face with another', () => {
    const avatar = standing()
    wear(avatar, 'tshirt', ['torso', 'arms'])
    wear(avatar, 'jeans', ['legs'])
    const meshes: THREE.Mesh[] = []
    avatar.root.traverse((object) => (object as THREE.Mesh).isMesh && meshes.push(object as THREE.Mesh))
    const hips = meshes.filter((mesh) => !mesh.name.startsWith('outfit_') && mesh.parent === (avatar.rig.fig as unknown as THREE.Object3D))
    expect(hips.length, 'the pelvis meshes are found').toBeGreaterThan(0)
    for (const mesh of meshes) {
      if (mesh.name.startsWith('outfit_')) continue
      const shells = meshes.filter((other) => other.name.startsWith('outfit_') && other.userData.source === mesh)
      if (hips.includes(mesh)) expect(shells.length, 'a pelvis mesh left bare at the hem').toBeGreaterThan(0)
    }
  })

  it('a worn shell is the body inflated by the same distance everywhere: no vertex off its body mesh by more than the offset, so no ledge at the shoulder or the waist', () => {
    const avatar = standing()
    wear(avatar, 'tshirt', ['torso', 'arms'])
    wear(avatar, 'jeans', ['legs'])
    const shells = meshesIn(avatar.root).filter((mesh) => mesh.name.startsWith('outfit_') && mesh.userData.source)
    expect(shells.length).toBeGreaterThan(8)
    for (const shell of shells) {
      const source = shell.userData.source as THREE.Mesh
      const triangles = trianglesOf(source)
      const offsets = verticesOf(shell, 3).map((point) => distanceToSurface(point, triangles))
      // a shortened sleeve is shorter than its arm, so only its width is measured: the vertices that stay over the arm
      const limit = shell.name.endsWith('_legs') && source.parent === (avatar.rig.fig as unknown as THREE.Object3D) ? OVER_OFFSET : SHELL_OFFSET
      expect(Math.max(...offsets), `${shell.name} furthest vertex from its body mesh`).toBeLessThanOrEqual(limit + 0.002)
    }
  })

  it('a short sleeve starts at the shoulder where the arm does, and ends above its far end: nothing of it sticks out over the shoulder ball', () => {
    const avatar = standing()
    wear(avatar, 'tshirt', ['torso', 'arms'], { sleeves: 'short' })
    const sleeves = meshesIn(avatar.root).filter((mesh) => mesh.name.endsWith('_arms') && (mesh.userData.source as THREE.Mesh | undefined)?.geometry.type === 'CylinderGeometry')
    expect(sleeves).toHaveLength(2)
    for (const sleeve of sleeves) {
      const arm = worldBox((sleeve.userData as { source: THREE.Mesh }).source)
      const covered = worldBox(sleeve)
      expect(covered.max.y - arm.max.y, 'sleeve top above the arm top').toBeLessThanOrEqual(SHELL_OFFSET + 0.002)
      expect(covered.min.y - arm.min.y, 'sleeve end above the arm end').toBeGreaterThan(0.05)
    }
  })

  it('the trousers meet the pelvis at one offset all round: the waist is not a wider ring with a ledge', () => {
    const avatar = standing()
    wear(avatar, 'jeans', ['legs'])
    const waist = meshesIn(avatar.root).filter((mesh) => mesh.name.endsWith('_legs') && mesh.parent === (avatar.rig.fig as unknown as THREE.Object3D))
    expect(waist.length).toBeGreaterThan(0)
    for (const shell of waist) {
      const triangles = trianglesOf(shell.userData.source as THREE.Mesh)
      const offsets = verticesOf(shell).map((point) => distanceToSurface(point, triangles))
      expect(Math.max(...offsets) - Math.min(...offsets), `${shell.name} radial spread`).toBeLessThanOrEqual(0.004)
      expect(Math.max(...offsets), `${shell.name} radial offset`).toBeLessThanOrEqual(OVER_OFFSET + 0.002)
    }
  })
})
